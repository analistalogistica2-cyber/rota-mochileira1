-- Recuperada do histórico do Supabase (migration hostel_price_reference + hostel_reference_aliases, versão 20261219161125 e 20261219161538).
-- O código do app de 19/12 se perdeu, mas o banco guardou o SQL aplicado.

-- Médias de diária de hostel por cidade (pesquisa manual, valores em dólar convertidos para real).
create table if not exists public.hostel_price_reference (
  id bigint generated always as identity primary key,
  city text not null,
  state text not null,
  lat double precision not null,
  lng double precision not null,
  dorm_usd numeric not null,
  private_usd numeric,
  hostels_count integer,
  source text not null,
  researched_at date not null,
  unique (city, state)
);
alter table public.hostel_price_reference enable row level security;
create policy hostel_price_reference_read on public.hostel_price_reference for select to authenticated using (true);
revoke insert, update, delete, truncate on public.hostel_price_reference from anon, authenticated;

-- Câmbio usado para converter (dá pra atualizar sem mexer no app)
create table if not exists public.app_settings (key text primary key, value text not null, updated_at timestamptz not null default now());
alter table public.app_settings enable row level security;
create policy app_settings_read on public.app_settings for select to authenticated using (true);
revoke insert, update, delete, truncate on public.app_settings from anon, authenticated;
insert into public.app_settings (key, value) values ('usd_brl', '5.05') on conflict (key) do nothing;

-- Estimativa para um ponto: cidade de referência mais próxima (até 80 km), valores já em reais
create or replace function public.hostel_price_estimate(p_lat double precision, p_lng double precision)
returns table (city text, state text, distance_km double precision, dorm_brl numeric, private_brl numeric, hostels_count integer, source text, researched_at date, usd_brl numeric)
language sql stable security invoker set search_path = public as $$
  with fx as (select value::numeric r from public.app_settings where key = 'usd_brl'),
  d as (
    select h.*, 6371 * 2 * asin(sqrt(power(sin(radians(h.lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(h.lat)) * power(sin(radians(h.lng - p_lng) / 2), 2))) km
    from public.hostel_price_reference h
  )
  select d.city, d.state, round(d.km::numeric, 1)::double precision, round(d.dorm_usd * fx.r / 5) * 5, case when d.private_usd is null then null else round(d.private_usd * fx.r / 5) * 5 end,
         d.hostels_count, d.source, d.researched_at, fx.r
  from d, fx where d.km <= 80 order by d.km limit 1;
$$;
grant execute on function public.hostel_price_estimate(double precision, double precision) to authenticated;

alter table public.hostel_price_reference add column if not exists aliases text[] not null default '{}';
update public.hostel_price_reference set aliases = v.a from (values
 ('Florianópolis', array['floripa','ilha da magia']),
 ('Jericoacoara', array['jeri','jijoca']),
 ('Fernando de Noronha', array['noronha']),
 ('Lençóis (Chapada Diamantina)', array['chapada diamantina','lencois','chapada']),
 ('Alto Paraíso de Goiás (Chapada dos Veadeiros)', array['chapada dos veadeiros','veadeiros','alto paraiso']),
 ('Rio de Janeiro', array['rio','rj']),
 ('São Paulo', array['sampa','sp']),
 ('Belo Horizonte', array['bh','beaga']),
 ('Foz do Iguaçu', array['foz','cataratas']),
 ('Ilha Grande', array['abraao','vila do abraao']),
 ('Pipa', array['praia da pipa','tibau do sul']),
 ('Porto de Galinhas', array['galinhas','ipojuca']),
 ('Morro de São Paulo', array['morro','cairu']),
 ('Arraial d''Ajuda', array['arraial dajuda','arraial da ajuda']),
 ('Búzios', array['armacao dos buzios']),
 ('Brasília', array['df']),
 ('Porto Seguro', array['porto']),
 ('João Pessoa', array['jampa'])
) as v(c, a) where city = v.c;

-- Dados de referência (médias de diária pesquisadas em 19/12/2026, em dólar).
-- Em banco novo entram todos; em banco que já tem, nada muda.
insert into public.hostel_price_reference (city, state, lat, lng, dorm_usd, private_usd, hostels_count, source, researched_at, aliases) values
  ('Alto Paraíso de Goiás (Chapada dos Veadeiros)', 'GO', -14.1305, -47.51, 25, null, 10, 'Hostelz.com', '2026-12-19', array['chapada dos veadeiros', 'veadeiros', 'alto paraiso']::text[]),
  ('Arraial d''Ajuda', 'BA', -16.486, -39.07, 27, 107, 8, 'Hostelz.com', '2026-12-19', array['arraial dajuda', 'arraial da ajuda']::text[]),
  ('Arraial do Cabo', 'RJ', -22.9661, -42.0278, 16, 40, 19, 'Hostelz.com (média mensal)', '2026-12-19', '{}'::text[]),
  ('Belém', 'PA', -1.4558, -48.4902, 15, 51, 33, 'Hostelz.com (média mensal)', '2026-12-19', '{}'::text[]),
  ('Belo Horizonte', 'MG', -19.9167, -43.9345, 18, 58, 30, 'Hostelz.com', '2026-12-19', array['bh', 'beaga']::text[]),
  ('Bonito', 'MS', -21.1261, -56.4836, 17, null, 2, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Brasília', 'DF', -15.7939, -47.8828, 20, 48, 7, 'BudgetYourTrip / Hostelz.com', '2026-12-19', array['df']::text[]),
  ('Búzios', 'RJ', -22.7469, -41.8817, 17, 80, 21, 'Hostelz.com', '2026-12-19', array['armacao dos buzios']::text[]),
  ('Curitiba', 'PR', -25.4284, -49.2733, 18, 42, 16, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Fernando de Noronha', 'PE', -3.854, -32.424, 43, null, 8, 'Hostelz.com', '2026-12-19', array['noronha']::text[]),
  ('Florianópolis', 'SC', -27.5954, -48.548, 25, 75, 101, 'Hostelz.com', '2026-12-19', array['floripa', 'ilha da magia']::text[]),
  ('Fortaleza', 'CE', -3.7319, -38.5267, 16, 37, 13, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Foz do Iguaçu', 'PR', -25.5469, -54.5882, 28, 88, 18, 'Hostelz.com', '2026-12-19', array['foz', 'cataratas']::text[]),
  ('Gramado', 'RS', -29.3788, -50.874, 18, 73, 4, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Ilha Grande', 'RJ', -23.143, -44.169, 30, 122, 19, 'Hostelz.com', '2026-12-19', array['abraao', 'vila do abraao']::text[]),
  ('Ilhabela', 'SP', -23.7781, -45.3581, 19, 97, 10, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Itacaré', 'BA', -14.2784, -38.9967, 22, 81, 26, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Jericoacoara', 'CE', -2.7975, -40.5137, 21, 50, 8, 'Hostelz.com (média mensal)', '2026-12-19', array['jeri', 'jijoca']::text[]),
  ('João Pessoa', 'PB', -7.1195, -34.845, 13, 30, 16, 'Hostelz.com', '2026-12-19', array['jampa']::text[]),
  ('Lençóis (Chapada Diamantina)', 'BA', -12.563, -41.389, 14, 27, 16, 'Hostelz.com', '2026-12-19', array['chapada diamantina', 'lencois', 'chapada']::text[]),
  ('Maceió', 'AL', -9.6658, -35.7353, 17, 47, 11, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Manaus', 'AM', -3.119, -60.0217, 22, 53, 9, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Morro de São Paulo', 'BA', -13.38, -38.913, 23, 105, 13, 'Hostelz.com', '2026-12-19', array['morro', 'cairu']::text[]),
  ('Natal', 'RN', -5.7945, -35.211, 20, 29, 13, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Ouro Preto', 'MG', -20.3856, -43.5035, 14, null, 10, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Paraty', 'RJ', -23.2178, -44.7131, 22, 103, 33, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Pipa', 'RN', -6.2282, -35.0466, 19, 56, 30, 'Hostelz.com', '2026-12-19', array['praia da pipa', 'tibau do sul']::text[]),
  ('Porto Alegre', 'RS', -30.0346, -51.2177, 15, null, 11, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Porto de Galinhas', 'PE', -8.503, -35.005, 18, 34, 6, 'Hostelz.com', '2026-12-19', array['galinhas', 'ipojuca']::text[]),
  ('Porto Seguro', 'BA', -16.4497, -39.0647, 22, 43, 20, 'Hostelz.com', '2026-12-19', array['porto']::text[]),
  ('Recife', 'PE', -8.0476, -34.877, 16, 41, 23, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('Rio de Janeiro', 'RJ', -22.9068, -43.1729, 35, 120, 151, 'Hostelz.com', '2026-12-19', array['rio', 'rj']::text[]),
  ('Salvador', 'BA', -12.9777, -38.5016, 23, 61, 55, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('São Luís', 'MA', -2.5297, -44.3028, 24, 61, 17, 'Hostelz.com', '2026-12-19', '{}'::text[]),
  ('São Paulo', 'SP', -23.5505, -46.6333, 18, 53, 117, 'Hostelz.com', '2026-12-19', array['sampa', 'sp']::text[]),
  ('Ubatuba', 'SP', -23.4336, -45.0838, 20, 65, 41, 'Hostelz.com', '2026-12-19', '{}'::text[])
on conflict (city, state) do nothing;
