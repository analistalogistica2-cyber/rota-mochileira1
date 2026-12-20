-- Cache das buscas de hostels no OpenStreetMap (usado só pela Edge Function nearby-hostels, com a service role)
create table if not exists public.nearby_cache (
  cell        text primary key,
  elements    jsonb not null,
  fetched_at  timestamptz not null default now()
);
alter table public.nearby_cache enable row level security;
revoke all on public.nearby_cache from anon, authenticated;
