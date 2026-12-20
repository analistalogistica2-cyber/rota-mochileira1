import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/components/theme';
import { Button, Empty, IconButton, type IconName, Muted, Row, tap, Txt } from '@/components/ui';
import { CATEGORIES } from '@/lib/discover';
import { groupByDay, kindInfo } from '@/lib/stops';
import type { Stop, Trip } from '@/lib/types';
import { setStopDate, toggleStopDone, useStops } from '@/store/actions';
import { getData } from '@/store/data';

/** Abre no app de mapas do celular (Apple Mapas no iPhone, Google Maps no Android). Se não abrir, tenta o Google Maps no navegador. */
export function openInMaps(stop: Pick<Stop, 'lat' | 'lng' | 'title' | 'city'>) {
  const label = encodeURIComponent(stop.title);
  const web = `https://www.google.com/maps/search/?api=1&query=${
    stop.lat != null && stop.lng != null ? `${stop.lat},${stop.lng}` : encodeURIComponent(`${stop.title} ${stop.city ?? ''}`)
  }`;
  const fail = () => Alert.alert('Não abriu o mapa', 'Confira se o app Mapas está instalado e tente de novo.');
  if (Platform.OS === 'ios') {
    const q = encodeURIComponent([stop.title, stop.city].filter(Boolean).join(', '));
    const url =
      stop.lat != null && stop.lng != null ? `https://maps.apple.com/?ll=${stop.lat},${stop.lng}&q=${label}` : `https://maps.apple.com/?q=${q}`;
    Linking.openURL(url).catch(() => Linking.openURL(web).catch(fail));
    return;
  }
  const url =
    stop.lat != null && stop.lng != null
      ? `geo:${stop.lat},${stop.lng}?q=${stop.lat},${stop.lng}(${label})`
      : `geo:0,0?q=${encodeURIComponent([stop.title, stop.city].filter(Boolean).join(', '))}`;
  Linking.openURL(url).catch(() => Linking.openURL(web).catch(fail));
}

/** Troca a posição de duas paradas do mesmo dia (a ordem vale para as que não têm horário). */
function swapWithin(list: Stop[], i: number, dir: -1 | 1) {
  const j = i + dir;
  if (j < 0 || j >= list.length) return;
  const { upsert } = getData();
  const a = list[i];
  const b = list[j];
  const pa = a.position === b.position ? a.position + dir : b.position;
  upsert('stops', { ...a, position: pa });
  upsert('stops', { ...b, position: a.position });
}

/** Roteiro por dia: cada dia da viagem com suas paradas em ordem de horário, e os lugares salvos "sem dia". */
export function RoteiroTab({ trip }: { trip: Trip }) {
  const stops = useStops(trip.id);
  const days = useMemo(() => groupByDay(trip, stops), [trip, stops]);
  const open = (params: Record<string, string>) => router.push({ pathname: '/stop-form', params: { tripId: trip.id, ...params } });

  const actions = (stop: Stop, list: Stop[], i: number) =>
    Alert.alert(stop.title, undefined, [
      { text: 'Editar', onPress: () => open({ id: stop.id }) },
      ...(stop.date ? [{ text: 'Tirar do dia (sem dia)', onPress: () => setStopDate(stop, null) }] : []),
      ...(i > 0 && !stop.time ? [{ text: 'Mover para cima', onPress: () => swapWithin(list, i, -1) }] : []),
      ...(i < list.length - 1 && !stop.time ? [{ text: 'Mover para baixo', onPress: () => swapWithin(list, i, 1) }] : []),
      { text: 'Remover', style: 'destructive' as const, onPress: () => getData().remove('stops', stop.id) },
      { text: 'Cancelar', style: 'cancel' as const },
    ]);

  const explore = (cat: string) => {
    tap();
    router.push({ pathname: '/ideas', params: { tripId: trip.id, cat } });
  };
  const ideasLink =
    trip.destination_name && trip.destination_lat != null ? (
      <View style={styles.ideas}>
        <Row style={{ gap: 8 }}>
          <Ionicons name="compass-outline" size={18} color={colors.accentDeep} />
          <Txt weight="bold" size={15.5} style={{ flex: 1 }}>
            Descobrir em {trip.destination_name}
          </Txt>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => explore('destaques')}>
            <Txt weight="semibold" size={13.5} color={colors.accentDeep}>
              Ver tudo
            </Txt>
          </Pressable>
        </Row>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {CATEGORIES.map((c) => (
            <Pressable
              key={c.value}
              accessibilityRole="button"
              accessibilityLabel={`${c.label} em ${trip.destination_name}`}
              onPress={() => explore(c.value)}
              style={({ pressed }) => [styles.cat, pressed && { opacity: 0.8 }]}>
              <Ionicons name={c.icon as IconName} size={20} color={colors.accent} />
              <Txt weight="semibold" size={13}>
                {c.label}
              </Txt>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    ) : (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/new-trip', params: { id: trip.id } })}
        style={({ pressed }) => [styles.ideas, pressed && { opacity: 0.85 }]}>
        <Row style={{ gap: 8 }}>
          <Ionicons name="compass-outline" size={18} color={colors.accentDeep} />
          <Txt weight="semibold" size={15} style={{ flex: 1 }}>
            Escolha o destino para receber dicas de praias, restaurantes e passeios
          </Txt>
          <Ionicons name="chevron-forward" size={18} color={colors.inkSoft} />
        </Row>
      </Pressable>
    );

  if (stops.length === 0 && !trip.start_date) {
    return (
      <View style={{ gap: 12 }}>
        {ideasLink}
        <Empty title="Nenhuma parada ainda" text="Coloque os lugares que vocês querem conhecer. Com as datas da viagem, o roteiro fica separado por dia.">
          <Button title="Adicionar parada" icon="add" onPress={() => open({})} />
        </Empty>
      </View>
    );
  }

  return (
    <View style={{ gap: 18 }}>
      {ideasLink}

      {days.map((day) => (
        <View key={day.date ?? 'sem-dia'} style={{ gap: 8 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row style={{ gap: 8, flex: 1 }}>
              {day.number ? (
                <View style={styles.dayPill}>
                  <Txt weight="bold" size={13} color={colors.accentDeep}>
                    Dia {day.number}
                  </Txt>
                </View>
              ) : null}
              <Txt weight="bold" size={17} style={{ flexShrink: 1 }}>
                {day.date ? day.label : `Sem dia · ${day.stops.length} ${day.stops.length === 1 ? 'lugar salvo' : 'lugares salvos'}`}
              </Txt>
            </Row>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={day.date ? `Adicionar parada em ${day.label}` : 'Adicionar lugar sem dia'}
              hitSlop={10}
              onPress={() => open(day.date ? { date: day.date } : {})}
              style={styles.addDay}>
              <Ionicons name="add" size={20} color={colors.accent} />
            </Pressable>
          </Row>

          {day.stops.length === 0 ? (
            <Pressable accessibilityRole="button" onPress={() => open(day.date ? { date: day.date } : {})} style={styles.free}>
              <Muted style={{ fontSize: 13.5 }}>Dia livre. Toque para pôr um passeio.</Muted>
            </Pressable>
          ) : (
            day.stops.map((s, i) => <StopCard key={s.id} stop={s} onPress={() => open({ id: s.id })} onMore={() => actions(s, day.stops, i)} />)
          )}
        </View>
      ))}

      {!days.some((d) => d.date === null) && (
        <Button title="Salvar lugar sem dia" icon="bookmark-outline" variant="ghost" onPress={() => open({})} />
      )}

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          getData().setMapTripId(trip.id);
          router.push('/mapa');
        }}
        style={[styles.link, { alignSelf: 'center', paddingVertical: 6 }]}>
        <Ionicons name="map-outline" size={16} color={colors.accent} />
        <Txt weight="semibold" size={14} color={colors.accent}>
          Ver o roteiro no mapa
        </Txt>
      </Pressable>
    </View>
  );
}

function StopCard({ stop: s, onPress, onMore }: { stop: Stop; onPress: () => void; onMore: () => void }) {
  const k = kindInfo(s.kind);
  return (
    <Pressable onPress={onPress} onLongPress={onMore} style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.paperDeep }]}>
      <View style={styles.timeCol}>
        {s.time ? (
          <Txt weight="bold" size={14} color={s.done ? colors.muted : colors.ink}>
            {s.time}
          </Txt>
        ) : (
          <View style={styles.kindDot}>
            <Ionicons name={k.icon as IconName} size={16} color={colors.accentDeep} />
          </View>
        )}
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        <Txt weight="semibold" size={15.5} color={s.done ? colors.muted : colors.ink} style={s.done ? { textDecorationLine: 'line-through' } : undefined}>
          {s.title}
        </Txt>
        <Txt size={13} color={colors.muted} numberOfLines={1}>
          {[k.label, s.city].filter(Boolean).join(' · ')}
        </Txt>
        {s.notes ? (
          <Txt size={13} color={colors.inkSoft} numberOfLines={2} style={{ marginTop: 2 }}>
            {s.notes}
          </Txt>
        ) : null}
        <Row style={{ gap: 14, marginTop: 6 }}>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => openInMaps(s)} style={styles.link}>
            <Ionicons name="navigate-outline" size={14} color={colors.accent} />
            <Txt weight="semibold" size={13} color={colors.accent}>
              Como chegar
            </Txt>
          </Pressable>
          {s.source_url ? (
            <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL(s.source_url as string)} style={styles.link}>
              <Ionicons name="open-outline" size={14} color={colors.accent} />
              <Txt weight="semibold" size={13} color={colors.accent}>
                {s.source_label ?? 'Saiba mais'}
              </Txt>
            </Pressable>
          ) : null}
          <IconButton icon="ellipsis-horizontal" label={`Mais opções de ${s.title}`} onPress={onMore} />
        </Row>
      </View>

      <View style={{ alignItems: 'flex-end', gap: 8 }}>
        {s.photo_url ? <Image source={{ uri: s.photo_url }} style={styles.photo} contentFit="cover" transition={150} accessibilityIgnoresInvertColors /> : null}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: s.done }}
          accessibilityLabel={s.done ? `${s.title}, feito` : `Marcar ${s.title} como feito`}
          hitSlop={10}
          onPress={() => {
            tap();
            toggleStopDone(s);
          }}
          style={[styles.check, s.done && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
          {s.done ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ideas: { gap: 10, padding: 12, borderRadius: radius.lg, backgroundColor: colors.accentSoft },
  cat: { width: 84, alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.white },
  dayPill: { backgroundColor: colors.accentSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  addDay: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  free: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line, borderRadius: radius.md, padding: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  timeCol: { width: 44, paddingTop: 2 },
  kindDot: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.paperDeep },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: '#D1D5DB', alignItems: 'center', justifyContent: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
