-- Rota Mochileira — schema inicial
-- Rode este arquivo no SQL Editor do Supabase (ou `supabase db push`).
-- Todos os IDs são gerados no celular (uuid), para o app funcionar offline.

-- ─────────────────────────────────────────────────────────────
-- Tabelas
-- ─────────────────────────────────────────────────────────────

create table if not exists public.trips (
  id           uuid primary key,
  name         text not null,
  start_date   date,
  end_date     date,
  currency     text not null default 'BRL',
  invite_code  text not null unique default upper(substr(md5(random()::text), 1, 6)),
  owner_id     uuid not null references auth.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Participantes da viagem. user_id é nulo para quem não tem o app
-- (ex.: um amigo que só entra na divisão de gastos).
create table if not exists public.trip_members (
  id          uuid primary key,
  trip_id     uuid not null references public.trips (id) on delete cascade,
  user_id     uuid references auth.users (id) on delete set null,
  name        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (trip_id, user_id)
);

-- Paradas do roteiro
create table if not exists public.stops (
  id          uuid primary key,
  trip_id     uuid not null references public.trips (id) on delete cascade,
  title       text not null,
  city        text,
  date        date,
  notes       text,
  lat         double precision,
  lng         double precision,
  position    integer not null default 0,
  done        boolean not null default false,
  updated_at  timestamptz not null default now()
);

-- Gastos em grupo. split_between guarda ids de trip_members.
create table if not exists public.expenses (
  id             uuid primary key,
  trip_id        uuid not null references public.trips (id) on delete cascade,
  description    text not null,
  amount         numeric(12, 2) not null check (amount > 0),
  category       text not null default 'outros',
  paid_by        uuid not null references public.trip_members (id) on delete cascade,
  split_between  uuid[] not null,
  date           date not null default current_date,
  updated_at     timestamptz not null default now()
);

-- Itens da mochila (lista compartilhada da viagem)
create table if not exists public.packing_items (
  id          uuid primary key,
  trip_id     uuid not null references public.trips (id) on delete cascade,
  name        text not null,
  category    text not null default 'geral',
  checked     boolean not null default false,
  updated_at  timestamptz not null default now()
);

-- Hostels e voluntariados (catálogo colaborativo entre usuários)
create table if not exists public.places (
  id           uuid primary key,
  type         text not null check (type in ('hostel', 'voluntariado')),
  name         text not null,
  city         text not null,
  price        numeric(10, 2),
  contact      text,
  description  text,
  lat          double precision,
  lng          double precision,
  created_by   uuid references auth.users (id) on delete set null,
  updated_at   timestamptz not null default now()
);

create index if not exists trip_members_user_idx on public.trip_members (user_id);
create index if not exists stops_trip_idx on public.stops (trip_id);
create index if not exists expenses_trip_idx on public.expenses (trip_id);
create index if not exists packing_trip_idx on public.packing_items (trip_id);
create index if not exists places_city_idx on public.places (lower(city));

-- ─────────────────────────────────────────────────────────────
-- Funções auxiliares
-- ─────────────────────────────────────────────────────────────

-- Fica no schema "private" (fora da API) e é security definer para evitar
-- recursão nas políticas de trip_members.
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.is_trip_member(p_trip_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.trip_members m
    where m.trip_id = p_trip_id and m.user_id = auth.uid()
  ) or exists (
    select 1 from public.trips t
    where t.id = p_trip_id and t.owner_id = auth.uid()
  );
$$;

-- Entrar numa viagem pelo código de convite.
-- Se p_member_id for informado, o usuário "assume" um participante
-- que já existia só com nome (ex.: alguém adicionado antes de ter o app).
create or replace function public.join_trip(p_code text, p_name text, p_member_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip_id uuid;
begin
  if auth.uid() is null then
    raise exception 'É preciso estar logado para entrar numa viagem';
  end if;

  select id into v_trip_id from public.trips where invite_code = upper(trim(p_code));
  if v_trip_id is null then
    raise exception 'Código de convite não encontrado';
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
  values (gen_random_uuid(), v_trip_id, auth.uid(), coalesce(nullif(trim(p_name), ''), 'Mochileiro'));

  return v_trip_id;
end;
$$;

-- Lista participantes "sem conta" de uma viagem pelo código (para assumir um nome ao entrar)
create or replace function public.trip_open_members(p_code text)
returns table (id uuid, name text, trip_name text)
language sql
security definer
stable
set search_path = public
as $$
  select m.id, m.name, t.name
    from public.trips t
    join public.trip_members m on m.trip_id = t.id
   where t.invite_code = upper(trim(p_code))
     and m.user_id is null
     and auth.uid() is not null;
$$;

grant execute on function public.join_trip(text, text, uuid) to authenticated;
grant execute on function public.trip_open_members(text) to authenticated;
revoke execute on function private.is_trip_member(uuid) from public, anon;
grant execute on function private.is_trip_member(uuid) to authenticated;
revoke execute on function public.join_trip(text, text, uuid) from public, anon;
revoke execute on function public.trip_open_members(text) from public, anon;

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────

alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.stops enable row level security;
alter table public.expenses enable row level security;
alter table public.packing_items enable row level security;
alter table public.places enable row level security;

-- trips
drop policy if exists trips_select on public.trips;
create policy trips_select on public.trips for select to authenticated
  using (private.is_trip_member(id));
drop policy if exists trips_insert on public.trips;
create policy trips_insert on public.trips for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists trips_update on public.trips;
create policy trips_update on public.trips for update to authenticated
  using (private.is_trip_member(id)) with check (private.is_trip_member(id));
drop policy if exists trips_delete on public.trips;
create policy trips_delete on public.trips for delete to authenticated
  using (owner_id = auth.uid());

-- trip_members
drop policy if exists members_select on public.trip_members;
create policy members_select on public.trip_members for select to authenticated
  using (private.is_trip_member(trip_id));
drop policy if exists members_write on public.trip_members;
create policy members_write on public.trip_members for all to authenticated
  using (private.is_trip_member(trip_id))
  with check (private.is_trip_member(trip_id) and (user_id is null or user_id = auth.uid()));

-- stops / expenses / packing_items: qualquer membro da viagem lê e edita
drop policy if exists stops_all on public.stops;
create policy stops_all on public.stops for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));

drop policy if exists expenses_all on public.expenses;
create policy expenses_all on public.expenses for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));

drop policy if exists packing_all on public.packing_items;
create policy packing_all on public.packing_items for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));

-- places: todo usuário logado vê; só quem criou edita/apaga
drop policy if exists places_select on public.places;
create policy places_select on public.places for select to authenticated using (true);
drop policy if exists places_insert on public.places;
create policy places_insert on public.places for insert to authenticated
  with check (created_by = auth.uid());
drop policy if exists places_update on public.places;
create policy places_update on public.places for update to authenticated
  using (created_by = auth.uid()) with check (created_by = auth.uid());
drop policy if exists places_delete on public.places;
create policy places_delete on public.places for delete to authenticated
  using (created_by = auth.uid());
