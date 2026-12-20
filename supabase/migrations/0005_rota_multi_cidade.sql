-- Rota multi-cidade: cada viagem tem trechos (cidade + noites) em ordem.
-- As datas de cada trecho não são guardadas: saem de trips.start_date somado
-- às noites dos trechos anteriores, então só existe uma fonte da verdade.
-- Ordem oficial dos trechos: (position, id). O app deve usar a mesma.

create table public.trip_legs (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  city text not null check (char_length(btrim(city)) between 1 and 80),
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  nights integer not null default 1 check (nights between 1 and 365),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index trip_legs_trip_position_idx on public.trip_legs (trip_id, position, id);

-- Menor privilégio: visitante sem login não tem nada a fazer nesta tabela.
revoke all on public.trip_legs from anon;
grant select, insert, update, delete on public.trip_legs to authenticated;

alter table public.trip_legs enable row level security;

create policy legs_all on public.trip_legs
  for all to authenticated
  using (private.is_trip_member(trip_id))
  with check (private.is_trip_member(trip_id));

-- Muda as noites de um trecho e empurra (ou puxa) as datas de tudo que vem
-- depois dele, numa transação só.
--
-- Regra: passeios com data >= dia de saída antigo do trecho pertencem aos
-- trechos seguintes e andam junto com a diferença de noites. O dia de saída
-- é o dia de viagem e conta como o primeiro dia da próxima cidade.
-- Ao diminuir noites, passeios que ficaram nos dias removidos não são movidos;
-- a contagem volta em "overlapping" para o app avisar o usuário.
--
-- SECURITY INVOKER: as políticas de RLS de trips, trip_legs e stops valem.
create or replace function public.set_leg_nights(p_leg_id uuid, p_nights integer)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_leg public.trip_legs;
  v_trip public.trips;
  v_delta integer;
  v_old_end date;
  v_new_end date;
  v_shifted integer := 0;
  v_overlapping integer := 0;
begin
  if p_nights is null or p_nights < 1 or p_nights > 365 then
    raise exception 'O número de noites precisa ficar entre 1 e 365';
  end if;

  select * into v_leg from public.trip_legs where id = p_leg_id;
  if not found or not private.is_trip_member(v_leg.trip_id) then
    raise exception 'Trecho não encontrado';
  end if;

  -- Trava a viagem para duas pessoas do grupo não empurrarem datas ao mesmo tempo.
  select * into v_trip from public.trips where id = v_leg.trip_id for update;
  if not found then
    raise exception 'Trecho não encontrado';
  end if;

  -- Relê o trecho depois da trava: outra edição pode ter mudado as noites.
  select * into v_leg from public.trip_legs where id = p_leg_id;

  v_delta := p_nights - v_leg.nights;
  if v_delta = 0 then
    return jsonb_build_object('shifted', 0, 'overlapping', 0, 'delta_days', 0);
  end if;

  update public.trip_legs
     set nights = p_nights, updated_at = now()
   where id = p_leg_id;

  -- Sem data de início (datas flexíveis) não há datas para empurrar.
  if v_trip.start_date is not null then
    select v_trip.start_date + coalesce(sum(l.nights), 0)::integer + v_leg.nights
      into v_old_end
      from public.trip_legs l
     where l.trip_id = v_leg.trip_id
       and (l.position, l.id) < (v_leg.position, v_leg.id);

    v_new_end := v_old_end + v_delta;

    -- Conta antes de mover: são os passeios que ficam nos dias removidos.
    if v_delta < 0 then
      select count(*) into v_overlapping
        from public.stops
       where trip_id = v_leg.trip_id
         and date >= v_new_end
         and date < v_old_end;
    end if;

    update public.stops
       set date = date + v_delta, updated_at = now()
     where trip_id = v_leg.trip_id
       and date >= v_old_end;
    get diagnostics v_shifted = row_count;

    if v_trip.end_date is not null then
      update public.trips
         set end_date = end_date + v_delta, updated_at = now()
       where id = v_trip.id;
    end if;
  end if;

  return jsonb_build_object(
    'shifted', v_shifted,
    'overlapping', v_overlapping,
    'delta_days', v_delta
  );
end;
$$;

revoke all on function public.set_leg_nights(uuid, integer) from public, anon;
grant execute on function public.set_leg_nights(uuid, integer) to authenticated;
