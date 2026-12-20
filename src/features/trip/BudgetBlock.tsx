import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/components/theme';
import { Muted, Progress, Row, Stamp, tap, Txt } from '@/components/ui';
import { shareOf } from '@/lib/balances';
import { formatMoney, todayIso, tripDays } from '@/lib/format';
import type { Expense, Member, Trip } from '@/lib/types';
import { findMe } from '@/store/actions';

/** Situação do orçamento por pessoa: a parte de quem usa este celular nos gastos. */
export function budgetStatus(trip: Trip, members: Member[], expenses: Expense[]) {
  const me = findMe(members);
  const today = todayIso();
  const mine = me ? shareOf(me.id, expenses) : members.length ? expenses.reduce((s, e) => s + Number(e.amount), 0) / members.length : 0;
  const todayExpenses = expenses.filter((e) => e.date === today);
  const mineToday = me ? shareOf(me.id, todayExpenses) : members.length ? todayExpenses.reduce((s, e) => s + Number(e.amount), 0) / members.length : 0;
  return {
    meName: me?.name ?? null,
    mine,
    mineToday,
    total: trip.budget_total ?? null,
    daily: trip.budget_daily ?? null,
    overTotal: trip.budget_total ? mine > trip.budget_total : false,
    overDaily: trip.budget_daily ? mineToday > trip.budget_daily : false,
  };
}

export function BudgetBlock({ trip, members, expenses }: { trip: Trip; members: Member[]; expenses: Expense[] }) {
  const money = (v: number) => formatMoney(v, trip.currency);
  const edit = () => {
    tap();
    router.push({ pathname: '/budget-form', params: { tripId: trip.id } });
  };

  if (!trip.budget_total && !trip.budget_daily) {
    return (
      <Pressable onPress={edit} style={({ pressed }) => [styles.empty, pressed && { backgroundColor: colors.paperDeep }]}>
        <Txt weight="bold" size={15}>
          Definir orçamento
        </Txt>
        <Muted style={{ fontSize: 13 }}>Combine quanto cada um pode gastar e o app avisa quando passar.</Muted>
      </Pressable>
    );
  }

  const b = budgetStatus(trip, members, expenses);
  // dias que ainda faltam (contando hoje), para dividir o que sobrou
  const today = todayIso();
  const from = trip.start_date && trip.start_date > today ? trip.start_date : today;
  const left = trip.end_date && trip.end_date >= from ? tripDays(from, trip.end_date) : null;

  return (
    <View style={[styles.box, (b.overTotal || b.overDaily) && { borderColor: colors.stamp }]}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Muted style={{ fontSize: 13 }}>{b.meName ? `Sua parte, ${b.meName}` : 'Média por pessoa'}</Muted>
          <Txt weight="signBlack" size={34} color={b.overTotal ? colors.stamp : colors.ink}>
            {money(b.mine)}
            {b.total ? (
              <Txt weight="sign" size={20} color={colors.muted}>
                {' '}
                de {money(b.total)}
              </Txt>
            ) : null}
          </Txt>
        </View>
        <Pressable onPress={edit} hitSlop={10}>
          <Txt weight="semibold" size={14} style={{ textDecorationLine: 'underline' }}>
            Editar
          </Txt>
        </Pressable>
      </Row>

      {b.total ? (
        <>
          <Progress value={b.mine / b.total} height={10} />
          {b.overTotal ? (
            <Row style={{ gap: 10 }}>
              <Stamp text="Estourou" rotate={-4} />
              <Txt weight="semibold" size={14} color={colors.stamp}>
                {money(b.mine - b.total)} acima do combinado
              </Txt>
            </Row>
          ) : (
            <Muted style={{ fontSize: 13.5 }}>
              Sobram {money(b.total - b.mine)}
              {left ? `, cerca de ${money((b.total - b.mine) / left)} por dia até a volta` : ''}.
            </Muted>
          )}
        </>
      ) : null}

      {b.daily ? (
        <View style={styles.today}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt weight="semibold" size={14}>
              Hoje
            </Txt>
            <Txt weight="bold" size={14} color={b.overDaily ? colors.stamp : colors.ink}>
              {money(b.mineToday)} de {money(b.daily)}
            </Txt>
          </Row>
          <Progress value={b.mineToday / b.daily} height={6} />
          {b.overDaily && (
            <Txt size={13} color={colors.stamp}>
              Passou {money(b.mineToday - b.daily)} do limite de hoje.
            </Txt>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { padding: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ink, borderRadius: radius.md, gap: 2 },
  box: { padding: 14, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.md, backgroundColor: colors.white, gap: 10 },
  today: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 10 },
});
