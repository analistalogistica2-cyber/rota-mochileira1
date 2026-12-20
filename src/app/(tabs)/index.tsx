import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SyncBadge } from '@/components/SyncBadge';
import { colors } from '@/components/theme';
import { TripTicket } from '@/components/TripTicket';
import { Button, H1, Muted, Row, Screen, SectionHeader, Txt } from '@/components/ui';
import { tripStatus } from '@/lib/format';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { Stop, Trip } from '@/lib/types';
import { useTrips } from '@/store/actions';
import { useData } from '@/store/data';

export default function TripsScreen() {
  const insets = useSafeAreaInsets();
  const trips = useTrips();
  const members = useData((s) => s.rows.trip_members);
  const expenses = useData((s) => s.rows.expenses);
  const stops = useData((s) => s.rows.stops);

  const info = useMemo(() => {
    const map = new Map<string, { passengers: number; total: number; stops: Stop[] }>();
    for (const t of trips) map.set(t.id, { passengers: 0, total: 0, stops: [] });
    for (const m of Object.values(members)) {
      const i = map.get(m.trip_id);
      if (i) i.passengers += 1;
    }
    for (const e of Object.values(expenses)) {
      const i = map.get(e.trip_id);
      if (i) i.total += Number(e.amount);
    }
    for (const s of Object.values(stops)) map.get(s.trip_id)?.stops.push(s);
    for (const i of map.values()) i.stops.sort((a, b) => a.position - b.position);
    return map;
  }, [trips, members, expenses, stops]);

  // a passagem em destaque: a viagem em andamento ou a próxima a sair
  const featured = useMemo(() => {
    const now = trips.find((t) => tripStatus(t.start_date, t.end_date).kind === 'now');
    if (now) return now;
    return trips
      .filter((t) => tripStatus(t.start_date, t.end_date).kind === 'soon')
      .sort((a, b) => (a.start_date ?? '').localeCompare(b.start_date ?? ''))[0];
  }, [trips]);
  const others = trips.filter((t) => t.id !== featured?.id);

  const ticket = (t: Trip, big?: boolean) => {
    const i = info.get(t.id);
    return (
      <TripTicket
        key={t.id}
        big={big}
        trip={t}
        stops={i?.stops ?? []}
        passengers={i?.passengers ?? 0}
        total={i?.total ?? 0}
        onPress={() => router.push({ pathname: '/trip/[id]', params: { id: t.id } })}
      />
    );
  };

  return (
    <Screen style={{ paddingTop: insets.top + 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt weight="sign" size={17} style={{ letterSpacing: 1.5 }}>
          ROTA MOCHILEIRA
        </Txt>
        <SyncBadge />
      </Row>

      {trips.length === 0 ? (
        <View style={{ gap: 14, marginTop: 28 }}>
          <H1 size={56}>Nenhuma{'\n'}passagem{'\n'}ainda</H1>
          <Muted style={{ fontSize: 16, lineHeight: 23, maxWidth: 330 }}>
            Crie a viagem e chame a galera. Aqui fica o roteiro, quem pagou o quê e o que falta na mochila. Funciona sem sinal na estrada.
          </Muted>
          <Button title="Criar viagem" icon="add" onPress={() => router.push('/new-trip')} style={{ marginTop: 10 }} />
          {isSupabaseConfigured && <Button title="Entrar com código de convite" variant="ghost" onPress={() => router.push('/join-trip')} />}
        </View>
      ) : (
        <>
          <View style={{ marginTop: 18, gap: 12 }}>
            <H1>{featured ? (tripStatus(featured.start_date, featured.end_date).kind === 'now' ? 'Na estrada' : 'Próxima partida') : 'Suas passagens'}</H1>
            {featured ? ticket(featured, true) : others.map((t) => ticket(t))}
          </View>

          <Row style={{ gap: 10, marginTop: 6 }}>
            <Button title="Nova viagem" icon="add" onPress={() => router.push('/new-trip')} style={{ flex: 1 }} />
            {isSupabaseConfigured && <Button title="Tenho código" variant="ghost" onPress={() => router.push('/join-trip')} style={{ flex: 1 }} />}
          </Row>

          {featured && others.length > 0 && (
            <>
              <SectionHeader title="Outras passagens" />
              <View style={{ gap: 12 }}>{others.map((t) => ticket(t))}</View>
            </>
          )}
          <Txt size={12} color={colors.muted} style={{ marginTop: 8 }}>
            Toque numa passagem para abrir o roteiro, os gastos e a mochila.
          </Txt>
        </>
      )}
    </Screen>
  );
}
