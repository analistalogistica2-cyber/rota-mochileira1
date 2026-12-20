import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable } from 'react-native';

import { categoryLabels, colors, fonts } from '@/components/theme';
import { Button, Card, Chip, ChipRow, Field, Label, Muted, Row, Screen, Txt } from '@/components/ui';
import { formatDate, formatMoney, maskDate, parseDate, parseMoney, todayIso } from '@/lib/format';
import { newId } from '@/lib/ids';
import type { ExpenseCategory } from '@/lib/types';
import { budgetStatus } from '@/features/trip/BudgetBlock';
import { findMe, saveExpense, useMembers, useTrip } from '@/store/actions';
import { getData, useData } from '@/store/data';

const CATEGORIES = Object.keys(categoryLabels) as ExpenseCategory[];

export default function ExpenseFormScreen() {
  const params = useLocalSearchParams<{ tripId: string; id?: string }>();
  const trip = useTrip(params.tripId);
  const members = useMembers(params.tripId);
  const expense = useData((s) => (params.id ? s.rows.expenses[params.id] : undefined));

  const [description, setDescription] = useState(expense?.description ?? '');
  const [amount, setAmount] = useState(expense ? String(expense.amount).replace('.', ',') : '');
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'comida');
  const [date, setDate] = useState(formatDate(expense?.date ?? todayIso()));
  const [paidBy, setPaidBy] = useState<string | null>(expense?.paid_by ?? findMe(members)?.id ?? members[0]?.id ?? null);
  const [split, setSplit] = useState<string[]>(expense?.split_between ?? members.map((m) => m.id));

  const value = parseMoney(amount);
  const perPerson = split.length && value > 0 ? value / split.length : 0;

  const toggleSplit = (id: string) => setSplit((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const save = () => {
    if (!description.trim()) return Alert.alert('Descrição', 'Ex.: Hostel 2 noites, busão pra Lençóis');
    if (!(value > 0)) return Alert.alert('Valor', 'Digite um valor maior que zero.');
    if (!paidBy) return Alert.alert('Quem pagou?', 'Adicione participantes na aba Grupo.');
    if (split.length === 0) return Alert.alert('Divisão', 'Escolha pelo menos uma pessoa.');
    const iso = parseDate(date);
    if (!iso) return Alert.alert('Data inválida', 'Use dd/mm/aaaa.');
    const savedId = expense?.id ?? newId();
    const previous = Object.values(getData().rows.expenses).filter((e) => e.trip_id === params.tripId && e.id !== savedId);
    saveExpense({
      id: savedId,
      trip_id: params.tripId,
      description: description.trim(),
      amount: value,
      category,
      paid_by: paidBy,
      split_between: split,
      date: iso,
    });
    router.back();
    // avisa se esse gasto fez passar do orçamento combinado
    if (trip && (trip.budget_total || trip.budget_daily)) {
      const all = Object.values(getData().rows.expenses).filter((e) => e.trip_id === trip.id);
      const before = budgetStatus(trip, members, previous);
      const after = budgetStatus(trip, members, all);
      if (after.overDaily && !before.overDaily && trip.budget_daily) {
        Alert.alert('Passou do limite de hoje', `Sua parte hoje está em ${formatMoney(after.mineToday, trip.currency)}, e o combinado era ${formatMoney(trip.budget_daily, trip.currency)} por dia.`);
      } else if (after.overTotal && !before.overTotal && trip.budget_total) {
        Alert.alert('Orçamento da viagem estourou', `Sua parte está em ${formatMoney(after.mine, trip.currency)}, acima dos ${formatMoney(trip.budget_total, trip.currency)} combinados.`);
      }
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: expense ? 'Editar gasto' : 'Novo gasto' }} />
      <Field label="Descrição" value={description} onChangeText={setDescription} placeholder="Ex.: Acarajé na orla" autoFocus={!expense} />
      <Row>
        <Field
          label="Valor (R$)"
          value={amount}
          onChangeText={setAmount}
          placeholder="0,00"
          keyboardType="decimal-pad"
          containerStyle={{ flex: 1.3 }}
          style={{ fontFamily: fonts.signBlack, color: colors.ink, fontSize: 30, paddingVertical: 10 }}
        />
        <Field label="Data" value={date} onChangeText={(t) => setDate(maskDate(t))} keyboardType="number-pad" containerStyle={{ flex: 1 }} />
      </Row>

      <Label>Categoria</Label>
      <ChipRow>
        {CATEGORIES.map((c) => (
          <Chip key={c} label={categoryLabels[c]} selected={category === c} onPress={() => setCategory(c)} />
        ))}
      </ChipRow>

      <Label>Quem pagou</Label>
      <ChipRow>
        {members.map((m) => (
          <Chip key={m.id} label={m.name} selected={paidBy === m.id} onPress={() => setPaidBy(m.id)} />
        ))}
      </ChipRow>

      <Row style={{ justifyContent: 'space-between' }}>
        <Label>Dividir entre</Label>
        <Pressable hitSlop={8} onPress={() => setSplit(split.length === members.length ? [] : members.map((m) => m.id))}>
          <Txt weight="bold" size={13} color={colors.ink}>
            {split.length === members.length ? 'Ninguém' : 'Todos'}
          </Txt>
        </Pressable>
      </Row>
      <ChipRow>
        {members.map((m) => (
          <Chip key={m.id} label={m.name} selected={split.includes(m.id)} onPress={() => toggleSplit(m.id)} />
        ))}
      </ChipRow>

      {perPerson > 0 && (
        <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Muted>
            Para cada um ({split.length} pessoa{split.length > 1 ? 's' : ''})
          </Muted>
          <Txt weight="signBlack" size={18} color={colors.ink}>
            {formatMoney(perPerson, trip?.currency)}
          </Txt>
        </Card>
      )}

      <Button title="Salvar gasto" icon="checkmark" onPress={save} />
      {expense && (
        <Button
          title="Apagar gasto"
          icon="trash-outline"
          variant="danger"
          onPress={() =>
            Alert.alert('Apagar gasto?', expense.description, [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Apagar',
                style: 'destructive',
                onPress: () => {
                  getData().remove('expenses', expense.id);
                  router.back();
                },
              },
            ])
          }
        />
      )}
    </Screen>
  );
}
