import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { colors, fonts } from '@/components/theme';
import { Button, Field, Muted, Row, Screen } from '@/components/ui';
import { formatMoney, parseMoney, tripDays } from '@/lib/format';
import { saveBudget, useTrip } from '@/store/actions';

const fmt = (v: number | null | undefined) => (v ? String(v).replace('.', ',') : '');

export default function BudgetFormScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const trip = useTrip(tripId);
  const [total, setTotal] = useState(fmt(trip?.budget_total));
  const [daily, setDaily] = useState(fmt(trip?.budget_daily));
  if (!trip) return null;

  const days = tripDays(trip.start_date, trip.end_date);
  const t = total.trim() ? parseMoney(total) : null;
  const d = daily.trim() ? parseMoney(daily) : null;

  const save = () => {
    if ((t !== null && !(t > 0)) || (d !== null && !(d > 0))) return Alert.alert('Valor', 'Digite só números, ex.: 2500 ou 150,00');
    saveBudget(trip, t, d);
    router.back();
  };

  return (
    <Screen>
      <Field
        label="Quanto cada um pode gastar na viagem toda"
        value={total}
        onChangeText={setTotal}
        keyboardType="decimal-pad"
        placeholder="2500"
        autoFocus
        style={{ fontFamily: fonts.signBlack, fontSize: 30, paddingVertical: 8 }}
      />
      <Field
        label="Quanto cada um pode gastar por dia"
        value={daily}
        onChangeText={setDaily}
        keyboardType="decimal-pad"
        placeholder="150"
        style={{ fontFamily: fonts.signBlack, fontSize: 30, paddingVertical: 8 }}
      />
      {days && t && t > 0 ? (
        <Row style={{ justifyContent: 'space-between' }}>
          <Muted style={{ flex: 1 }}>
            {days} dias de viagem: dá {formatMoney(t / days)} por dia.
          </Muted>
          {!daily.trim() && <Button title="Usar esse valor" small variant="ghost" onPress={() => setDaily(String(Math.floor(t / days)))} />}
        </Row>
      ) : null}
      <Muted style={{ fontSize: 13, color: colors.inkSoft }}>
        O orçamento vale para todo o grupo e é por pessoa: o app soma a sua parte em cada gasto (o que você consumiu, não o que pagou) e avisa quando passar do limite. Deixe em branco o que não quiser usar.
      </Muted>
      <Button title="Salvar orçamento" onPress={save} />
      {(trip.budget_total || trip.budget_daily) && (
        <Button
          title="Tirar orçamento"
          variant="danger"
          onPress={() => {
            saveBudget(trip, null, null);
            router.back();
          }}
        />
      )}
    </Screen>
  );
}
