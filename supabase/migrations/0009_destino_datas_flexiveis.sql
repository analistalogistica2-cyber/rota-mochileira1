-- Recuperada do histórico do Supabase (migration trips_destination_flexible_dates, versão 20261219162209).
-- O código do app de 19/12 se perdeu, mas o banco guardou o SQL aplicado.

alter table public.trips
  add column if not exists destination_name text,
  add column if not exists destination_lat double precision,
  add column if not exists destination_lng double precision,
  add column if not exists date_mode text not null default 'fixed',
  add column if not exists flex_month date,
  add column if not exists flex_nights integer;
alter table public.trips drop constraint if exists trips_date_mode_check;
alter table public.trips add constraint trips_date_mode_check check (date_mode in ('fixed', 'flexible'));
alter table public.trips drop constraint if exists trips_flex_nights_check;
alter table public.trips add constraint trips_flex_nights_check check (flex_nights is null or flex_nights between 1 and 365);
alter table public.trips drop constraint if exists trips_dates_order_check;
alter table public.trips add constraint trips_dates_order_check check (start_date is null or end_date is null or end_date >= start_date);
