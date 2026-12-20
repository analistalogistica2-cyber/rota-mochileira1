// Teste rápido do acerto de contas: `npm test`
import assert from 'node:assert/strict';

import { computeBalances, computeSettlements, shareOf } from '../src/lib/balances.ts';

const m = (id: string, name: string) => ({ id, trip_id: 't', user_id: null, name, updated_at: '' });
const e = (amount: number, paid_by: string, split: string[]) => ({
  id: Math.random().toString(),
  trip_id: 't',
  description: 'x',
  amount,
  category: 'outros' as const,
  paid_by,
  split_between: split,
  date: '2026-12-18',
  updated_at: '',
});

const members = [m('a', 'Ana'), m('b', 'Beto'), m('c', 'Cris')];

// Ana paga 100 do hostel para os 3; Beto paga 30 de comida para Beto e Cris
const balances = computeBalances(members, [e(100, 'a', ['a', 'b', 'c']), e(30, 'b', ['b', 'c'])]);
const net = Object.fromEntries(balances.map((b) => [b.memberId, b.net]));
assert.equal(Math.round((net.a + net.b + net.c) * 100), 0, 'saldos somam zero');
assert.equal(net.a, 66.66); // pagou 100, consumiu 33,34 (centavo extra fica com o 1º)
assert.equal(net.b, -18.33); // pagou 30, consumiu 33,33 + 15
assert.equal(net.c, -48.33);

const s = computeSettlements(balances);
assert.deepEqual(s, [
  { from: 'c', to: 'a', amount: 48.33 },
  { from: 'b', to: 'a', amount: 18.33 },
]);

// ninguém deve nada
assert.deepEqual(computeSettlements(computeBalances(members, [e(90, 'a', ['a'])])), []);

// valor com centavos que não divide exato
const odd = computeBalances(members, [e(10, 'a', ['a', 'b', 'c'])]);
assert.equal(Math.round(odd.reduce((x, b) => x + b.owes, 0) * 100), 1000);

// parte de cada um bate com o "usou" do saldo
const exp = [e(100, 'a', ['a', 'b', 'c']), e(30, 'b', ['b', 'c'])];
const bal = computeBalances(members, exp);
for (const b of bal) assert.equal(shareOf(b.memberId, exp), b.owes);
assert.equal(shareOf('a', exp), 33.34);

console.log('✔ acerto de contas ok', s);
