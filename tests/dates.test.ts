// Datas da viagem: `npm test`
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addMonths, dayState, monthGrid, monthTitle, nextMonths, nightsBetween, shortcuts, tapDay } from '../src/lib/dates.ts';

test('calendário de janeiro de 2027 começa na sexta e tem 31 dias', () => {
  const g = monthGrid('2027-01-01');
  assert.deepEqual(g[0], [null, null, null, null, null, '2027-01-01', '2027-01-02']);
  assert.equal(g.flat().filter(Boolean).length, 31);
  assert.equal(g.every((w) => w.length === 7), true);
});

test('fevereiro de 2028 tem 29 dias (bissexto)', () => {
  assert.equal(monthGrid('2028-02-01').flat().filter(Boolean).length, 29);
});

test('somar meses vira o ano', () => {
  assert.equal(addMonths('2026-12-01', 1), '2027-01-01');
  assert.equal(addMonths('2027-01-01', -1), '2026-12-01');
  assert.equal(monthTitle('2027-03-01'), 'Março 2027');
});

test('toque no calendário: ida, volta e recomeço', () => {
  let r = tapDay({ start: null, end: null }, '2027-01-10');
  assert.deepEqual(r, { start: '2027-01-10', end: null });
  r = tapDay(r, '2027-01-19');
  assert.deepEqual(r, { start: '2027-01-10', end: '2027-01-19' });
  assert.equal(nightsBetween(r.start!, r.end!), 9);
  // com as duas marcadas, o próximo toque recomeça pela ida
  assert.deepEqual(tapDay(r, '2027-02-01'), { start: '2027-02-01', end: null });
  // tocar antes da ida troca a ida
  assert.deepEqual(tapDay({ start: '2027-01-10', end: null }, '2027-01-05'), { start: '2027-01-05', end: null });
  // mesmo dia = bate e volta
  assert.deepEqual(tapDay({ start: '2027-01-10', end: null }, '2027-01-10'), { start: '2027-01-10', end: '2027-01-10' });
});

test('estado de cada dia para pintar o intervalo', () => {
  const r = { start: '2027-01-10', end: '2027-01-12' };
  assert.deepEqual(['2027-01-09', '2027-01-10', '2027-01-11', '2027-01-12'].map((d) => dayState(r, d)), ['none', 'start', 'inside', 'end']);
  assert.equal(dayState({ start: '2027-01-10', end: null }, '2027-01-10'), 'single');
});

test('atalhos a partir de um domingo (20/12/2026)', () => {
  const s = shortcuts('2026-12-20');
  assert.deepEqual(s.map((x) => [x.label, x.start, x.end]), [
    ['Próximo fim de semana', '2026-12-26', '2026-12-27'],
    ['Feriadão (sex a seg)', '2026-12-25', '2026-12-28'],
    ['1 semana', '2026-12-26', '2027-01-02'],
    ['15 dias', '2026-12-26', '2027-01-09'],
  ]);
});

test('num sábado, o próximo fim de semana é o da semana que vem', () => {
  assert.equal(shortcuts('2026-12-26')[0].start, '2027-01-02');
});

test('data flexível oferece os próximos 12 meses', () => {
  const m = nextMonths('2026-12-20');
  assert.equal(m.length, 12);
  assert.equal(m[0], '2026-12-01');
  assert.equal(m[11], '2027-11-01');
});
