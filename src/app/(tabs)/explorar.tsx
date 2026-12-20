import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius } from '@/components/theme';
import { Button, Chip, ChipRow, Empty, H1, Muted, Row, Screen, tap, Txt } from '@/components/ui';
import { KIND_LABELS, distanceKm, searchAttractions, walkLabel, type AttractionKind } from '@/lib/attractions';
import { getMyLocation } from '@/lib/location';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useData } from '@/store/data';
import { useStatus } from '@/store/status';

const RADII = [
  { km: 1, label: 'A pé (1 km)' },
  { km: 3, label: '3 km' },
  { km: 10, label: '10 km' },
];

type Filter = 'tudo' | AttractionKind;
const FILTERS: Filter[] = ['tudo', 'historia', 'praia', 'museu', 'natureza', 'mirante', 'atracao'];

export default function ExploreScreen() {
  const insets = useSafeAreaInsets();
  const saved = useData((s) => s.attractions);
  const setAttractions = useData((s) => s.setAttractions);
  const online = useStatus((s) => s.online);
  const [radiusKm, setRadiusKm] = useState(saved?.radiusKm ?? 3);
  const [filter, setFilter] = useState<Filter>('tudo');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (km = radiusKm) => {
    setError(null);
    if (!online) return setError('Sem internet agora. A última busca continua aqui embaixo.');
    setLoading(true);
    try {
      const c = await getMyLocation();
      if (!c) {
        setError('Preciso da sua localização para achar o que tem perto.');
        return;
      }
      const items = await searchAttractions(c.latitude, c.longitude, km);
      setAttractions({ at: new Date().toISOString(), lat: c.latitude, lng: c.longitude, radiusKm: km, items });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const items = useMemo(() => {
    const all = saved?.items ?? [];
    return all.filter((a) => (filter === 'tudo' || a.kind === filter) && a.distanceKm <= radiusKm * 1.05).sort((a, b) => a.distanceKm - b.distanceKm);
  }, [saved, filter, radiusKm]);

  const counts = useMemo(() => {
    const m = new Map<Filter, number>([['tudo', 0]]);
    for (const a of saved?.items ?? []) {
      if (a.distanceKm > radiusKm * 1.05) continue;
      m.set('tudo', (m.get('tudo') ?? 0) + 1);
      m.set(a.kind, (m.get(a.kind) ?? 0) + 1);
    }
    return m;
  }, [saved, radiusKm]);

  if (!isSupabaseConfigured) {
    return (
      <Screen style={{ paddingTop: insets.top + 10 }}>
        <Empty title="Explorar precisa do servidor" text="Configure o Supabase no arquivo .env para buscar as atrações perto de você." />
      </Screen>
    );
  }

  return (
    <Screen style={{ paddingTop: insets.top + 10 }}>
      <H1 size={40} style={{ marginTop: 8 }}>
        O que ver{'\n'}por aqui
      </H1>
      <Muted style={{ fontSize: 14.5, lineHeight: 21 }}>Igrejas, fortes, museus, praias e mirantes perto de você, com história e fotos da Wikipédia.</Muted>

      <ChipRow>
        {RADII.map((r) => (
          <Chip
            key={r.km}
            label={r.label}
            selected={radiusKm === r.km}
            onPress={() => {
              setRadiusKm(r.km);
              // raio maior que a busca guardada: busca de novo
              if (saved && r.km > saved.radiusKm) run(r.km);
            }}
          />
        ))}
      </ChipRow>

      <Button title={loading ? 'Procurando' : saved ? 'Procurar de novo aqui' : 'Procurar perto de mim'} icon="locate" loading={loading} onPress={() => run()} />
      {error && (
        <Txt size={14} color={colors.stamp}>
          {error}
        </Txt>
      )}

      {saved && (
        <>
          <Muted style={{ fontSize: 12.5 }}>
            Busca de {new Date(saved.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}. Fica guardada para ver sem
            sinal.
          </Muted>
          <ChipRow>
            {FILTERS.filter((f) => f === 'tudo' || counts.get(f)).map((f) => (
              <Chip key={f} label={`${f === 'tudo' ? 'Tudo' : KIND_LABELS[f].many} ${counts.get(f) ?? 0}`} selected={filter === f} onPress={() => setFilter(f)} />
            ))}
          </ChipRow>
        </>
      )}

      {loading && !saved ? (
        <View style={{ paddingVertical: 40, alignItems: 'center' }}>
          <ActivityIndicator color={colors.ink} />
        </View>
      ) : !saved ? (
        <Empty title="Toque em procurar" text="O app usa sua localização uma vez para listar o que vale a visita num raio de até 10 km. Dica: busque no hostel, com Wi-Fi, e consulte na rua sem sinal." />
      ) : items.length === 0 ? (
        <Empty
          title="Nada por aqui nesse raio"
          text="A lista vem da Wikipédia. Em lugar pequeno pode ter pouca coisa cadastrada. Tente o raio de 10 km."
        />
      ) : (
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }}>
          {items.map((a) => (
            <Pressable
              key={a.osmId}
              onPress={() => {
                tap();
                router.push({ pathname: '/attraction', params: { id: a.osmId } });
              }}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.paperDeep }]}>
              {a.thumb ? (
                <Image source={{ uri: a.thumb }} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, styles.noThumb]}>
                  <Ionicons name="image-outline" size={22} color={colors.muted} />
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Txt weight="bold" size={16} numberOfLines={2}>
                  {a.name}
                </Txt>
                {a.summary ? (
                  <Muted style={{ fontSize: 13 }} numberOfLines={2}>
                    {a.summary}
                  </Muted>
                ) : null}
                <Row style={{ gap: 6, marginTop: 2 }}>
                  <Txt weight="semibold" size={12.5} color={colors.inkSoft}>
                    {KIND_LABELS[a.kind].one}
                  </Txt>
                  <Txt size={12.5} color={colors.muted}>
                    {saved ? walkLabel(distanceKm(saved.lat, saved.lng, a.lat, a.lng)) : ''}
                  </Txt>
                </Row>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      {saved && items.length > 0 && <Muted style={{ fontSize: 12, marginTop: 6 }}>Textos e fotos: Wikipédia e Wikimedia Commons, sob licenças livres.</Muted>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, alignItems: 'center' },
  thumb: { width: 84, height: 84, borderRadius: radius.sm, backgroundColor: colors.paperDeep },
  noThumb: { alignItems: 'center', justifyContent: 'center' },
});
