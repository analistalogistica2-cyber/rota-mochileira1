import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { IdeasList } from '@/components/IdeasList';
import { Empty, Muted, Screen, Txt } from '@/components/ui';
import type { Attraction } from '@/lib/attractions';
import { formatMoney } from '@/lib/format';
import { useDestinationInfo } from '@/features/destination/useDestination';
import { addAttractionToTrip, useStops, useTrip } from '@/store/actions';
import { getData } from '@/store/data';

/** Lugares para conhecer no destino da viagem. Tocar põe no roteiro "sem dia"; tocar de novo tira. */
export default function IdeasScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const trip = useTrip(tripId);
  const stops = useStops(tripId);
  const { ideas, price, loading, error } = useDestinationInfo(trip, true);

  const byTitle = useMemo(() => new Map(stops.map((s) => [s.title.toLowerCase(), s])), [stops]);
  const isAdded = (a: Attraction) => byTitle.has(a.name.slice(0, 160).toLowerCase());
  const toggle = (a: Attraction) => {
    const existing = byTitle.get(a.name.slice(0, 160).toLowerCase());
    if (existing) getData().remove('stops', existing.id);
    else if (trip) addAttractionToTrip(a, trip.id, null, trip.destination_name);
  };

  if (!trip || !trip.destination_name || trip.destination_lat == null) {
    return (
      <Screen>
        <Empty title="Escolha o destino" text="Edite a viagem e escolha o destino numa das sugestões para ver o que conhecer lá." />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'O que conhecer' }} />
      <View style={{ gap: 4 }}>
        <Txt weight="bold" size={24} style={{ letterSpacing: -0.4 }}>
          {trip.destination_name}
        </Txt>
        <Muted style={{ fontSize: 14 }}>
          Toque para pôr no roteiro como &quot;sem dia&quot;; depois é só escolher o dia.
          {price ? ` Diária média de hostel: ${formatMoney(price.dorm_brl).replace(',00', '')} (quarto compartilhado).` : ''}
        </Muted>
      </View>
      <IdeasList ideas={ideas} loading={loading} error={error} isAdded={isAdded} onToggle={toggle} />
      <Muted style={{ fontSize: 12, marginTop: 8 }}>Fotos e textos: Wikipédia, Wikimedia Commons e OpenStreetMap.</Muted>
    </Screen>
  );
}
