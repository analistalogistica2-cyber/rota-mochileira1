import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/components/theme';
import { Button, Empty, IconButton, Muted, Row, tap, Txt } from '@/components/ui';
import type { Stop, Trip } from '@/lib/types';
import { moveStop, toggleStopDone, useStops } from '@/store/actions';
import { getData } from '@/store/data';

/** Abre no app de mapas do celular (Apple Mapas no iPhone, Google Maps no Android). */
export function openInMaps(stop: Pick<Stop, 'lat' | 'lng' | 'title' | 'city'>) {
  const label = encodeURIComponent(stop.title);
  if (Platform.OS === 'ios') {
    const q = encodeURIComponent([stop.title, stop.city].filter(Boolean).join(', '));
    const url =
      stop.lat != null && stop.lng != null ? `https://maps.apple.com/?ll=${stop.lat},${stop.lng}&q=${label}` : `https://maps.apple.com/?q=${q}`;
    Linking.openURL(url);
    return;
  }
  const url =
    stop.lat != null && stop.lng != null
      ? `geo:${stop.lat},${stop.lng}?q=${stop.lat},${stop.lng}(${label})`
      : `geo:0,0?q=${encodeURIComponent([stop.title, stop.city].filter(Boolean).join(', '))}`;
  Linking.openURL(url).catch(() =>
    Linking.openURL(
      `https://www.google.com/maps/search/?api=1&query=${
        stop.lat != null && stop.lng != null ? `${stop.lat},${stop.lng}` : encodeURIComponent(`${stop.title} ${stop.city ?? ''}`)
      }`,
    ),
  );
}

const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

/** Roteiro como painel de partidas: data | destino | situação. */
export function RoteiroTab({ trip }: { trip: Trip }) {
  const stops = useStops(trip.id);

  const actions = (stop: Stop, i: number) =>
    Alert.alert(stop.title, undefined, [
      { text: 'Editar', onPress: () => router.push({ pathname: '/stop-form', params: { tripId: trip.id, id: stop.id } }) },
      ...(i > 0 ? [{ text: 'Mover para cima', onPress: () => moveStop(stops, i, -1) }] : []),
      ...(i < stops.length - 1 ? [{ text: 'Mover para baixo', onPress: () => moveStop(stops, i, 1) }] : []),
      { text: 'Remover', style: 'destructive' as const, onPress: () => getData().remove('stops', stop.id) },
      { text: 'Cancelar', style: 'cancel' as const },
    ]);

  return (
    <View style={{ gap: 12 }}>
      {stops.length === 0 ? (
        <Empty title="Nenhuma parada ainda" text="Coloque as cidades e os lugares na ordem em que vocês vão passar. No mapa, segure o dedo num ponto para marcar ali.">
          <Button title="Adicionar parada" icon="add" onPress={() => router.push({ pathname: '/stop-form', params: { tripId: trip.id } })} />
        </Empty>
      ) : (
        <>
          <View style={styles.boardHead}>
            <Txt weight="semibold" size={12.5} color={colors.muted} style={{ width: 56 }}>
              Data
            </Txt>
            <Txt weight="semibold" size={12.5} color={colors.muted} style={{ flex: 1 }}>
              Parada
            </Txt>
            <Txt weight="semibold" size={12.5} color={colors.muted}>
              Situação
            </Txt>
          </View>
          {stops.map((s, i) => {
            const [y, m, d] = (s.date ?? '').split('-');
            return (
              <Pressable
                key={s.id}
                onPress={() => router.push({ pathname: '/stop-form', params: { tripId: trip.id, id: s.id } })}
                onLongPress={() => actions(s, i)}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.paperDeep }]}>
                <View style={{ width: 56 }}>
                  {s.date && y ? (
                    <>
                      <Txt weight="signBlack" size={26}>
                        {d}
                      </Txt>
                      <Txt weight="sign" size={14} color={colors.inkSoft}>
                        {MONTHS[Number(m) - 1]}
                      </Txt>
                    </>
                  ) : (
                    <Txt weight="sign" size={20} color={colors.line}>
                      {String(i + 1).padStart(2, '0')}
                    </Txt>
                  )}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt weight="bold" size={16} color={s.done ? colors.muted : colors.ink}>
                    {s.title}
                  </Txt>
                  {s.city ? <Muted style={{ fontSize: 13.5 }}>{s.city}</Muted> : null}
                  {s.notes ? (
                    <Muted style={{ fontSize: 13, marginTop: 2 }} numberOfLines={2}>
                      {s.notes}
                    </Muted>
                  ) : null}
                  <Row style={{ gap: 16, marginTop: 6 }}>
                    <Pressable hitSlop={8} onPress={() => openInMaps(s)} style={styles.link}>
                      <Ionicons name="navigate-outline" size={14} color={colors.ink} />
                      <Txt weight="semibold" size={13} style={{ textDecorationLine: 'underline' }}>
                        Como chegar
                      </Txt>
                    </Pressable>
                    <IconButton icon="ellipsis-horizontal" label="Mais opções" onPress={() => actions(s, i)} />
                  </Row>
                </View>
                <Pressable
                  hitSlop={10}
                  onPress={() => {
                    tap();
                    toggleStopDone(s);
                  }}
                  style={[styles.status, s.done && { backgroundColor: colors.ink }]}>
                  {s.done ? (
                    <Txt weight="bold" size={12.5} color={colors.paper}>
                      Feito
                    </Txt>
                  ) : (
                    <Txt weight="bold" size={12.5}>
                      A ir
                    </Txt>
                  )}
                </Pressable>
              </Pressable>
            );
          })}
          <Button title="Adicionar parada" icon="add" variant="ghost" onPress={() => router.push({ pathname: '/stop-form', params: { tripId: trip.id } })} />
          <Pressable
            onPress={() => {
              getData().setMapTripId(trip.id);
              router.push('/mapa');
            }}
            style={[styles.link, { alignSelf: 'center', paddingVertical: 6 }]}>
            <Ionicons name="map-outline" size={15} color={colors.ink} />
            <Txt weight="semibold" size={14} style={{ textDecorationLine: 'underline' }}>
              Ver o roteiro no mapa
            </Txt>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  boardHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 6, borderBottomWidth: 1.5, borderBottomColor: colors.ink },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  status: { borderWidth: 1.5, borderColor: colors.ink, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3, marginTop: 4 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
