import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/components/theme';
import { Button, Empty, Field, IconButton, Muted, Row, tap, Txt } from '@/components/ui';
import { shortDate, tripDays } from '@/lib/format';
import { legDates, MAX_NIGHTS, totalNights } from '@/lib/legs';
import type { Trip, TripLeg } from '@/lib/types';
import { addLeg, changeLegNights, moveLeg, removeLeg, renameLeg, useLegs } from '@/store/actions';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const DEFAULT_NIGHTS = 2;

/** Rota multi-cidade: cidades em ordem, com noites. Mudar as noites empurra as datas do roteiro. */
export function RotaTab({ trip }: { trip: Trip }) {
  const legs = useLegs(trip.id);
  const [city, setCity] = useState('');

  const dated = legDates(trip.start_date, legs);
  const nights = totalNights(legs);
  const days = tripDays(trip.start_date, trip.end_date);
  const tripNights = days == null ? null : days - 1;

  const add = () => {
    try {
      addLeg(trip.id, { city, nights: DEFAULT_NIGHTS });
      setCity('');
    } catch (e) {
      Alert.alert('Falta a cidade', e instanceof Error ? e.message : String(e));
    }
  };

  const setNights = (leg: TripLeg, next: number) => {
    if (next < 1 || next > MAX_NIGHTS) return;
    tap();
    const plan = changeLegNights(trip.id, leg.id, next);
    if (plan.overlapping > 0) {
      Alert.alert(
        'Confira o roteiro',
        `${plural(plan.overlapping, 'passeio ficou', 'passeios ficaram')} num dia que agora é da próxima cidade. Abra o roteiro e mude a data se precisar.`,
      );
    }
  };

  const askRename = (leg: TripLeg) =>
    // Alert.prompt só existe no iPhone; no Android a opção não aparece
    Alert.prompt(
      'Nome da cidade',
      undefined,
      (text) => {
        try {
          renameLeg(leg, text);
        } catch (e) {
          Alert.alert('Não deu', e instanceof Error ? e.message : String(e));
        }
      },
      'plain-text',
      leg.city,
    );

  const actions = (leg: TripLeg, i: number) =>
    Alert.alert(leg.city, 'Mudar a ordem ou remover não mexe nas datas dos passeios.', [
      ...(Platform.OS === 'ios' ? [{ text: 'Renomear', onPress: () => askRename(leg) }] : []),
      ...(i > 0 ? [{ text: 'Mover para cima', onPress: () => moveLeg(legs, i, -1) }] : []),
      ...(i < legs.length - 1 ? [{ text: 'Mover para baixo', onPress: () => moveLeg(legs, i, 1) }] : []),
      { text: 'Remover', style: 'destructive' as const, onPress: () => removeLeg(leg) },
      { text: 'Cancelar', style: 'cancel' as const },
    ]);

  return (
    <View style={{ gap: 12 }}>
      {legs.length === 0 ? (
        <Empty
          title="Monte a rota por cidades"
          text="Coloque as cidades na ordem e quantas noites em cada uma. Se mudar as noites de uma cidade, as datas do roteiro que vêm depois andam junto."
        />
      ) : (
        <>
          <Row style={styles.summary}>
            <Txt weight="bold" size={22}>
              {plural(nights, 'noite', 'noites')}
            </Txt>
            <Muted style={{ fontSize: 13.5, flex: 1, textAlign: 'right' }}>
              {dated ? `${shortDate(dated[0].checkIn)} → ${shortDate(dated[dated.length - 1].checkOut)}` : 'Sem data de ida'}
            </Muted>
          </Row>

          {tripNights != null && tripNights !== nights && (
            <Txt weight="semibold" size={13.5} color={colors.stamp}>
              A viagem tem {plural(tripNights, 'noite', 'noites')} e a rota soma {nights}.
            </Txt>
          )}

          {legs.map((leg, i) => {
            const d = dated?.[i];
            return (
              <View key={leg.id} style={styles.row}>
                <View style={styles.order}>
                  <Txt weight="bold" size={14} color={colors.accentDeep}>
                    {i + 1}
                  </Txt>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt weight="bold" size={16}>
                    {leg.city}
                  </Txt>
                  {d ? (
                    <Muted style={{ fontSize: 13.5 }}>
                      {shortDate(d.checkIn)} → {shortDate(d.checkOut)}
                    </Muted>
                  ) : null}
                  <View style={{ alignSelf: 'flex-start', marginTop: 2 }}>
                    <IconButton icon="ellipsis-horizontal" label={`Mais opções de ${leg.city}`} onPress={() => actions(leg, i)} />
                  </View>
                </View>
                <Row style={styles.stepper}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Menos uma noite em ${leg.city}`}
                    disabled={leg.nights <= 1}
                    hitSlop={6}
                    onPress={() => setNights(leg, leg.nights - 1)}
                    style={({ pressed }) => [styles.step, leg.nights <= 1 && { opacity: 0.3 }, pressed && { backgroundColor: colors.paperDeep }]}>
                    <Ionicons name="remove" size={20} color={colors.ink} />
                  </Pressable>
                  <View style={{ alignItems: 'center', minWidth: 44 }} accessible accessibilityLabel={plural(leg.nights, 'noite', 'noites')}>
                    <Txt weight="signBlack" size={24}>
                      {leg.nights}
                    </Txt>
                    <Muted style={{ fontSize: 11.5, marginTop: -2 }}>{leg.nights === 1 ? 'noite' : 'noites'}</Muted>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Mais uma noite em ${leg.city}`}
                    disabled={leg.nights >= MAX_NIGHTS}
                    hitSlop={6}
                    onPress={() => setNights(leg, leg.nights + 1)}
                    style={({ pressed }) => [styles.step, pressed && { backgroundColor: colors.paperDeep }]}>
                    <Ionicons name="add" size={20} color={colors.ink} />
                  </Pressable>
                </Row>
              </View>
            );
          })}
        </>
      )}

      <Row style={{ gap: 8, alignItems: 'flex-end' }}>
        <Field
          label="Próxima cidade"
          placeholder="Ex.: Paraty"
          value={city}
          onChangeText={setCity}
          maxLength={80}
          returnKeyType="done"
          onSubmitEditing={add}
          containerStyle={{ flex: 1 }}
        />
        <Button title="Adicionar" icon="add" small onPress={add} disabled={!city.trim()} style={{ height: 50, paddingHorizontal: 14 }} />
      </Row>

      {!trip.start_date && legs.length > 0 && (
        <Pressable onPress={() => router.push({ pathname: '/new-trip', params: { id: trip.id } })} style={styles.link}>
          <Ionicons name="calendar-outline" size={15} color={colors.ink} />
          <Txt weight="semibold" size={14} color={colors.accent}>
            Colocar a data de ida para ver o dia de cada cidade
          </Txt>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { alignItems: 'baseline', gap: 12, paddingBottom: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  order: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  stepper: { gap: 4, alignItems: 'center' },
  step: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'center', paddingVertical: 6 },
});
