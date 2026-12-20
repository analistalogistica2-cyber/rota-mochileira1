// Testes da migration trip_legs num Postgres local (PGlite).
// Os stubs abaixo imitam o que o Supabase já tem: auth.uid(), papel
// "authenticated", private.is_trip_member e as políticas de trips/stops.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const MIGRATION = readFileSync(new URL('../../supabase/migrations/0005_rota_multi_cidade.sql', import.meta.url), 'utf8');

const OWNER = '00000000-0000-0000-0000-00000000000a';
const MEMBER = '00000000-0000-0000-0000-00000000000b';
const OUTSIDER = '00000000-0000-0000-0000-00000000000c';
const TRIP = '10000000-0000-0000-0000-000000000001';
const FLEX_TRIP = '10000000-0000-0000-0000-000000000002';

const SETUP = `
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create table public.trips (
  id uuid primary key, owner_id uuid not null, start_date date, end_date date,
  updated_at timestamptz default now());
create table public.trip_members (
  id uuid primary key default gen_random_uuid(), trip_id uuid references public.trips(id), user_id uuid);
create table public.stops (
  id uuid primary key default gen_random_uuid(), trip_id uuid references public.trips(id),
  title text, date date, updated_at timestamptz default now());

create schema private;
create function private.is_trip_member(p_trip_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.trip_members m where m.trip_id = p_trip_id and m.user_id = auth.uid())
      or exists (select 1 from public.trips t where t.id = p_trip_id and t.owner_id = auth.uid());
$$;
grant usage on schema private, auth, public to authenticated;
grant execute on all functions in schema private, auth to authenticated;

alter table public.trips enable row level security;
alter table public.stops enable row level security;
alter table public.trip_members enable row level security;
create policy trips_select on public.trips for select to authenticated
  using (owner_id = auth.uid() or private.is_trip_member(id));
create policy trips_update on public.trips for update to authenticated
  using (owner_id = auth.uid() or private.is_trip_member(id))
  with check (owner_id = auth.uid() or private.is_trip_member(id));
create policy stops_all on public.stops for all to authenticated
  using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));
create policy members_select on public.trip_members for select to authenticated
  using (private.is_trip_member(trip_id));
grant select, insert, update, delete on all tables in schema public to authenticated;
`;

const SEED = `
insert into public.trips values
  ('${TRIP}', '${OWNER}', '2027-01-10', '2027-01-19'),
  ('${FLEX_TRIP}', '${OWNER}', null, null);
insert into public.trip_members (trip_id, user_id) values ('${TRIP}', '${MEMBER}');
insert into public.trip_legs (id, trip_id, city, nights, position) values
  ('20000000-0000-0000-0000-000000000001', '${TRIP}', 'Rio de Janeiro', 3, 0),
  ('20000000-0000-0000-0000-000000000002', '${TRIP}', 'Paraty', 2, 1),
  ('20000000-0000-0000-0000-000000000003', '${TRIP}', 'Salvador', 4, 2),
  ('20000000-0000-0000-0000-000000000009', '${FLEX_TRIP}', 'Florianópolis', 2, 0);
insert into public.stops (title, trip_id, date) values
  ('Cristo', '${TRIP}', '2027-01-11'),
  ('Trindade', '${TRIP}', '2027-01-14'),
  ('Ônibus para Salvador', '${TRIP}', '2027-01-15'),
  ('Pelourinho', '${TRIP}', '2027-01-17');
`;

const PARATY = '20000000-0000-0000-0000-000000000002';
const FLORIPA = '20000000-0000-0000-0000-000000000009';

const db = new PGlite();
await db.exec(SETUP);
await db.exec(MIGRATION);
await db.exec(SEED);

async function as(user, sql, params = []) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role;');
  }
}

async function stopDates() {
  const r = await db.query(`select title, date::text d from public.stops where trip_id = $1 order by title`, [TRIP]);
  return Object.fromEntries(r.rows.map((x) => [x.title, x.d]));
}

async function endDate(trip) {
  return (await db.query(`select end_date::text e from public.trips where id = $1`, [trip])).rows[0].e;
}

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push(['ok', name]);
  } catch (e) {
    results.push(['FAIL', name, e.message]);
  }
}

await test('membro aumenta Paraty para 3 noites e tudo depois anda 1 dia', async () => {
  const r = await as(MEMBER, 'select public.set_leg_nights($1, 3) res', [PARATY]);
  assert.deepEqual(r.rows[0].res, { shifted: 2, overlapping: 0, delta_days: 1 });
  assert.deepEqual(await stopDates(), {
    Cristo: '2027-01-11',
    Trindade: '2027-01-14',
    'Ônibus para Salvador': '2027-01-16',
    Pelourinho: '2027-01-18',
  });
  assert.equal(await endDate(TRIP), '2027-01-20');
});

await test('diminuir para 1 noite puxa as datas e avisa o passeio que sobrou', async () => {
  const r = await as(OWNER, 'select public.set_leg_nights($1, 1) res', [PARATY]);
  assert.deepEqual(r.rows[0].res, { shifted: 2, overlapping: 1, delta_days: -2 });
  assert.deepEqual(await stopDates(), {
    Cristo: '2027-01-11',
    Trindade: '2027-01-14',
    'Ônibus para Salvador': '2027-01-14',
    Pelourinho: '2027-01-16',
  });
  assert.equal(await endDate(TRIP), '2027-01-18');
});

await test('mesmo número de noites não muda nada', async () => {
  const before = await stopDates();
  const r = await as(OWNER, 'select public.set_leg_nights($1, 1) res', [PARATY]);
  assert.deepEqual(r.rows[0].res, { shifted: 0, overlapping: 0, delta_days: 0 });
  assert.deepEqual(await stopDates(), before);
});

await test('pessoa de fora da viagem não consegue mudar noites', async () => {
  await assert.rejects(as(OUTSIDER, 'select public.set_leg_nights($1, 5)', [PARATY]), /Trecho não encontrado/);
  const n = (await db.query('select nights from public.trip_legs where id = $1', [PARATY])).rows[0].nights;
  assert.equal(n, 1);
});

await test('pessoa de fora da viagem não enxerga os trechos', async () => {
  const r = await as(OUTSIDER, 'select count(*)::int c from public.trip_legs');
  assert.equal(r.rows[0].c, 0);
});

await test('pessoa de fora não consegue criar trecho em viagem alheia', async () => {
  await assert.rejects(
    as(OUTSIDER, `insert into public.trip_legs (trip_id, city, nights) values ($1, 'Recife', 2)`, [TRIP]),
    /row-level security/,
  );
});

await test('noites fora de 1 a 365 são recusadas', async () => {
  await assert.rejects(as(OWNER, 'select public.set_leg_nights($1, 0)', [PARATY]), /entre 1 e 365/);
  await assert.rejects(as(OWNER, 'select public.set_leg_nights($1, 400)', [PARATY]), /entre 1 e 365/);
});

await test('viagem com datas flexíveis só muda as noites', async () => {
  const r = await as(OWNER, 'select public.set_leg_nights($1, 4) res', [FLORIPA]);
  assert.deepEqual(r.rows[0].res, { shifted: 0, overlapping: 0, delta_days: 2 });
  const n = (await db.query('select nights from public.trip_legs where id = $1', [FLORIPA])).rows[0].nights;
  assert.equal(n, 4);
  assert.equal(await endDate(FLEX_TRIP), null);
});

await test('cidade vazia é recusada', async () => {
  await assert.rejects(
    as(OWNER, `insert into public.trip_legs (trip_id, city, nights) values ($1, '   ', 2)`, [TRIP]),
    /check constraint/,
  );
});

await test('anon não pode chamar set_leg_nights', async () => {
  await db.exec('set role anon;');
  try {
    await assert.rejects(db.query('select public.set_leg_nights($1, 2)', [PARATY]), /permission denied/);
  } finally {
    await db.exec('reset role;');
  }
});

for (const r of results) console.log(r.join(' | '));
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed} ok, ${failed} falhas`);
process.exit(failed ? 1 : 0);
