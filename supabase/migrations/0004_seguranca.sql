-- Rota Mochileira — segurança
-- 1) só o dono passa a dona da viagem ou troca o código
-- 2) só o dono tira alguém com conta do grupo; cada um pode sair sozinho
-- 3) limite de tentativas no código de convite + gerar código novo
-- 4) limites de tamanho nos textos
-- 5) denúncia de hostel/voluntariado (some depois de 3 denúncias) e limite de cadastros
-- 6) contador de uso para as buscas (Edge Functions)

-- ── auxiliares ─────────────────────────────────────────────
create or replace function private.is_trip_owner(p_trip_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.trips t where t.id = p_trip_id and t.owner_id = auth.uid());
$$;
revoke execute on function private.is_trip_owner(uuid) from public, anon;
grant execute on function private.is_trip_owner(uuid) to authenticated;

-- contador genérico: devolve false quando passou do limite na janela
create table if not exists private.rate_limits (
  key          text primary key,
  window_start timestamptz not null default now(),
  hits         integer not null default 0
);

create or replace function private.rate_hit(p_key text, p_max integer, p_window interval)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_hits integer;
begin
  insert into private.rate_limits as r (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update
    set hits = case when r.window_start < now() - p_window then 1 else r.hits + 1 end,
        window_start = case when r.window_start < now() - p_window then now() else r.window_start end
  returning hits into v_hits;
  return v_hits <= p_max;
end;
$$;
revoke execute on function private.rate_hit(text, integer, interval) from public, anon, authenticated;

-- versão chamável só pelas Edge Functions (service role)
create or replace function public.api_rate_hit(p_key text, p_max integer, p_window_seconds integer)
returns boolean language sql security definer set search_path = public as $$
  select private.rate_hit(p_key, p_max, make_interval(secs => p_window_seconds));
$$;
revoke execute on function public.api_rate_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.api_rate_hit(text, integer, integer) to service_role;

-- ── 1) dono e código ───────────────────────────────────────
create or replace function private.guard_trip_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return new; -- service role / painel
  end if;
  -- quem não é dono pode editar nome/orçamento; dono e código ficam como estavam
  -- (sem erro, para a edição do membro não se perder na fila de sincronização)
  if old.owner_id is distinct from auth.uid() then
    new.owner_id := old.owner_id;
    new.invite_code := old.invite_code;
  end if;
  return new;
end;
$$;
drop trigger if exists trips_guard_owner on public.trips;
create trigger trips_guard_owner before update on public.trips
  for each row execute function private.guard_trip_owner();

-- gerar código novo (o antigo para de funcionar)
create or replace function public.regenerate_invite_code(p_trip_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_code text;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if not private.is_trip_owner(p_trip_id) then
    raise exception 'Só quem criou a viagem pode trocar o código';
  end if;
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.trips where invite_code = v_code);
  end loop;
  update public.trips set invite_code = v_code, updated_at = now() where id = p_trip_id;
  return v_code;
end;
$$;
revoke execute on function public.regenerate_invite_code(uuid) from public, anon;
grant execute on function public.regenerate_invite_code(uuid) to authenticated;

-- ── 2) participantes ───────────────────────────────────────
drop policy if exists members_write on public.trip_members;
drop policy if exists members_insert on public.trip_members;
drop policy if exists members_update on public.trip_members;
drop policy if exists members_delete on public.trip_members;

-- adicionar: participante sem conta, ou você mesmo
create policy members_insert on public.trip_members for insert to authenticated
  with check (private.is_trip_member(trip_id) and (user_id is null or user_id = auth.uid()));

-- editar: o seu, os sem conta, ou qualquer um se você for o dono
create policy members_update on public.trip_members for update to authenticated
  using (private.is_trip_member(trip_id) and (user_id is null or user_id = auth.uid() or private.is_trip_owner(trip_id)))
  with check (private.is_trip_member(trip_id) and (user_id is null or user_id = auth.uid() or private.is_trip_owner(trip_id)));

-- tirar: você mesmo (sair), os sem conta, ou qualquer um se você for o dono
create policy members_delete on public.trip_members for delete to authenticated
  using (private.is_trip_member(trip_id) and (user_id is null or user_id = auth.uid() or private.is_trip_owner(trip_id)));

-- ninguém troca a conta ligada a um participante (só assumir um nome sem conta, pela função join_trip)
create or replace function private.guard_member_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if old.user_id is not null and new.user_id is distinct from old.user_id then
    raise exception 'Não é possível trocar a conta de um participante';
  end if;
  if old.user_id is null and new.user_id is not null and new.user_id <> auth.uid() then
    raise exception 'Você só pode ligar a sua própria conta a um participante';
  end if;
  return new;
end;
$$;
drop trigger if exists members_guard_user on public.trip_members;
create trigger members_guard_user before update on public.trip_members
  for each row execute function private.guard_member_user();

-- ── 3) convite com limite de tentativas ─────────────────────
create or replace function public.join_trip(p_code text, p_name text, p_member_id uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_trip_id uuid;
begin
  if auth.uid() is null then
    raise exception 'É preciso estar logado para entrar numa viagem';
  end if;
  if not private.rate_hit('join:' || auth.uid(), 20, interval '1 hour') then
    raise exception 'Muitas tentativas com código de convite. Espere uma hora e tente de novo.';
  end if;

  select id into v_trip_id from public.trips where invite_code = upper(trim(p_code));
  if v_trip_id is null then
    return null; -- sem erro: um erro desfaria a contagem da tentativa. O app mostra "código não encontrado"
  end if;

  if exists (select 1 from public.trip_members where trip_id = v_trip_id and user_id = auth.uid()) then
    return v_trip_id;
  end if;

  if p_member_id is not null then
    update public.trip_members
       set user_id = auth.uid(), updated_at = now()
     where id = p_member_id and trip_id = v_trip_id and user_id is null;
    if found then
      return v_trip_id;
    end if;
  end if;

  insert into public.trip_members (id, trip_id, user_id, name)
  values (gen_random_uuid(), v_trip_id, auth.uid(), left(coalesce(nullif(trim(p_name), ''), 'Mochileiro'), 60));

  return v_trip_id;
end;
$$;

drop function if exists public.trip_open_members(text);
create function public.trip_open_members(p_code text)
returns table (id uuid, name text, trip_name text)
language plpgsql security definer volatile set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if not private.rate_hit('join:' || auth.uid(), 20, interval '1 hour') then
    raise exception 'Muitas tentativas com código de convite. Espere uma hora e tente de novo.';
  end if;
  return query
    select m.id, m.name, t.name
      from public.trips t
      join public.trip_members m on m.trip_id = t.id
     where t.invite_code = upper(trim(p_code))
       and m.user_id is null;
end;
$$;

revoke execute on function public.join_trip(text, text, uuid) from public, anon;
grant execute on function public.join_trip(text, text, uuid) to authenticated;
revoke execute on function public.trip_open_members(text) from public, anon;
grant execute on function public.trip_open_members(text) to authenticated;

-- ── 4) tamanho dos textos ──────────────────────────────────
alter table public.trips drop constraint if exists trips_len;
alter table public.trips add constraint trips_len check (char_length(name) <= 120 and char_length(invite_code) <= 12);
alter table public.trip_members drop constraint if exists members_len;
alter table public.trip_members add constraint members_len check (char_length(name) <= 60);
alter table public.stops drop constraint if exists stops_len;
alter table public.stops add constraint stops_len check (char_length(title) <= 160 and coalesce(char_length(city), 0) <= 120 and coalesce(char_length(notes), 0) <= 3000);
alter table public.expenses drop constraint if exists expenses_len;
alter table public.expenses add constraint expenses_len check (char_length(description) <= 200 and amount < 1000000 and cardinality(split_between) between 1 and 60);
alter table public.packing_items drop constraint if exists packing_len;
alter table public.packing_items add constraint packing_len check (char_length(name) <= 120 and char_length(category) <= 40);
alter table public.places drop constraint if exists places_len;
alter table public.places add constraint places_len check (
  char_length(name) <= 120 and char_length(city) <= 120 and coalesce(char_length(contact), 0) <= 200
  and coalesce(char_length(description), 0) <= 1500 and (price is null or (price >= 0 and price < 100000)));
alter table public.documents drop constraint if exists documents_len;
alter table public.documents add constraint documents_len check (char_length(title) <= 160 and coalesce(char_length(notes), 0) <= 1000);
alter table public.journal_entries drop constraint if exists journal_len;
alter table public.journal_entries add constraint journal_len check (coalesce(char_length(text), 0) <= 8000 and cardinality(photos) <= 12);
alter table public.polls drop constraint if exists polls_len;
alter table public.polls add constraint polls_len check (char_length(question) <= 200 and char_length(options::text) <= 4000);

-- ── 5) hostels: denúncia e limite de cadastro ──────────────
alter table public.places add column if not exists hidden boolean not null default false;

create table if not exists public.place_reports (
  place_id    uuid not null references public.places (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  reason      text not null check (char_length(reason) <= 300),
  created_at  timestamptz not null default now(),
  primary key (place_id, user_id)
);
alter table public.place_reports enable row level security;
drop policy if exists reports_insert on public.place_reports;
create policy reports_insert on public.place_reports for insert to authenticated with check (user_id = auth.uid());
drop policy if exists reports_select on public.place_reports;
create policy reports_select on public.place_reports for select to authenticated using (user_id = auth.uid());

create or replace function private.hide_reported_place()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.places set hidden = true
   where id = new.place_id and (select count(*) from public.place_reports where place_id = new.place_id) >= 3;
  return new;
end;
$$;
drop trigger if exists reports_hide on public.place_reports;
create trigger reports_hide after insert on public.place_reports for each row execute function private.hide_reported_place();

-- quem cadastrou continua vendo (para corrigir); os outros não veem o que foi escondido
drop policy if exists places_select on public.places;
create policy places_select on public.places for select to authenticated using (not hidden or created_by = auth.uid());
-- ninguém se "des-esconde" pelo app
create or replace function private.guard_place_hidden()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- só a contagem de denúncias (trigger interno) muda o "hidden"; o app não
  if auth.uid() is not null and pg_trigger_depth() = 1 and new.hidden is distinct from old.hidden then
    new.hidden := old.hidden;
  end if;
  return new;
end;
$$;
drop trigger if exists places_guard_hidden on public.places;
create trigger places_guard_hidden before update on public.places for each row execute function private.guard_place_hidden();

-- limite de 30 cadastros/edições de lugar por pessoa por dia
create or replace function private.limit_place_inserts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not private.rate_hit('place:' || auth.uid(), 30, interval '1 day') then
    raise exception 'Limite de cadastros por hoje atingido. Tente amanhã.';
  end if;
  new.hidden := false;
  return new;
end;
$$;
drop trigger if exists places_limit_insert on public.places;
create trigger places_limit_insert before insert on public.places for each row execute function private.limit_place_inserts();
