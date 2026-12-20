import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { groupByDay } from '@/lib/stops';
import type { Trip } from '@/lib/types';

import { colors, radius } from './theme';
import { Muted, tap, Txt } from './ui';

/** Folha que sobe de baixo para escolher em que dia da viagem pôr um lugar (ou "Sem dia"). */
export function DayPickerSheet({
  trip,
  title,
  visible,
  onPick,
  onClose,
}: {
  trip: Pick<Trip, 'start_date' | 'end_date'>;
  title: string;
  visible: boolean;
  onPick: (date: string | null) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const days = trip.start_date ? groupByDay(trip, []).filter((d) => d.date && d.number) : [];
  const pick = (d: string | null) => {
    tap();
    onPick(d);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.handle} />
        <Txt weight="bold" size={17} numberOfLines={2}>
          {title}
        </Txt>
        <Muted style={{ fontSize: 13.5 }}>Em que dia vocês vão?</Muted>
        <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8, paddingTop: 6 }}>
          <Option label="Sem dia" sub="Salvo para encaixar depois" onPress={() => pick(null)} />
          {days.map((d) => (
            <Option key={d.date} label={`Dia ${d.number}`} sub={d.label} onPress={() => pick(d.date)} />
          ))}
          {days.length === 0 && <Muted style={{ fontSize: 13 }}>Coloque as datas da viagem para escolher o dia.</Muted>}
        </ScrollView>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.cancel}>
          <Txt weight="semibold" size={15} color={colors.accent}>
            Cancelar
          </Txt>
        </Pressable>
      </View>
    </Modal>
  );
}

function Option({ label, sub, onPress }: { label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.accentSoft }]}>
      <Txt weight="semibold" size={15}>
        {label}
      </Txt>
      <Txt size={13.5} color={colors.muted}>
        {sub}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(17,24,39,0.35)' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, gap: 6 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: 8 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, minHeight: 50 },
  cancel: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 20 },
});
