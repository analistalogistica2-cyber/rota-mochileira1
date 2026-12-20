import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatMoney, shortDate, tripStatus } from '@/lib/format';
import type { Stop, Trip } from '@/lib/types';

import { cityCode, colors, radius } from './theme';
import { Stamp, tap, Txt } from './ui';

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

type Props = {
  trip: Trip;
  stops: Stop[];
  passengers: number;
  total: number;
  onPress?: () => void;
  big?: boolean;
};

/** A peça-assinatura do app: cada viagem é uma passagem de ônibus. */
export function TripTicket({ trip, stops, passengers, total, onPress, big }: Props) {
  const { from, to } = routeOf(trip, stops);
  const st = tripStatus(trip.start_date, trip.end_date);
  const codeSize = big ? 46 : 36;

  const body = (
    <View style={styles.ticket}>
      <View style={styles.stripe} />

      <View style={styles.main}>
        <View style={styles.topLine}>
          <Txt weight="semibold" size={12.5} color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
            {trip.name}
          </Txt>
          {st.kind === 'now' && <Stamp text="Em viagem" color={colors.forest} rotate={-3} />}
          {st.kind === 'past' && <Stamp text="Concluída" rotate={-5} />}
        </View>

        <View style={styles.route}>
          <View style={{ flexShrink: 1 }}>
            <Txt weight="signBlack" size={codeSize}>
              {cityCode(from)}
            </Txt>
            <Txt size={12.5} color={colors.inkSoft} numberOfLines={1}>
              {from ?? 'Origem'}
            </Txt>
          </View>
          <View style={styles.road}>
            <View style={styles.roadLine} />
            <Ionicons name="bus" size={16} color={colors.ink} style={{ marginHorizontal: 4 }} />
            <View style={styles.roadLine} />
          </View>
          <View style={{ flexShrink: 1, alignItems: 'flex-end' }}>
            <Txt weight="signBlack" size={codeSize}>
              {cityCode(to)}
            </Txt>
            <Txt size={12.5} color={colors.inkSoft} numberOfLines={1}>
              {to ?? 'Destino'}
            </Txt>
          </View>
        </View>

        <View style={styles.fields}>
          <TicketField label="Ida" value={shortDate(trip.start_date) || 'a definir'} />
          <TicketField label="Volta" value={shortDate(trip.end_date) || 'a definir'} />
          <TicketField label="Gasto" value={formatMoney(total, trip.currency).replace(',00', '')} />
        </View>
      </View>

      {/* picote */}
      <View style={styles.perforation}>
        <View style={[styles.notch, { top: -9 }]} />
        <View style={styles.dashes} />
        <View style={[styles.notch, { bottom: -9 }]} />
      </View>

      <View style={styles.stub}>
        <Txt size={11.5} color={colors.muted}>
          Passageiros
        </Txt>
        <Txt weight="signBlack" size={30}>
          {String(passengers).padStart(2, '0')}
        </Txt>
        <Txt size={11.5} color={colors.muted} style={{ marginTop: 6 }}>
          {st.kind === 'soon' ? 'Embarque' : st.kind === 'now' ? 'Hoje' : 'Status'}
        </Txt>
        <Txt weight="bold" size={13} textBreakStrategy="simple" style={{ textAlign: 'center' }}>
          {st.kind === 'soon' ? st.label.replace('Faltam ', 'em ') : st.kind === 'now' ? st.label : st.kind === 'past' ? 'Fim' : '—'}
        </Txt>
      </View>
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [pressed && { transform: [{ translateY: 1 }], opacity: 0.92 }]}>
      {body}
    </Pressable>
  );
}

function TicketField({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 1 }}>
      <Txt size={11.5} color={colors.muted}>
        {label}
      </Txt>
      <Txt weight="bold" size={14}>
        {value}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  ticket: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  stripe: { width: 10, backgroundColor: colors.yellow, borderTopLeftRadius: radius.lg - 2, borderBottomLeftRadius: radius.lg - 2, borderRightWidth: 1.5, borderRightColor: colors.ink },
  main: { flex: 1, paddingVertical: 14, paddingHorizontal: 14, gap: 10 },
  topLine: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 22 },
  route: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  road: { flex: 1, flexDirection: 'row', alignItems: 'center', marginTop: -14 },
  roadLine: { flex: 1, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ink },
  fields: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 10 },
  perforation: { width: 1, alignItems: 'center' },
  dashes: { flex: 1, width: 0, borderLeftWidth: 1.5, borderStyle: 'dashed', borderColor: colors.line, marginVertical: 12 },
  notch: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.paper,
    borderWidth: 1.5,
    borderColor: colors.ink,
    zIndex: 2,
  },
  stub: { width: 92, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 6 },
});
