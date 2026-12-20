import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PhotoViewer, TripPhoto } from '@/components/Photos';
import { colors } from '@/components/theme';
import { Avatar, Button, Empty, Muted, Row, Txt } from '@/components/ui';
import type { Trip } from '@/lib/types';
import { useJournal, useMembers, useStops } from '@/store/actions';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEK = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function dayTitle(iso: string, start: string | null) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  let n = '';
  if (start) {
    const diff = Math.round((dt.getTime() - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1;
    if (diff >= 1) n = `Dia ${diff}`;
  }
  return { big: n || `${d} de ${MONTHS[m - 1]}`, small: n ? `${WEEK[dt.getUTCDay()]}, ${d} de ${MONTHS[m - 1]}` : WEEK[dt.getUTCDay()] };
}

export function DiarioTab({ trip }: { trip: Trip }) {
  const entries = useJournal(trip.id);
  const members = useMembers(trip.id);
  const stops = useStops(trip.id);
  const [viewing, setViewing] = useState<{ key: string; caption?: string } | null>(null);

  const days = useMemo(() => {
    const map = new Map<string, typeof entries>();
    for (const e of entries) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return [...map.entries()];
  }, [entries]);
  const photoCount = entries.reduce((n, e) => n + e.photos.length, 0);

  const write = () => router.push({ pathname: '/journal-form', params: { tripId: trip.id } });

  if (entries.length === 0) {
    return (
      <Empty title="O diário está em branco" text="Anote o que rolou em cada dia e guarde as fotos. Depois fica fácil lembrar de tudo e montar os vídeos da viagem.">
        <Button title="Escrever o primeiro dia" icon="create-outline" onPress={write} />
      </Empty>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Muted>
          {entries.length} {entries.length === 1 ? 'registro' : 'registros'}, {photoCount} {photoCount === 1 ? 'foto' : 'fotos'}
        </Muted>
        <Button title="Escrever" icon="create-outline" small onPress={write} />
      </Row>

      {days.map(([date, list]) => {
        const t = dayTitle(date, trip.start_date);
        return (
          <View key={date} style={{ gap: 10, marginTop: 8 }}>
            <View style={styles.dayHead}>
              <Txt weight="signBlack" size={30} style={{ textTransform: 'uppercase' }}>
                {t.big}
              </Txt>
              <Muted style={{ fontSize: 13.5, marginBottom: 4 }}>{t.small}</Muted>
            </View>
            {list.map((e) => {
              const author = members.find((m) => m.id === e.author_id);
              const stop = stops.find((s) => s.id === e.stop_id);
              return (
                <Pressable
                  key={e.id}
                  onPress={() => router.push({ pathname: '/journal-form', params: { tripId: trip.id, id: e.id } })}
                  style={({ pressed }) => [styles.entry, pressed && { backgroundColor: colors.paperDeep }]}>
                  <Row style={{ gap: 8 }}>
                    {author && <Avatar name={author.name} size={24} />}
                    <Txt weight="semibold" size={13.5} color={colors.inkSoft}>
                      {author?.name ?? 'Alguém'}
                      {stop ? (
                        <Txt size={13.5} color={colors.muted}>
                          {' '}
                          em {stop.title}
                        </Txt>
                      ) : null}
                    </Txt>
                  </Row>
                  {e.text ? (
                    <Txt size={16} style={{ lineHeight: 24 }}>
                      {e.text}
                    </Txt>
                  ) : null}
                  {e.photos.length > 0 && (
                    <View style={styles.grid}>
                      {e.photos.map((k, i) => (
                        <TripPhoto
                          key={k}
                          storageKey={k}
                          style={e.photos.length === 1 ? styles.single : styles.cell}
                          onPress={() => setViewing({ key: k, caption: i === 0 && e.text ? e.text.slice(0, 140) : undefined })}
                        />
                      ))}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        );
      })}

      <PhotoViewer storageKey={viewing?.key ?? null} caption={viewing?.caption} onClose={() => setViewing(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  dayHead: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, borderBottomWidth: 2, borderBottomColor: colors.ink, paddingBottom: 4 },
  entry: { gap: 8, paddingVertical: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  single: { width: '100%', aspectRatio: 4 / 3 },
  cell: { width: '32.6%', aspectRatio: 1 },
});
