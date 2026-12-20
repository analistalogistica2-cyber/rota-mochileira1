import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, radius } from '@/components/theme';
import { Button, Chip, ChipRow, Empty, H1, Muted, Row, Screen, tap, Title, Txt } from '@/components/ui';
import { openInMaps } from '@/features/trip/RoteiroTab';
import { contactLink } from '@/lib/contact';
import { formatMoney } from '@/lib/format';
import { openContact } from '@/lib/links';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { Place, PlaceType } from '@/lib/types';
import { addPlaceToTrip, usePlaces, useTrips } from '@/store/actions';

type Filter = 'todos' | PlaceType;

export default function PlacesScreen() {
  const insets = useSafeAreaInsets();
  const places = usePlaces();
  const trips = useTrips();
  const [filter, setFilter] = useState<Filter>('todos');
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState<Place | null>(null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return places.filter(
      (p) => (filter === 'todos' || p.type === filter) && (!q || p.city.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)),
    );
  }, [places, filter, query]);

  const addTo = (place: Place, tripId: string) => {
    const trip = trips.find((t) => t.id === tripId);
    addPlaceToTrip(place, tripId);
    setPicking(null);
    Alert.alert('Entrou no roteiro', `${place.name} agora é uma parada de "${trip?.name ?? 'viagem'}".`);
  };

  const addToTrip = (place: Place) => {
    if (trips.length === 0) return Alert.alert('Nenhuma viagem', 'Crie uma viagem na aba Viagens primeiro.');
    if (trips.length === 1) return addTo(place, trips[0].id);
    setPicking(place);
  };

  return (
    <Screen style={{ paddingTop: insets.top + 10 }}>
      <Modal visible={picking !== null} transparent animationType="fade" onRequestClose={() => setPicking(null)}>
        <Pressable style={styles.backdrop} onPress={() => setPicking(null)}>
          <View style={styles.sheet}>
            <Title>Em qual viagem?</Title>
            {trips.map((t) => (
              <Button key={t.id} title={t.name} variant="ghost" onPress={() => picking && addTo(picking, t.id)} />
            ))}
          </View>
        </Pressable>
      </Modal>

      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 8 }}>
        <H1 size={40}>Onde{'\n'}dormir</H1>
        <Button
          title="Cadastrar"
          icon="add"
          small
          onPress={() => router.push({ pathname: '/place-form', params: filter === 'todos' ? {} : { type: filter } })}
        />
      </Row>
      <Muted style={{ fontSize: 14.5, lineHeight: 21 }}>
        Hostels e voluntariados (trabalho em troca de cama) indicados por quem já ficou lá.
      </Muted>

      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.inkSoft} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Cidade ou nome do lugar"
          placeholderTextColor="#98A2B1"
          selectionColor={colors.ink}
          style={styles.searchInput}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Limpar busca">
            <Ionicons name="close" size={18} color={colors.inkSoft} />
          </Pressable>
        ) : null}
      </View>

      <ChipRow>
        <Chip label="Todos" selected={filter === 'todos'} onPress={() => setFilter('todos')} />
        <Chip label="Hostels" selected={filter === 'hostel'} onPress={() => setFilter('hostel')} />
        <Chip label="Voluntariado" selected={filter === 'voluntariado'} onPress={() => setFilter('voluntariado')} />
      </ChipRow>

      <Pressable
        onPress={() => {
          tap();
          router.push('/mapa');
        }}
        style={({ pressed }) => [styles.nearby, pressed && { opacity: 0.85 }]}>
        <Ionicons name="locate" size={20} color={colors.ink} />
        <View style={{ flex: 1 }}>
          <Txt weight="bold" size={15}>
            Procurar hostels perto de mim
          </Txt>
          <Muted style={{ fontSize: 13 }}>Mapa com o que tem num raio de 5 km</Muted>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.ink} />
      </Pressable>

      {list.length === 0 ? (
        <Empty
          title={places.length === 0 ? 'Nenhum lugar salvo' : 'Nada com esse nome'}
          text={
            places.length === 0
              ? `Salve um hostel direto do mapa ou cadastre um que você conhece.${isSupabaseConfigured ? ' Com conta, a lista vale para todo mundo que usa o app.' : ''}`
              : 'Tente outra cidade ou tire o filtro.'
          }
        />
      ) : (
        <View style={{ borderTopWidth: 2, borderTopColor: colors.ink }}>
          {list.map((p) => {
            const link = contactLink(p.contact);
            const isHostel = p.type === 'hostel';
            return (
              <Pressable
                key={p.id}
                onPress={() => router.push({ pathname: '/place-form', params: { id: p.id } })}
                style={({ pressed }) => [styles.place, pressed && { backgroundColor: colors.paperDeep }]}>
                <Row style={{ alignItems: 'flex-start', gap: 12 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt weight="bold" size={16.5}>
                      {p.name}
                    </Txt>
                    <Muted style={{ fontSize: 13.5 }}>
                      {isHostel ? 'Hostel' : 'Voluntariado'} em {p.city}
                    </Muted>
                  </View>
                  {p.price != null && (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Txt weight="signBlack" size={24}>
                        {p.price === 0 ? 'GRÁTIS' : formatMoney(p.price).replace(',00', '')}
                      </Txt>
                      {p.price > 0 && isHostel && <Muted style={{ fontSize: 12 }}>a noite</Muted>}
                    </View>
                  )}
                </Row>
                {p.description ? (
                  <Txt size={14} color={colors.inkSoft} style={{ lineHeight: 20 }} numberOfLines={3}>
                    {p.description}
                  </Txt>
                ) : null}
                <Row style={{ gap: 18, marginTop: 4 }}>
                  <TextLink icon="add" text="Pôr no roteiro" onPress={() => addToTrip(p)} />
                  {link && <TextLink icon="chatbubble-outline" text="Falar" onPress={() => openContact(link)} />}
                  {(p.lat != null || p.city) && (
                    <TextLink icon="navigate-outline" text="Como chegar" onPress={() => openInMaps({ lat: p.lat, lng: p.lng, title: p.name, city: p.city })} />
                  )}
                </Row>
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

function TextLink({ icon, text, onPress }: { icon: 'add' | 'chatbubble-outline' | 'navigate-outline'; text: string; onPress: () => void }) {
  return (
    <Pressable
      hitSlop={8}
      onPress={() => {
        tap();
        onPress();
      }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={icon} size={15} color={colors.ink} />
      <Txt weight="semibold" size={13.5} style={{ textDecorationLine: 'underline' }}>
        {text}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(23,34,59,0.45)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.lg, padding: 18, gap: 10 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 16, fontFamily: fonts.medium, color: colors.ink },
  nearby: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: colors.yellow,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  place: { paddingVertical: 14, gap: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
});
