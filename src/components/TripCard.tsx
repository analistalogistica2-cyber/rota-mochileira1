import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatMoney, shortDate, tripDays, tripStatus } from '@/lib/format';
import type { Stop, Trip } from '@/lib/types';

import { colors, radius } from './theme';
import { tap, Txt } from './ui';

const FILLER = /^(mochil[aã]o|viagem|trip|rol[eê]|f[eé]rias|meu|nosso|de|do|da|pro|pra|para|ao?)\s+/i;

function cleanPlace(text: string) {
  let t = text.trim();
  while (FILLER.test(t)) t = t.replace(FILLER, '');
  return t;
}

/** Origem e destino: primeira e última cidade do roteiro; senão, tenta ler do nome ("Mochilão Rio → Salvador"). */
export function routeOf(trip: Trip, stops: Stop[]): { from: string | null; to: string | null } {
  const cities = stops.map((s) => s.city?.split(/[-,]/)[0].trim()).filter((c): c is string => !!c);
  const distinct = cities.filter((c, i) => i === 0 || c !== cities[i - 1]);
  if (distinct.length >= 2) return { from: distinct[0], to: distinct[distinct.length - 1] };
  const parts = trip.name
    .split(/\s*(?:→|->|–|—|\sx\s|\sa\s|\spara\s|\spra\s|\sat[eé]\s)\s*/i)
    .map(cleanPlace)
    .filter((p) => p && !/^(mochil[aã]o|viagem|trip|rol[eê]|f[eé]rias)$/i.test(p));
  if (parts.length >= 2) return { from: distinct[0] ?? parts[0], to: parts[parts.length - 1] };
  if (distinct.length === 1) return { from: distinct[0], to: parts[0] && parts[0] !== distinct[0] ? parts[0] : null };
  return { from: null, to: parts[0] ?? null };
}

const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "10 jan – 19 jan · 10 dias", "Março, 7 noites" (data flexível) ou "Sem data". */
export function tripWhen(trip: Trip): string {
  if (trip.date_mode === 'flexible' && trip.flex_month) {
    const m = MONTHS_LONG[Number(trip.flex_month.slice(5, 7)) - 1] ?? '';
    const label = `${m.charAt(0).toUpperCase()}${m.slice(1)} de ${trip.flex_month.slice(0, 4)}`;
    return trip.flex_nights ? `${label}, ${trip.flex_nights} ${trip.flex_nights === 1 ? 'noite' : 'noites'}` : label;
  }
  if (!trip.start_date) return 'Sem data';
  const days = tripDays(trip.start_date, trip.end_date);
  const range = trip.end_date && trip.end_date !== trip.start_date ? `${shortDate(trip.start_date)} – ${shortDate(trip.end_date)}` : shortDate(trip.start_date);
  return days && days > 1 ? `${range} · ${days} dias` : range;
}

type Props = {
  trip: Trip;
  stops: Stop[];
  passengers: number;
  total: number;
  onPress?: () => void;
  big?: boolean;
};

/** Cartão da viagem: destino em destaque, quando, situação, quantas pessoas e quanto já foi gasto. */
export function TripCard({ trip, stops, passengers, total, onPress, big }: Props) {
  const { from, to } = routeOf(trip, stops);
  const destination = trip.destination_name ?? to ?? trip.name;
  const subtitle = trip.destination_name ? trip.name : from && to ? `${from} → ${to}` : trip.name;
  const st = tripStatus(trip.start_date, trip.end_date);
  const pill =
    st.kind === 'now'
      ? { text: st.label, fg: colors.onAccent, bg: colors.accent }
      : st.kind === 'soon'
        ? { text: st.label, fg: colors.accentDeep, bg: colors.accentSoft }
        : st.kind === 'past'
          ? { text: 'Concluída', fg: colors.inkSoft, bg: colors.paperDeep }
          : null;

  const body = (
    <View style={[styles.card, big && { padding: 20 }]}>
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt weight="bold" size={big ? 26 : 20} numberOfLines={2} style={{ letterSpacing: -0.4 }}>
            {destination}
          </Txt>
          {subtitle !== destination && (
            <Txt size={14} color={colors.muted} numberOfLines={1}>
              {subtitle}
            </Txt>
          )}
        </View>
        {pill && (
          <View style={[styles.pill, { backgroundColor: pill.bg }]}>
            <Txt weight="semibold" size={12.5} color={pill.fg}>
              {pill.text}
            </Txt>
          </View>
        )}
      </View>

      <View style={styles.when}>
        <Ionicons name="calendar-outline" size={16} color={colors.accent} />
        <Txt weight="medium" size={14.5} color={colors.inkSoft}>
          {tripWhen(trip)}
        </Txt>
      </View>

      <View style={styles.footer}>
        <Stat icon="people-outline" text={`${passengers} ${passengers === 1 ? 'pessoa' : 'pessoas'}`} />
        <Stat icon="wallet-outline" text={formatMoney(total, trip.currency).replace(',00', '')} />
        {onPress && <Ionicons name="chevron-forward" size={18} color={colors.muted} style={{ marginLeft: 'auto' }} />}
      </View>
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Abrir viagem ${trip.name}`}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [pressed && { opacity: 0.85 }]}>
      {body}
    </Pressable>
  );
}

function Stat({ icon, text }: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name={icon} size={16} color={colors.muted} />
      <Txt size={13.5} color={colors.inkSoft}>
        {text}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 12,
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, marginTop: 2 },
  when: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
});
