import type { Expense, Member } from './types';

export type Balance = { memberId: string; name: string; paid: number; owes: number; net: number };
export type Settlement = { from: string; to: string; amount: number };

const cents = (v: number) => Math.round(v * 100);

/**
 * Quanto cada participante pagou, quanto consumiu e o saldo (positivo = tem a receber).
 * A divisão é feita em centavos; os centavos que sobram vão para os primeiros da lista,
 * então a soma sempre fecha com o valor do gasto.
 */
export function computeBalances(members: Member[], expenses: Expense[]): Balance[] {
  const paid = new Map<string, number>();
  const owes = new Map<string, number>();
  for (const m of members) {
    paid.set(m.id, 0);
    owes.set(m.id, 0);
  }

  for (const e of expenses) {
    const total = cents(Number(e.amount));
    const split = e.split_between.filter((id) => paid.has(id));
    if (!paid.has(e.paid_by) || split.length === 0 || total <= 0) continue;

    paid.set(e.paid_by, (paid.get(e.paid_by) ?? 0) + total);
    const base = Math.floor(total / split.length);
    let rest = total - base * split.length;
    for (const id of split) {
      const share = base + (rest > 0 ? 1 : 0);
      if (rest > 0) rest--;
      owes.set(id, (owes.get(id) ?? 0) + share);
    }
  }

  return members.map((m) => {
    const p = paid.get(m.id) ?? 0;
    const o = owes.get(m.id) ?? 0;
    return { memberId: m.id, name: m.name, paid: p / 100, owes: o / 100, net: (p - o) / 100 };
  });
}

/** Menor lista prática de transferências para zerar os saldos (guloso: maior devedor paga o maior credor). */
export function computeSettlements(balances: Balance[]): Settlement[] {
  const debtors = balances
    .filter((b) => cents(b.net) < 0)
    .map((b) => ({ id: b.memberId, value: -cents(b.net) }))
    .sort((a, b) => b.value - a.value);
  const creditors = balances
    .filter((b) => cents(b.net) > 0)
    .map((b) => ({ id: b.memberId, value: cents(b.net) }))
    .sort((a, b) => b.value - a.value);

  const result: Settlement[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].value, creditors[j].value);
    if (amount > 0) result.push({ from: debtors[i].id, to: creditors[j].id, amount: amount / 100 });
    debtors[i].value -= amount;
    creditors[j].value -= amount;
    if (debtors[i].value === 0) i++;
    if (creditors[j].value === 0) j++;
  }
  return result;
}

/** Quanto um participante consumiu (a parte dele) nos gastos dados, em reais. */
export function shareOf(memberId: string, expenses: Expense[]): number {
  let total = 0;
  for (const e of expenses) {
    const split = e.split_between;
    const idx = split.indexOf(memberId);
    if (idx < 0) continue;
    const c = cents(Number(e.amount));
    const base = Math.floor(c / split.length);
    const rest = c - base * split.length;
    total += base + (idx < rest ? 1 : 0);
  }
  return total / 100;
}
