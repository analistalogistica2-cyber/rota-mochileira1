import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { DayPickerSheet } from '@/components/DayPickerSheet';
import { IdeasList } from '@/components/IdeasList';
import { colors, radius } from '@/components/theme';
import { Button, Chip, Empty, type IconName, Muted, Row, Screen, tap, Txt } from '@/components/ui';
import { useDestinationInfo } from '@/features/destination/useDestination';
import { useDiscover } from '@/features/destination/useDiscover';
import { openInMaps } from '@/features/trip/RoteiroTab';
import type { Attraction } from '@/lib/attractions';
import { CATEGORIES, categoryInfo, type DiscoverCategory, type DiscoverItem } from '@/lib/discover';
import { formatMoney } from '@/lib/format';
import { dayLabel } from '@/lib/stops';
import { addAttractionToTrip, addDiscoverToTrip, useStops, useTrip } from '@/store/actions';
import { getData } from '@/store/data';

type Tab = 'destaques' | DiscoverCategory;
type Pending = { kind: 'attraction'; a: Attraction } | { kind: 'discover'; d: DiscoverItem };

const isTab = (v: unknown): v is Tab => v === 'destaques' || CATEGORIES.some((c) => c.value === v);
const kmLabel = (km: number) => (km < 1 ? `${Math.round(km * 10) * 100} m do centro` : `${km.toFixed(1).replace('.', ',')} km do centro`);

/** Explorar o destino: destaques com foto e, por categoria, praias, onde comer, noite, natureza, cultura e passeios. */
export default function ExploreDestinationScreen() {
  const { tripId, cat } = useLocalSearchParams<{ tripId: string; cat?: string }>();
  const trip = useTrip(tripId);
  const stops = useStops(tripId);
  const [tab, setTab] = useState<Tab>(isTab(cat) ? cat : 'destaques');
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);
  const [lastAdded, setLastAdded] = useState<string | null>(null);

  const highlights = useDestinationInfo(trip, tab === 'destaques');
  const found = useDiscover(trip, tab === 'destaques' ? null : tab, attempt);

  const byTitle = useMemo(() => new Map(stops.map((s) => [s.title.toLowerCase(), s])), [stops]);
  const added = (name: string) => byTitle.get(name.slice(0, 160).toLowerCase());
  const removeIfAdded = (name: string) => {
    const s = added(name);
    if (s) getData().remove('stops', s.id);
    return !!s;
  };

  if (!trip || !trip.destination_name || trip.destination_lat == null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Explorar' }} />
        <Empty title="Escolha o destino" text="Edite a viagem e escolha o destino numa das sugestões para ver praias, restaurantes e passeios de lá." />
      </Screen>
    );
  }

  const confirm = (date: string | null) => {
    if (!pending) return;
    const name = pending.kind === 'attraction' ? pending.a.name : pending.d.name;
    if (pending.kind === 'attraction') addAttractionToTrip(pending.a, trip.id, null, trip.destination_name, date);
    else addDiscoverToTrip(pending.d, trip.id, date, trip.destination_name);
    setLastAdded(`${name} entrou no roteiro${date ? `, ${dayLabel(date)}` : ', sem dia'}.`);
    setPending(null);
  };

  const info = tab === 'destaques' ? null : categoryInfo(tab);

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ title: 'Explorar' }} />
      <Screen>
        <View style={{ gap: 2 }}>
          <Txt weight="bold" size={26} style={{ letterSpacing: -0.5 }}>
            {trip.destination_name}
          </Txt>
          <Muted style={{ fontSize: 14 }}>Toque no + para pôr no roteiro e escolher o dia.</Muted>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }} style={{ marginHorizontal: -2, flexGrow: 0 }}>
          <Chip label="Destaques" icon="sparkles-outline" selected={tab === 'destaques'} onPress={() => setTab('destaques')} />
          {CATEGORIES.map((c) => (
            <Chip key={c.value} label={c.label} icon={c.icon as IconName} selected={tab === c.value} onPress={() => setTab(c.value)} />
          ))}
        </ScrollView>

        {lastAdded ? (
          <Row style={styles.toast}>
            <Ionicons name="checkmark-circle" size={18} color={colors.forest} />
            <Txt size={13.5} color={colors.inkSoft} style={{ flex: 1 }}>
              {lastAdded}
            </Txt>
          </Row>
        ) : null}

        {tab === 'destaques' ? (
          <View style={{ gap: 10 }}>
            {highlights.price ? (
              <Row style={styles.tip}>
                <Ionicons name="bed-outline" size={16} color={colors.accentDeep} />
                <Txt size={13.5} color={colors.inkSoft} style={{ flex: 1 }}>
                  Diária média de hostel: {formatMoney(highlights.price.dorm_brl).replace(',00', '')} no quarto compartilhado.
                </Txt>
              </Row>
            ) : null}
            <IdeasList
              ideas={highlights.ideas}
              loading={highlights.loading}
              error={highlights.error}
              isAdded={(a) => !!added(a.name)}
              onToggle={(a) => {
                if (!removeIfAdded(a.name)) setPending({ kind: 'attraction', a });
              }}
            />
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Row style={styles.tip}>
              <Ionicons name="bulb-outline" size={16} color={colors.accentDeep} />
              <Txt size={13.5} color={colors.inkSoft} style={{ flex: 1 }}>
                {info?.tip}
              </Txt>
            </Row>

            {found.loading && !found.items?.length ? (
              <Row style={{ gap: 10, paddingVertical: 8 }}>
                <ActivityIndicator color={colors.accent} />
                <Muted style={{ fontSize: 13.5 }}>Procurando {info?.label.toLowerCase()} em {trip.destination_name}...</Muted>
              </Row>
            ) : null}

            {found.error && !found.items?.length ? (
              <View style={{ gap: 8 }}>
                <Muted style={{ fontSize: 13.5 }}>Não deu para buscar agora. Confira a internet e tente de novo.</Muted>
                <Muted style={{ fontSize: 12 }}>Detalhe: {found.error}</Muted>
                <Button title="Tentar de novo" icon="refresh" variant="ghost" small onPress={() => setAttempt((n) => n + 1)} />
              </View>
            ) : null}

            {found.items && found.items.length === 0 && !found.loading ? (
              <Muted style={{ fontSize: 13.5 }}>Nada encontrado nessa categoria por aqui ainda.</Muted>
            ) : null}

            {(found.items ?? []).map((d) => {
              const isIn = !!added(d.name);
              return (
                <View key={d.id} style={[styles.row, isIn && { borderColor: colors.accent }]}>
                  <View style={styles.icon}>
                    <Ionicons name={categoryInfo(d.category).icon as IconName} size={18} color={colors.accentDeep} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Row style={{ gap: 6 }}>
                      <Txt weight="semibold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>
                        {d.name}
                      </Txt>
                      {d.famous ? <Ionicons name="star" size={13} color={colors.accent} accessibilityLabel="Conhecido" /> : null}
                    </Row>
                    <Txt size={13} color={colors.muted} numberOfLines={1}>
                      {d.label} · {kmLabel(d.distanceKm)}
                    </Txt>
                    {d.openingHours ? (
                      <Txt size={12.5} color={colors.inkSoft} numberOfLines={1}>
                        Horário: {d.openingHours}
                      </Txt>
                    ) : null}
                    <Pressable accessibilityRole="link" hitSlop={8} onPress={() => openInMaps({ lat: d.lat, lng: d.lng, title: d.name, city: trip.destination_name })} style={styles.link}>
                      <Ionicons name="navigate-outline" size={14} color={colors.accent} />
                      <Txt weight="semibold" size={13} color={colors.accent}>
                        Ver no mapa
                      </Txt>
                    </Pressable>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isIn ? `Tirar ${d.name} do roteiro` : `Pôr ${d.name} no roteiro`}
                    hitSlop={8}
                    onPress={() => {
                      tap();
                      if (!removeIfAdded(d.name)) setPending({ kind: 'discover', d });
                    }}
                    style={[styles.add, isIn && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
                    <Ionicons name={isIn ? 'checkmark' : 'add'} size={20} color={isIn ? colors.onAccent : colors.accent} />
                  </Pressable>
                </View>
              );
            })}

            {found.savedAt && !found.loading ? (
              <Muted style={{ fontSize: 12 }}>Dados © OpenStreetMap e Wikipédia. Ficam salvos no celular para ver sem internet.</Muted>
            ) : null}
          </View>
        )}
      </Screen>

      <DayPickerSheet
        trip={trip}
        visible={pending != null}
        title={pending ? (pending.kind === 'attraction' ? pending.a.name : pending.d.name) : ''}
        onPick={confirm}
        onClose={() => setPending(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tip: { gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  toast: { gap: 8, padding: 10, borderRadius: radius.md, backgroundColor: '#ECFDF5' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  add: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, alignSelf: 'flex-start' },
});
