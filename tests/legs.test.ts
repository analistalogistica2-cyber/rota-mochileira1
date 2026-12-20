// Rota multi-cidade: `npm test`
// Os cenários espelham os testes da função public.set_leg_nights no Supabase,
// para o app e o banco seguirem a mesma regra.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { legDates, planNightsChange, routeSummary, sortLegs } from '../src/lib/legs.ts';

const leg = (id: string, city: string, nights: number, position: number) => ({
  id,
  trip_id: 't',
  city,
  lat: null,
  lng: null,
  nights,
  position,
  created_at: '',
  updated_at: '',
});
const stop = (id: string, date: string | null) => ({
  id,
  trip_id: 't',
  title: id,
  city: null,
  date,
  notes: null,
  lat: null,
  lng: null,
  position: 0,
  done: false,
  updated_at: '',
});

const legs = [leg('c', 'Salvador', 4, 2), leg('a', 'Rio de Janeiro', 3, 0), leg('b', 'Paraty', 2, 1)];
const stops = [stop('cristo', '2027-01-11'), stop('trindade', '2027-01-14'), stop('onibus', '2027-01-15'), stop('pelo', '2027-01-17'), stop('sem-data', null)];
const trip = { start_date: '2027-01-10', end_date: '2027-01-19' };

test('calcula entrada e saída de cada cidade na ordem da rota', () => {
  assert.deepEqual(
    legDates(trip.start_date, legs)?.map((l) => [l.city, l.checkIn, l.checkOut]),
    [
      ['Rio de Janeiro', '2027-01-10', '2027-01-13'],
      ['Paraty', '2027-01-13', '2027-01-15'],
      ['Salvador', '2027-01-15', '2027-01-19'],
    ],
  );
});

test('sem data de ida não há datas para mostrar', () => {
  assert.equal(legDates(null, legs), null);
});

test('empate de posição desempata pelo id, como no banco', () => {
  assert.deepEqual(sortLegs([leg('z', 'B', 1, 0), leg('m', 'A', 1, 0)]).map((l) => l.city), ['A', 'B']);
});

test('virada de mês e de ano', () => {
  assert.equal(legDates('2026-12-30', [leg('a', 'Floripa', 3, 0)])?.[0].checkOut, '2027-01-02');
});

test('mais 1 noite em Paraty empurra tudo que vem depois em 1 dia', () => {
  const plan = planNightsChange({ trip, legs, stops, legId: 'b', nights: 3 });
  assert.equal(plan.deltaDays, 1);
  assert.equal(plan.overlapping, 0);
  assert.deepEqual(
    plan.stops.map((s) => [s.id, s.date]),
    [
      ['onibus', '2027-01-16'],
      ['pelo', '2027-01-18'],
    ],
  );
  assert.equal(plan.endDate, '2027-01-20');
});

test('menos noites puxa as datas e conta os passeios que ficaram nos dias cortados', () => {
  const plan = planNightsChange({ trip, legs, stops, legId: 'b', nights: 1 });
  assert.equal(plan.deltaDays, -1);
  assert.equal(plan.overlapping, 1); // Trindade, dia 14, que era a última noite em Paraty
  assert.deepEqual(
    plan.stops.map((s) => [s.id, s.date]),
    [
      ['onibus', '2027-01-14'],
      ['pelo', '2027-01-16'],
    ],
  );
  assert.equal(plan.endDate, '2027-01-18');
});

test('mesmo número de noites não muda nada', () => {
  const plan = planNightsChange({ trip, legs, stops, legId: 'b', nights: 2 });
  assert.deepEqual([plan.deltaDays, plan.stops.length, plan.endDate], [0, 0, '2027-01-19']);
});

test('viagem com datas flexíveis só muda as noites', () => {
  const plan = planNightsChange({ trip: { start_date: null, end_date: null }, legs, stops, legId: 'b', nights: 5 });
  assert.deepEqual([plan.deltaDays, plan.stops.length, plan.endDate], [3, 0, null]);
});

test('sem data de volta, a volta continua vazia', () => {
  const plan = planNightsChange({ trip: { start_date: '2027-01-10', end_date: null }, legs, stops, legId: 'a', nights: 4 });
  assert.equal(plan.endDate, null);
  assert.equal(plan.stops.length, 3); // Trindade, ônibus e Pelourinho andam
});

test('recusa noites fora de 1 a 365 e trecho que não existe', () => {
  assert.throws(() => planNightsChange({ trip, legs, stops, legId: 'b', nights: 0 }), /entre 1 e 365/);
  assert.throws(() => planNightsChange({ trip, legs, stops, legId: 'b', nights: 2.5 }), /entre 1 e 365/);
  assert.throws(() => planNightsChange({ trip, legs, stops, legId: 'x', nights: 2 }), /Cidade não encontrada/);
});

test('resumo da rota para o painel da viagem', () => {
  assert.equal(routeSummary(legs), 'Rio de Janeiro 3 → Paraty 2 → Salvador 4');
  assert.equal(routeSummary([]), '');
});
