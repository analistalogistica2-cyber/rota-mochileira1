-- Rota Mochileira — orçamento, carteira de documentos, diário com fotos e votação do grupo

-- ── orçamento ──────────────────────────────────────────────
alter table public.trips
  add column if not exists budget_total numeric(12, 2) check (budget_total is null or budget_total > 0),
  add column if not exists budget_daily numeric(12, 2) check (budget_daily is null or budget_daily > 0);

-- ── carteira de documentos ─────────────────────────────────
-- private = só quem cadastrou vê (RG, passaporte). Passagens e reservas costumam ser do grupo.
create table if not exists public.documents (
  id          uuid primary key,
  trip_id     uuid not null references public.trips (id) on delete cascade,
  owner_id    uuid references auth.users (id) on delete cascade,
  kind        text not null default 'outro' check (kind in ('passagem', 'reserva', 'documento', 'outro')),
  title       text not null,
  date        date,
  notes       text,
  photo       text, -- caminho no Storage: <trip_id>/<arquivo> ou <trip_id>/privado/<arquivo>
  private     boolean not null default false,
  updated_at  timestamptz not null default now()
);
create index if not exists documents_trip_idx on public.documents (trip_id);

-- ── diário ─────────────────────────────────────────────────
create table if not exists public.journal_entries (
  id          uuid primary key,
  trip_id     uuid not null references public.trips (id) on delete cascade,
  author_id   uuid references public.trip_members (id) on delete set null,
  stop_id     uuid references public.stops (id) on delete set null,
  date        date not null default current_date,
  text        text,
  photos      text[] not null default '{}',
  updated_at  timestamptz not null default now()
);
create index if not exists journal_trip_idx on public.journal_entries (trip_id);

-- ── votação ────────────────────────────────────────────────
create table if not exists public.polls (
  id          uuid primary key,
  trip_id     uuid not null references public.trips (id) on delete cascade,
  question    text not null,
  options     jsonb not null, -- [{ "id": "a1", "text": "Praia do Forte" }, ...]
  created_by  uuid references public.trip_members (id) on delete set null,
  closed      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 8)
);
create index if not exists polls_trip_idx on public.polls (trip_id);

-- o id do voto é gerado a partir de enquete + participante, então votar de novo troca o voto
create table if not exists public.poll_votes (
  id          uuid primary key,
  poll_id     uuid not null references public.polls (id) on delete cascade,
  trip_id     uuid not null references public.trips (id) on delete cascade,
  member_id   uuid not null references public.trip_members (id) on delete cascade,
  option_id   text not null,
  updated_at  timestamptz not null default now(),
  unique (poll_id, member_id)
);
create index if not exists poll_votes_trip_idx on public.poll_votes (trip_id);

-- ── RLS ────────────────────────────────────────────────────
alter table public.documents enable row level security;
alter table public.journal_entries enable row level security;
alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;

drop policy if exists documents_all on public.documents;
create policy documents_all on public.documents for all to authenticated
  using (private.is_trip_member(trip_id) and (not private or owner_id = auth.uid()))
  with check (private.is_trip_member(trip_id) and (not private or owner_id = auth.uid()));

drop policy if exists journal_all on public.journal_entries;
create policy journal_all on public.journal_entries for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));

drop policy if exists polls_all on public.polls;
create policy polls_all on public.polls for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));

drop policy if exists poll_votes_all on public.poll_votes;
create policy poll_votes_all on public.poll_votes for all to authenticated
  using (private.is_trip_member(trip_id))
  with check (
    private.is_trip_member(trip_id)
    and exists (select 1 from public.polls p where p.id = poll_id and p.trip_id = poll_votes.trip_id and not p.closed)
  );

-- ── fotos (Storage) ────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-files', 'trip-files', false, 10485760, array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do nothing;

-- quem é da viagem acessa a pasta <trip_id>/; a subpasta privado/ só o dono do arquivo
create or replace function private.can_access_trip_file(p_name text, p_owner text)
returns boolean
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  parts text[] := storage.foldername(p_name);
  v_trip uuid;
begin
  begin
    v_trip := parts[1]::uuid;
  exception when others then
    return false;
  end;
  if not private.is_trip_member(v_trip) then
    return false;
  end if;
  if coalesce(parts[2], '') = 'privado' then
    return p_owner is null or p_owner = auth.uid()::text;
  end if;
  return true;
end;
$$;
revoke execute on function private.can_access_trip_file(text, text) from public, anon;
grant execute on function private.can_access_trip_file(text, text) to authenticated;

drop policy if exists trip_files_select on storage.objects;
create policy trip_files_select on storage.objects for select to authenticated
  using (bucket_id = 'trip-files' and private.can_access_trip_file(name, owner_id));
drop policy if exists trip_files_insert on storage.objects;
create policy trip_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-files' and private.can_access_trip_file(name, auth.uid()::text));
drop policy if exists trip_files_update on storage.objects;
create policy trip_files_update on storage.objects for update to authenticated
  using (bucket_id = 'trip-files' and private.can_access_trip_file(name, owner_id))
  with check (bucket_id = 'trip-files' and private.can_access_trip_file(name, owner_id));
drop policy if exists trip_files_delete on storage.objects;
create policy trip_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'trip-files' and private.can_access_trip_file(name, owner_id));
