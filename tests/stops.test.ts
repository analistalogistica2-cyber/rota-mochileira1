// Roteiro por dia: `npm test`
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayLabel, groupByDay, kindFromAttraction, maskTime, parseTime, safeHttps } from '../src/lib/stops.ts';

const stop = (id: string, date: string | null, time: string | null = null, position = 0) => ({
  id,
  trip_id: 't',
  title: id,
  city: null,
  date,
  time,
  kind: 'passeio' as const,
  notes: null,
  lat: null,
  lng: null,
  photo_url: null,
  source_url: null,
  source_label: null,
  position,
  done: false,
  updated_at: '',
});

test('mostra todos os dias da viagem, mesmo vazios, e "Sem dia" no fim', () => {
  const g = groupByDay({ start_date: '2027-01-10', end_date: '2027-01-12' }, [stop('cristo', '2027-01-11'), stop('salvo', null)]);
  assert.deepEqual(
    g.map((d) => [d.date, d.number, d.stops.map((s) => s.id)]),
    [
      ['2027-01-10', 1, []],
      ['2027-01-11', 2, ['cristo']],
      ['2027-01-12', 3, []],
      [null, null, ['salvo']],
    ],
  );
});

test('dentro do dia, horário primeiro e o resto na ordem em que foi posto', () => {
  const g = groupByDay({ start_date: '2027-01-10', end_date: '2027-01-10' }, [
    stop('sem-hora-2', '2027-01-10', null, 5),
    stop('tarde', '2027-01-10', '15:00', 9),
    stop('manha', '2027-01-10', '08:30', 8),
    stop('sem-hora-1', '2027-01-10', null, 1),
  ]);
  assert.deepEqual(g[0].stops.map((s) => s.id), ['manha', 'tarde', 'sem-hora-1', 'sem-hora-2']);
});

test('parada com data fora da viagem aparece no seu dia, sem número', () => {
  const g = groupByDay({ start_date: '2027-01-10', end_date: '2027-01-10' }, [stop('antes', '2027-01-08')]);
  assert.deepEqual(g.map((d) => [d.date, d.number]), [
    ['2027-01-08', null],
    ['2027-01-10', 1],
  ]);
});

test('sem datas na viagem, agrupa só pelas datas das paradas', () => {
  const g = groupByDay({ start_date: null, end_date: null }, [stop('a', '2027-03-02'), stop('b', null)]);
  assert.deepEqual(g.map((d) => [d.date, d.number]), [
    ['2027-03-02', null],
    [null, null],
  ]);
});

test('sem "Sem dia" quando não há lugar salvo', () => {
  assert.equal(groupByDay({ start_date: '2027-01-10', end_date: '2027-01-10' }, []).length, 1);
});

test('rótulo do dia em português', () => {
  assert.equal(dayLabel('2027-01-09'), 'sáb, 9 jan');
});

test('horário aceita jeitos comuns de digitar e recusa o impossível', () => {
  assert.equal(parseTime('9'), '09:00');
  assert.equal(parseTime('9h'), '09:00');
  assert.equal(parseTime('930'), '09:30');
  assert.equal(parseTime('09h30'), '09:30');
  assert.equal(parseTime('14:15'), '14:15');
  assert.equal(parseTime(''), null);
  assert.equal(parseTime('25:00'), undefined);
  assert.equal(parseTime('12:75'), undefined);
  assert.equal(parseTime('meio-dia'), undefined);
  assert.equal(maskTime('930'), '9:30');
  assert.equal(maskTime('1415'), '14:15');
});

test('tipo da atração vira tipo da parada', () => {
  assert.equal(kindFromAttraction('praia'), 'praia');
  assert.equal(kindFromAttraction('mirante'), 'natureza');
  assert.equal(kindFromAttraction('historia'), 'passeio');
});

test('só guarda link https dentro do limite', () => {
  assert.equal(safeHttps('https://pt.wikipedia.org/wiki/Pelourinho'), 'https://pt.wikipedia.org/wiki/Pelourinho');
  assert.equal(safeHttps('http://exemplo.com'), null);
  assert.equal(safeHttps('javascript:alert(1)'), null);
  assert.equal(safeHttps(`https://x.com/${'a'.repeat(500)}`), null);
  assert.equal(safeHttps(null), null);
});
