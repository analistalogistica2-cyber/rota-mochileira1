import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { addMonths, dayState, monthGrid, monthOf, monthTitle, type Range, tapDay, WEEKDAY_INITIALS } from '@/lib/dates';

import { colors, radius } from './theme';
import { tap, Txt } from './ui';

/**
 * Calendário de ida e volta: 1º toque marca a ida, 2º a volta; o intervalo fica em azul claro.
 * Dias antes de `minDate` (hoje) ficam apagados, mas dá para escolher se a viagem já começou.
 */
export function DateRangePicker({ value, onChange, minDate }: { value: Range; onChange: (r: Range) => void; minDate: string }) {
  const [month, setMonth] = useState(monthOf(value.start ?? minDate));
  const weeks = monthGrid(month);

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" hitSlop={10} onPress={() => setMonth(addMonths(month, -1))} style={styles.nav}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </Pressable>
        <Txt weight="bold" size={16}>
          {monthTitle(month)}
        </Txt>
        <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" hitSlop={10} onPress={() => setMonth(addMonths(month, 1))} style={styles.nav}>
          <Ionicons name="chevron-forward" size={20} color={colors.ink} />
        </Pressable>
      </View>

      <View style={styles.week}>
        {WEEKDAY_INITIALS.map((d, i) => (
          <Txt key={i} weight="semibold" size={12} color={colors.muted} style={styles.weekday}>
            {d}
          </Txt>
        ))}
      </View>

      {weeks.map((w, wi) => (
        <View key={wi} style={styles.week}>
          {w.map((day, di) => {
            if (!day) return <View key={di} style={styles.cell} />;
            const st = dayState(value, day);
            const edge = st === 'start' || st === 'end' || st === 'single';
            const past = day < minDate;
            return (
              <View
                key={day}
                style={[
                  styles.cell,
                  (st === 'inside' || st === 'start' || st === 'end') && styles.band,
                  st === 'start' && styles.bandStart,
                  st === 'end' && styles.bandEnd,
                ]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${Number(day.slice(8))} de ${monthTitle(month)}`}
                  accessibilityState={{ selected: st !== 'none' }}
                  onPress={() => {
                    tap();
                    onChange(tapDay(value, day));
                  }}
                  style={[styles.day, edge && { backgroundColor: colors.accent }]}>
                  <Txt
                    weight={edge ? 'bold' : 'medium'}
                    size={15}
                    color={edge ? colors.onAccent : st === 'inside' ? colors.accentDeep : past ? '#9CA3AF' : colors.ink}>
                    {Number(day.slice(8))}
                  </Txt>
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: 12, gap: 2, backgroundColor: colors.white },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  nav: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: 4 },
  cell: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  band: { backgroundColor: colors.accentSoft },
  bandStart: { borderTopLeftRadius: 22, borderBottomLeftRadius: 22 },
  bandEnd: { borderTopRightRadius: 22, borderBottomRightRadius: 22 },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
