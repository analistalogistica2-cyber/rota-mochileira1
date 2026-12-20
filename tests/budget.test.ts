// Orçamento: `npm test`
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { freeToday, lodgingEstimate } from '../src/lib/budget.ts';

test('com limite por dia: livre hoje é o limite menos o que já foi hoje', () => {
  assert.deepEqual(freeToday({ daily: 150, total: 2500, mine: 900, mineToday: 40, daysLeft: 5 }), { limit: 150, free: 110, from: 'daily' });
});

test('passou do limite do dia: livre hoje fica negativo', () => {
  assert.equal(freeToday({ daily: 100, total: null, mine: 130, mineToday: 130, daysLeft: null })?.free, -30);
});

test('só com total: divide o que sobra pelos dias que faltam, contando hoje', () => {
  // gastou 1000 antes de hoje, 50 hoje; sobra 1500 para 5 dias = 300 por dia; livre hoje 250
  assert.deepEqual(freeToday({ daily: null, total: 2500, mine: 1050, mineToday: 50, daysLeft: 5 }), { limit: 300, free: 250, from: 'total' });
});

test('sem orçamento, ou só total sem data de volta, não mostra', () => {
  assert.equal(freeToday({ daily: null, total: null, mine: 0, mineToday: 0, daysLeft: 3 }), null);
  assert.equal(freeToday({ daily: null, total: 2000, mine: 0, mineToday: 0, daysLeft: null }), null);
});

test('hospedagem estimada', () => {
  assert.equal(lodgingEstimate(80, 9), 720);
  assert.equal(lodgingEstimate(null, 9), null);
  assert.equal(lodgingEstimate(80, 0), null);
});
