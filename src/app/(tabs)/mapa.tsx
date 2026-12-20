import Ionicons from '@expo/vector-icons/Ionicons';
import { type ErrorBoundaryProps, router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type MapViewType from 'react-native-maps';
import type { LatLng, Region } from 'react-native-maps';

import { colors, fonts, mapStyle, radius } from '@/components/theme';
import { maps, mapsLoadError } from '@/components/maps';
import { Chip, Muted, Row, tap, Txt } from '@/components/ui';
import { openInMaps } from '@/features/trip/RoteiroTab';
import { formatDate } from '@/lib/format';
import { newId } from '@/lib/ids';
import { cityFromCoords, getMyLocation } from '@/lib/location';
import { KIND_LABELS, searchAttractions, walkLabel, type Attraction } from '@/lib/attractions';
import { osmContactLink } from '@/lib/contact';
import { openContact } from '@/lib/links';
import { bestContact, distanceKm, radiusFromDelta, searchNearby, type NearbyPlace } from '@/lib/nearby';
import type { Place } from '@/lib/types';
import { addPlaceToTrip, savePlace, usePlaces, useStops, useTrips } from '@/store/actions';
import { useData } from '@/store/data';
import { useStatus } from '@/store/status';

// Visão inicial: litoral do Sudeste/Nordeste
const BRAZIL: Region = { latitude: -16.5, longitude: -43.5, latitudeDelta: 18, longitudeDelta: 18 };
const NEAR_ME_KM = 5;

/**
 * Se o mapa der erro ao abrir, mostra o motivo (em vez de tela em branco) e deixa
 * tentar de novo ou abrir o Apple Mapas. O texto do erro ajuda a corrigir: mande um print.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, padding: 20, paddingTop: insets.top + 24, gap: 12, backgroundColor: colors.paper }}>
      <Txt weight="bold" size={22}>
        O mapa não abriu
      </Txt>
      <Muted style={{ fontSize: 14.5, lineHeight: 21 }}>
        O roteiro, os gastos e o resto do app continuam funcionando. Tente de novo; se continuar, mande um print desta tela.
      </Muted>
      <View style={{ padding: 12, borderRadius: radius.md, backgroundColor: colors.paperDeep }}>
        <Txt size={12.5} color={colors.inkSoft} selectable>
          {error?.message || String(error)}
        </Txt>
      </View>
      <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
        <Txt weight="bold" size={15} color={colors.onAccent}>
          Tentar de novo
        </Txt>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => Linking.openURL(Platform.OS === 'ios' ? 'https://maps.apple.com/' : 'https://www.google.com/maps')} style={{ alignSelf: 'center', padding: 10 }}>
        <Txt weight="semibold" size={14} color={colors.accent}>
          Abrir o app de mapas do celular
        </Txt>
      </Pressable>
    </View>
  );
}

export default function MapScreen() {
  if (!maps) throw new Error(`O mapa não carregou neste celular: ${mapsLoadError ?? 'módulo ausente'}`);
  return <MapContent />;
}

function MapContent() {
  const { default: MapView, Marker, Polyline, PROVIDER_GOOGLE } = maps!;
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapViewType>(null);
  const regionRef = useRef<Region>(BRAZIL);
  const trips = useTrips();
  const mapTripId = useData((s) => s.mapTripId);
  const setMapTripId = useData((s) => s.setMapTripId);
  const nearby = useData((s) => s.nearby);
  const setNearby = useData((s) => s.setNearby);
  const online = useStatus((s) => s.online);

  const [showPlaces, setShowPlaces] = useState(true);
  const [withPousadas, setWithPousadas] = useState(true);
  const [searching, setSearching] = useState(false);
  const [movedAway, setMovedAway] = useState(false);
  const [selected, setSelected] = useState<NearbyPlace | null>(null);
  const [selectedAttr, setSelectedAttr] = useState<Attraction | null>(null);
  const [showAttr, setShowAttr] = useState(true);
  const [searchingAttr, setSearchingAttr] = useState(false);
  const attractions = useData((s) => s.attractions);
  const setAttractions = useData((s) => s.setAttractions);

  const tripId = mapTripId && trips.some((t) => t.id === mapTripId) ? mapTripId : (trips[0]?.id ?? null);
  const trip = trips.find((t) => t.id === tripId);
  const stops = useStops(tripId);
  const places = usePlaces();

  const stopCoords: LatLng[] = useMemo(
    () => stops.filter((s) => s.lat != null && s.lng != null).map((s) => ({ latitude: s.lat!, longitude: s.lng! })),
    [stops],
  );
  const placePins = useMemo(() => places.filter((p) => p.lat != null && p.lng != null), [places]);
  const nearbyItems = useMemo(
    () => (nearby?.items ?? []).filter((p) => withPousadas || p.kind === 'hostel'),
    [nearby, withPousadas],
  );

  // Já está no catálogo do app? (mesmo nome a menos de 150 m)
  const savedMatch = (p: NearbyPlace): Place | undefined =>
    places.find(
      (c) =>
        c.lat != null &&
        c.lng != null &&
        c.name.trim().toLowerCase() === p.name.trim().toLowerCase() &&
        distanceKm(c.lat, c.lng, p.lat, p.lng) < 0.15,
    );

  // enquadra o roteiro quando troca de viagem
  useEffect(() => {
    if (stopCoords.length === 0) return;
    const t = setTimeout(() => {
      mapRef.current?.fitToCoordinates(stopCoords, {
        edgePadding: { top: 140, right: 60, bottom: 160, left: 60 },
        animated: true,
      });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, stopCoords.length]);

  const runSearch = async (lat: number, lng: number, radiusKm: number) => {
    if (!online) return Alert.alert('Sem internet', 'A busca de hostels precisa de internet. A última busca continua salva no mapa.');
    setSearching(true);
    setSelected(null);
    try {
      const items = await searchNearby(lat, lng, radiusKm, true);
      setNearby({ at: new Date().toISOString(), lat, lng, items });
      setMovedAway(false);
      const shown = items.filter((p) => withPousadas || p.kind === 'hostel');
      if (shown.length === 0) {
        Alert.alert(
          'Nada por aqui',
          `Não achei ${withPousadas ? 'hostels nem pousadas' : 'hostels'} num raio de ${radiusKm.toFixed(0)} km. Afaste o mapa e toque em "Buscar nesta área".`,
        );
      } else {
        mapRef.current?.fitToCoordinates(
          [{ latitude: lat, longitude: lng }, ...shown.slice(0, 30).map((p) => ({ latitude: p.lat, longitude: p.lng }))],
          { edgePadding: { top: 140, right: 50, bottom: 200, left: 50 }, animated: true },
        );
      }
    } catch (e) {
      Alert.alert('Ops', e instanceof Error ? e.message : String(e));
    } finally {
      setSearching(false);
    }
  };

  const nearMe = async () => {
    const c = await getMyLocation();
    if (!c) return;
    mapRef.current?.animateToRegion({ ...c, latitudeDelta: 0.08, longitudeDelta: 0.08 }, 500);
    runSearch(c.latitude, c.longitude, NEAR_ME_KM);
  };

  /** Atrações em volta de você (ou do centro do mapa, se você estiver longe dali). */
  const findAttractions = async () => {
    if (!online) return Alert.alert('Sem internet', 'A busca precisa de internet. A última busca continua no mapa e na aba Explorar.');
    setSearchingAttr(true);
    try {
      const me = await getMyLocation();
      const r = regionRef.current;
      const useMap = !me || (r.latitudeDelta < 1.5 && distanceKm(me.latitude, me.longitude, r.latitude, r.longitude) > 5);
      const lat = useMap ? r.latitude : me.latitude;
      const lng = useMap ? r.longitude : me.longitude;
      const km = useMap ? Math.min(10, Math.max(1, radiusFromDelta(r.latitudeDelta))) : 3;
      const items = await searchAttractions(lat, lng, km);
      setAttractions({ at: new Date().toISOString(), lat, lng, radiusKm: km, items });
      setShowAttr(true);
      if (items.length === 0) Alert.alert('Nada por aqui', 'Não achei atrações cadastradas na Wikipédia nesse raio. Afaste o mapa e tente de novo.');
      else
        mapRef.current?.fitToCoordinates(
          [{ latitude: lat, longitude: lng }, ...items.slice(0, 40).map((a) => ({ latitude: a.lat, longitude: a.lng }))],
          { edgePadding: { top: 140, right: 50, bottom: 200, left: 50 }, animated: true },
        );
    } catch (e) {
      Alert.alert('Ops', e instanceof Error ? e.message : String(e));
    } finally {
      setSearchingAttr(false);
    }
  };

  const searchHere = () => {
    const r = regionRef.current;
    if (r.latitudeDelta > 1.5) return Alert.alert('Aproxime o mapa', 'Dê zoom numa cidade ou bairro para buscar os hostels de lá.');
    runSearch(r.latitude, r.longitude, radiusFromDelta(r.latitudeDelta));
  };

  const goToMe = async () => {
    const c = await getMyLocation();
    if (c) mapRef.current?.animateToRegion({ ...c, latitudeDelta: 0.08, longitudeDelta: 0.08 }, 600);
  };

  const toPlace = async (p: NearbyPlace): Promise<Omit<Place, 'updated_at' | 'created_by'>> => ({
    id: newId(),
    type: 'hostel',
    name: p.name,
    city: p.city ?? (await cityFromCoords({ latitude: p.lat, longitude: p.lng })) ?? 'Sem cidade',
    price: null,
    contact: bestContact(p),
    description: [p.kind === 'pousada' ? 'Pousada' : null, p.address].filter(Boolean).join(', ') || null,
    lat: p.lat,
    lng: p.lng,
  });

  const saveToCatalog = async (p: NearbyPlace) => {
    const existing = savedMatch(p);
    if (existing) return router.push({ pathname: '/place-form', params: { id: existing.id } });
    const place = savePlace(await toPlace(p));
    Alert.alert('Salvo', `${p.name} entrou na aba Hostels. Abra para colocar a diária e dicas.`, [
      { text: 'Depois', style: 'cancel' },
      { text: 'Editar agora', onPress: () => router.push({ pathname: '/place-form', params: { id: place.id } }) },
    ]);
  };

  const addToRoteiro = async (p: NearbyPlace) => {
    if (!tripId || !trip) return Alert.alert('Sem viagem', 'Crie uma viagem na aba Viagens primeiro.');
    const base = await toPlace(p);
    addPlaceToTrip({ ...base, updated_at: '', created_by: null }, tripId);
    Alert.alert('Adicionado', `${p.name} entrou no roteiro de "${trip.name}".`);
  };

  const link = selected ? osmContactLink(selected) : null;

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        customMapStyle={mapStyle}
        userInterfaceStyle="light"
        initialRegion={BRAZIL}
        showsUserLocation
        showsMyLocationButton={false}
        toolbarEnabled={false}
        onPress={(e) => {
          if (e.nativeEvent.action !== 'marker-press') {
            setSelected(null);
            setSelectedAttr(null);
          }
        }}
        onRegionChangeComplete={(r) => {
          regionRef.current = r;
          if (nearby) {
            const far = distanceKm(r.latitude, r.longitude, nearby.lat, nearby.lng) > radiusFromDelta(r.latitudeDelta);
            setMovedAway(far);
          } else {
            setMovedAway(r.latitudeDelta < 1.5);
          }
        }}
        onLongPress={(e) => {
          if (!tripId) return;
          const { latitude, longitude } = e.nativeEvent.coordinate;
          router.push({ pathname: '/stop-form', params: { tripId, lat: String(latitude), lng: String(longitude) } });
        }}>
        {stopCoords.length > 1 && <Polyline coordinates={stopCoords} strokeColor={colors.accent} strokeWidth={3} lineDashPattern={[8, 6]} />}

        {stops
          .filter((s) => s.lat != null && s.lng != null)
          .map((s) => (
            <Marker
              key={s.id}
              coordinate={{ latitude: s.lat!, longitude: s.lng! }}
              title={`${stops.indexOf(s) + 1}. ${s.title}`}
              description={[s.city, formatDate(s.date)].filter(Boolean).join(', ') || 'Toque para editar'}
              pinColor={s.done ? 'green' : 'red'}
              onCalloutPress={() => router.push({ pathname: '/stop-form', params: { tripId: s.trip_id, id: s.id } })}
            />
          ))}

        {showPlaces &&
          placePins.map((p) => (
            <Marker
              key={p.id}
              coordinate={{ latitude: p.lat!, longitude: p.lng! }}
              title={p.name}
              description={`${p.type === 'hostel' ? 'Hostel salvo' : 'Voluntariado'} em ${p.city}`}
              pinColor={p.type === 'hostel' ? 'indigo' : 'purple'}
              onCalloutPress={() => router.push({ pathname: '/place-form', params: { id: p.id } })}
            />
          ))}

        {showAttr &&
          (attractions?.items ?? []).map((a) => (
            <Marker
              key={a.osmId}
              coordinate={{ latitude: a.lat, longitude: a.lng }}
              pinColor="green"
              onPress={() => {
                setSelected(null);
                setSelectedAttr(a);
              }}
            />
          ))}

        {nearbyItems.map((p) => (
          <Marker
            key={p.osmId}
            coordinate={{ latitude: p.lat, longitude: p.lng }}
            pinColor={p.kind === 'hostel' ? 'navy' : 'gold'}
            onPress={() => setSelected(p)}
          />
        ))}
      </MapView>

      {/* topo: viagem + filtros */}
      <View style={[styles.top, { top: insets.top + 8 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
          {trips.map((t) => (
            <Chip key={t.id} label={t.name} selected={t.id === tripId} onPress={() => setMapTripId(t.id)} />
          ))}
          <Chip label="Meus salvos" selected={showPlaces} onPress={() => setShowPlaces((v) => !v)} />
          {attractions && <Chip label="Atrações" selected={showAttr} onPress={() => setShowAttr((v) => !v)} />}
          <Chip label="Pousadas" selected={withPousadas} onPress={() => setWithPousadas((v) => !v)} />
          {nearby && <Chip label="Limpar busca" onPress={() => { setNearby(null); setSelected(null); }} />}
        </ScrollView>
        <Text style={styles.hint}>
          {nearby
            ? `${nearbyItems.filter((p) => p.kind === 'hostel').length} hostels (azul)${withPousadas ? ` e ${nearbyItems.filter((p) => p.kind === 'pousada').length} pousadas (amarelo)` : ''}`
            : tripId
              ? 'Segure o dedo no mapa para adicionar uma parada'
              : 'Crie uma viagem para montar o roteiro no mapa'}
          {!online ? '. Sem sinal' : ''}
        </Text>
        {movedAway && !searching && (
          <Pressable style={styles.searchHere} onPress={searchHere}>
            <Ionicons name="search" size={15} color={colors.ink} />
            <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14 }}>Procurar hostels aqui</Text>
          </Pressable>
        )}
      </View>

      {/* botões */}
      {!selected && !selectedAttr && (
        <View style={styles.bottomBar}>
          <Pressable
            style={{ flex: 1 }}
            onPress={() => {
              tap();
              nearMe();
            }}
            disabled={searching}>
            <View style={styles.nearMe}>
              {searching ? <ActivityIndicator color={colors.onAccent} /> : <Ionicons name="bed" size={18} color={colors.onAccent} />}
              <Txt weight="bold" size={15} color={colors.onAccent}>
                {searching ? 'Procurando' : 'Hostels'}
              </Txt>
            </View>
          </Pressable>
          <Pressable
            style={{ flex: 1 }}
            onPress={() => {
              tap();
              findAttractions();
            }}
            disabled={searchingAttr}>
            <View style={[styles.nearMe, { backgroundColor: colors.paper }]}>
              {searchingAttr ? <ActivityIndicator color={colors.ink} /> : <Ionicons name="compass" size={18} color={colors.ink} />}
              <Txt weight="bold" size={15}>
                {searchingAttr ? 'Procurando' : 'O que ver'}
              </Txt>
            </View>
          </Pressable>
          <Pressable style={styles.fab} onPress={goToMe} accessibilityLabel="Minha localização">
            <Ionicons name="locate" size={24} color={colors.ink} />
          </Pressable>
        </View>
      )}

      {/* cartão da atração selecionada */}
      {selectedAttr && (
        <View style={styles.sheet}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt weight="semibold" size={13} color={colors.inkSoft}>
                {KIND_LABELS[selectedAttr.kind].one}
                {attractions ? `, ${walkLabel(distanceKm(attractions.lat, attractions.lng, selectedAttr.lat, selectedAttr.lng))}` : ''}
              </Txt>
              <Txt weight="bold" size={18}>
                {selectedAttr.name}
              </Txt>
              {selectedAttr.summary ? (
                <Muted style={{ fontSize: 13 }} numberOfLines={2}>
                  {selectedAttr.summary}
                </Muted>
              ) : null}
            </View>
            <Pressable onPress={() => setSelectedAttr(null)} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.muted} />
            </Pressable>
          </Row>
          <Row style={{ flexWrap: 'wrap', marginTop: 6 }}>
            <Chip label="Ver fotos e história" icon="book-outline" onPress={() => router.push({ pathname: '/attraction', params: { id: selectedAttr.osmId } })} />
            <Chip
              label="Como chegar"
              icon="navigate-outline"
              onPress={() => openInMaps({ lat: selectedAttr.lat, lng: selectedAttr.lng, title: selectedAttr.name, city: null })}
            />
          </Row>
        </View>
      )}

      {/* cartão do hostel selecionado */}
      {selected && (
        <View style={styles.sheet}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt weight="bold" size={18}>
                {selected.name}
              </Txt>
              <Muted>
                {selected.kind === 'hostel' ? 'Hostel' : 'Pousada'} a {selected.distanceKm < 1 ? `${Math.round(selected.distanceKm * 1000)} m` : `${selected.distanceKm.toFixed(1)} km`}
                {nearby ? ' do ponto da busca' : ''}
              </Muted>
              {(selected.address || selected.city) && <Muted style={{ fontSize: 13 }}>{[selected.address, selected.city].filter(Boolean).join(' - ')}</Muted>}
              {selected.phone && <Muted style={{ fontSize: 13 }}>📞 {selected.phone}</Muted>}
            </View>
            <Pressable onPress={() => setSelected(null)} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.muted} />
            </Pressable>
          </Row>

          <Row style={{ flexWrap: 'wrap', marginTop: 6 }}>
            <Chip label={savedMatch(selected) ? 'Salvo' : 'Salvar'} icon={savedMatch(selected) ? 'bookmark' : 'bookmark-outline'} onPress={() => saveToCatalog(selected)} />
            <Chip label="Pôr no roteiro" icon="add" onPress={() => addToRoteiro(selected)} />
            {link && <Chip label="Falar" icon="chatbubble-outline" onPress={() => openContact(link)} />}
            <Chip
              label="Como chegar"
              onPress={() => openInMaps({ lat: selected.lat, lng: selected.lng, title: selected.name, city: selected.city })}
            />
            <Chip
              label="Avaliações"
              onPress={() =>
                Linking.openURL(
                  `https://www.google.com/search?q=${encodeURIComponent(`${selected.name} ${selected.city ?? ''} hostel avaliações`)}`,
                )
              }
            />
          </Row>
          <Text style={{ fontSize: 10, color: colors.muted, marginTop: 4, fontFamily: fonts.regular }}>Dados © colaboradores do OpenStreetMap</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  retry: { height: 50, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  top: { position: 'absolute', top: 10, left: 0, right: 0, gap: 6, alignItems: 'stretch' },
  hint: {
    alignSelf: 'center',
    backgroundColor: colors.paper,
    color: colors.ink,
    fontSize: 12.5,
    fontFamily: fonts.medium,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  searchHere: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.paper,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  bottomBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  nearMe: {
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: 16,
    gap: 4,
  },
});
