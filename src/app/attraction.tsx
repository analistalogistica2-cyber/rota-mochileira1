import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, Image, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/components/theme';
import { TripPicker, useTripChooser } from '@/components/TripPicker';
import { Button, Empty, H1, Muted, Row, Screen, tap, Txt } from '@/components/ui';
import { openInMaps } from '@/features/trip/RoteiroTab';
import { KIND_LABELS, distanceKm, getAttractionDetails, walkLabel } from '@/lib/attractions';
import { addAttractionToTrip } from '@/store/actions';
import { useData } from '@/store/data';
import { useStatus } from '@/store/status';

const W = Dimensions.get('window').width;

export default function AttractionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const saved = useData((s) => s.attractions);
  const item = saved?.items.find((a) => a.osmId === id);
  const details = useData((s) => (id ? s.attractionDetails[id] : undefined));
  const saveDetails = useData((s) => s.saveAttractionDetails);
  const setMapTripId = useData((s) => s.setMapTripId);
  const online = useStatus((s) => s.online);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!item || details || !online) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    getAttractionDetails(item)
      .then((d) => {
        if (alive && d) saveDetails(item.osmId, d);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [item, details, online, saveDetails]);

  const add = (tripId: string, tripName: string) => {
    if (!item) return;
    addAttractionToTrip(item, tripId, details?.extract?.split('\n')[0]?.slice(0, 280) ?? item.summary);
    Alert.alert('Entrou no roteiro', `${item.name} agora é uma parada de "${tripName}".`);
  };
  const choose = useTripChooser(add);

  if (!item) {
    return (
      <Screen>
        <Empty title="Não achei esse lugar" text="Volte para o Explorar e faça a busca de novo." />
      </Screen>
    );
  }

  // fotos: as da ficha completa; enquanto carrega, a miniatura da lista
  const photos = details?.photos?.length ? details.photos : item.thumb ? [{ url: item.thumb, credit: null }] : [];
  const dist = saved ? distanceKm(saved.lat, saved.lng, item.lat, item.lng) : item.distanceKm;
  const paragraphs = (details?.extract ?? '').split(/\n+/).filter(Boolean);

  return (
    <Screen style={{ padding: 0, gap: 0 }}>
      <Stack.Screen options={{ title: '' }} />

      {photos.length > 0 ? (
        <View>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / W))}>
            {photos.map((p) => (
              <Image key={p.url} source={{ uri: p.url }} style={{ width: W, height: W * 0.75, backgroundColor: colors.paperDeep }} resizeMode="cover" />
            ))}
          </ScrollView>
          {photos.length > 1 && (
            <View style={styles.counter}>
              <Txt weight="bold" size={12.5} color={colors.paper}>
                {page + 1}/{photos.length}
              </Txt>
            </View>
          )}
          {photos[page]?.credit ? (
            <Muted style={{ fontSize: 11, paddingHorizontal: 16, paddingTop: 4 }} numberOfLines={1}>
              Foto: {photos[page].credit}
            </Muted>
          ) : null}
        </View>
      ) : null}

      <View style={{ padding: 16, gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Txt weight="semibold" size={13.5} color={colors.inkSoft}>
            {KIND_LABELS[item.kind].one}, {walkLabel(dist)}
          </Txt>
          <H1 size={38}>{item.name}</H1>
          {item.summary ? <Muted style={{ fontSize: 15 }}>{item.summary}</Muted> : null}
        </View>

        <Row style={{ gap: 10 }}>
          <Button title="Pôr no roteiro" icon="add" onPress={() => choose(() => setPicking(true))} style={{ flex: 1 }} />
          <Button title="Como chegar" icon="navigate-outline" variant="ghost" onPress={() => openInMaps({ lat: item.lat, lng: item.lng, title: item.name, city: null })} style={{ flex: 1 }} />
        </Row>

        {loading && !details ? (
          <Row style={{ gap: 8, paddingVertical: 10 }}>
            <ActivityIndicator color={colors.ink} />
            <Muted>Carregando a história do lugar</Muted>
          </Row>
        ) : null}
        {error && !details ? (
          <Txt size={14} color={colors.stamp}>
            Não deu para carregar o texto agora ({error}).
          </Txt>
        ) : null}
        {!online && !details ? <Muted>Sem internet: o texto aparece quando você abrir este lugar com sinal uma vez.</Muted> : null}

        {paragraphs.map((p, i) => (
          <Txt key={i} size={16.5} style={{ lineHeight: 26 }}>
            {p}
          </Txt>
        ))}

        {details?.url ? (
          <Pressable
            onPress={() => {
              tap();
              Linking.openURL(details.url);
            }}
            style={styles.link}>
            <Ionicons name="book-outline" size={16} color={colors.ink} />
            <Txt weight="semibold" size={14.5} style={{ textDecorationLine: 'underline' }}>
              {details.url.includes('wikidata') ? 'Ver ficha completa no Wikidata' : 'Ler o artigo inteiro na Wikipédia'}
            </Txt>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => {
            tap();
            setMapTripId(null);
            router.push('/mapa');
          }}
          style={styles.link}>
          <Ionicons name="map-outline" size={16} color={colors.ink} />
          <Txt weight="semibold" size={14.5} style={{ textDecorationLine: 'underline' }}>
            Ver no mapa com as outras atrações
          </Txt>
        </Pressable>

        <Muted style={{ fontSize: 12, marginTop: 8 }}>Texto e fotos: Wikipédia e Wikimedia Commons, sob licenças livres. Horários e preços podem mudar; confirme no local.</Muted>
      </View>

      <TripPicker visible={picking} onClose={() => setPicking(false)} onChoose={add} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  counter: { position: 'absolute', right: 12, bottom: 30, backgroundColor: 'rgba(23,34,59,0.75)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
});
