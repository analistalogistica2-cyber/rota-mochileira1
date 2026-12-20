import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { categoryColors, categoryLabels, colors } from '@/components/theme';
import { Avatar, Button, Empty, Figure, Muted, Row, SectionHeader, Txt } from '@/components/ui';
import { computeBalances, computeSettlements } from '@/lib/balances';
import { formatMoney, shortDate } from '@/lib/format';
import type { Trip } from '@/lib/types';
import { useExpenses, useMembers } from '@/store/actions';

import { BudgetBlock } from './BudgetBlock';

export function GastosTab({ trip }: { trip: Trip }) {
  const members = useMembers(trip.id);
  const expenses = useExpenses(trip.id);
  const money = (v: number) => formatMoney(v, trip.currency);

  const balances = useMemo(() => computeBalances(members, expenses), [members, expenses]);
  const settlements = useMemo(() => computeSettlements(balances), [balances]);
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '?';
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) map.set(e.category, (map.get(e.category) ?? 0) + Number(e.amount));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const addButton = <Button title="Lançar gasto" icon="add" onPress={() => router.push({ pathname: '/expense-form', params: { tripId: trip.id } })} />;

  if (expenses.length === 0) {
    return (
      <View style={{ gap: 12 }}>
        <BudgetBlock trip={trip} members={members} expenses={expenses} />
        <Empty title="Nenhum gasto lançado" text="Lance o que cada um pagou. O app faz a conta de quem deve para quem, com o menor número de Pix possível.">
          {addButton}
        </Empty>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <BudgetBlock trip={trip} members={members} expenses={expenses} />
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 4 }}>
        <Figure value={money(total)} label="total da viagem" size={40} />
        {members.length > 0 && <Figure value={money(total / members.length)} label="por pessoa" size={22} color={colors.inkSoft} />}
      </Row>

      {/* para onde foi o dinheiro */}
      <View style={styles.bar}>
        {byCategory.map(([cat, v]) => (
          <View key={cat} style={{ flex: v, backgroundColor: categoryColors[cat] ?? colors.line }} />
        ))}
      </View>
      <View style={{ gap: 6 }}>
        {byCategory.map(([cat, v]) => (
          <Row key={cat} style={{ justifyContent: 'space-between' }}>
            <Row style={{ gap: 8 }}>
              <View style={[styles.swatch, { backgroundColor: categoryColors[cat] ?? colors.line }]} />
              <Txt size={14}>{categoryLabels[cat] ?? cat}</Txt>
            </Row>
            <Txt weight="semibold" size={14}>
              {money(v)}
              <Txt size={13} color={colors.muted}>
                {'  '}
                {Math.round((v / total) * 100)}%
              </Txt>
            </Txt>
          </Row>
        ))}
      </View>

      {addButton}

      <SectionHeader title="Acerto de contas" />
      {settlements.length === 0 ? (
        <Muted>Ninguém deve nada a ninguém.</Muted>
      ) : (
        settlements.map((s, i) => (
          <View key={i} style={styles.receipt}>
            <Txt size={15}>
              <Txt weight="bold" size={15}>
                {nameOf(s.from)}
              </Txt>{' '}
              paga{' '}
              <Txt weight="bold" size={15}>
                {nameOf(s.to)}
              </Txt>
            </Txt>
            <View style={styles.leader} />
            <Txt weight="signBlack" size={22} color={colors.stamp}>
              {money(s.amount)}
            </Txt>
          </View>
        ))
      )}

      <SectionHeader title="Saldo de cada um" />
      {balances.map((b) => (
        <Row key={b.memberId} style={styles.line}>
          <Avatar name={b.name} size={32} />
          <View style={{ flex: 1 }}>
            <Txt weight="semibold" size={15}>
              {b.name}
            </Txt>
            <Muted style={{ fontSize: 12.5 }}>
              pagou {money(b.paid)}, usou {money(b.owes)}
            </Muted>
          </View>
          <Txt weight="sign" size={20} color={b.net > 0.004 ? colors.forest : b.net < -0.004 ? colors.stamp : colors.muted}>
            {b.net > 0.004 ? '+' : ''}
            {money(b.net)}
          </Txt>
        </Row>
      ))}
      <Muted style={{ fontSize: 12.5 }}>Verde tem a receber. Vermelho deve.</Muted>

      <SectionHeader title="Lançamentos" />
      {expenses.map((e) => (
        <Pressable
          key={e.id}
          onPress={() => router.push({ pathname: '/expense-form', params: { tripId: trip.id, id: e.id } })}
          style={({ pressed }) => [styles.line, pressed && { backgroundColor: colors.paperDeep }]}>
          <View style={[styles.swatch, { height: 34, backgroundColor: categoryColors[e.category] ?? colors.line }]} />
          <View style={{ flex: 1, gap: 1 }}>
            <Txt weight="semibold" size={15} numberOfLines={1}>
              {e.description}
            </Txt>
            <Muted style={{ fontSize: 12.5 }}>
              {shortDate(e.date)}, {nameOf(e.paid_by)} pagou{e.split_between.length === members.length ? '' : `, dividido por ${e.split_between.length}`}
            </Muted>
          </View>
          <Txt weight="bold" size={15}>
            {money(Number(e.amount))}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', height: 14, borderWidth: 1, borderColor: colors.line, gap: 1.5, backgroundColor: colors.ink },
  swatch: { width: 10, height: 10, borderWidth: 1, borderColor: colors.line },
  receipt: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 6 },
  leader: { flex: 1, borderBottomWidth: 2, borderStyle: 'dotted', borderColor: colors.line, marginBottom: 6 },
  line: { gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, flexDirection: 'row', alignItems: 'center' },
});
