-- Recuperada do histórico do Supabase (migration roteiro_por_dia, versão 20261218231606).
-- O código do app de 19/12 se perdeu, mas o banco guardou o SQL aplicado.

alter table public.stops add column if not exists time text;
alter table public.stops add column if not exists kind text not null default 'passeio';
alter table public.stops add column if not exists photo_url text;
alter table public.stops add column if not exists source_url text;
alter table public.stops add column if not exists source_label text;

alter table public.stops drop constraint if exists stops_extra_len;
alter table public.stops add constraint stops_extra_len check (
  (time is null or time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
  and kind in ('passeio', 'comer', 'museu', 'praia', 'natureza', 'transporte', 'hospedagem', 'noite', 'outro')
  and coalesce(char_length(photo_url), 0) <= 600
  and (photo_url is null or photo_url ~ '^https://')
  and coalesce(char_length(source_url), 0) <= 400
  and (source_url is null or source_url ~ '^https://')
  and coalesce(char_length(source_label), 0) <= 80
);
