-- Recuperada do histórico do Supabase (migration fix_trips_upsert_rls_owner, versão 20261219154216).
-- O código do app de 19/12 se perdeu, mas o banco guardou o SQL aplicado.

-- O dono precisa enxergar a viagem na mesma instrução em que ela é criada (upsert / returning).
drop policy if exists trips_select on public.trips;
create policy trips_select on public.trips for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_trip_member(id));

drop policy if exists trips_update on public.trips;
create policy trips_update on public.trips for update to authenticated
  using (owner_id = (select auth.uid()) or private.is_trip_member(id))
  with check (owner_id = (select auth.uid()) or private.is_trip_member(id));
