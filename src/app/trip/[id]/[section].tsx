import { Stack, useLocalSearchParams } from 'expo-router';

import { Empty, Muted, Screen } from '@/components/ui';
import { CarteiraTab } from '@/features/trip/CarteiraTab';
import { DiarioTab } from '@/features/trip/DiarioTab';
import { GastosTab } from '@/features/trip/GastosTab';
import { GrupoTab } from '@/features/trip/GrupoTab';
import { MochilaTab } from '@/features/trip/MochilaTab';
import { RotaTab } from '@/features/trip/RotaTab';
import { RoteiroTab } from '@/features/trip/RoteiroTab';
import { VotacaoTab } from '@/features/trip/VotacaoTab';
import type { Section } from '@/lib/types';
import { useTrip } from '@/store/actions';

const TITLES: Record<Section, string> = {
  rota: 'Rota',
  roteiro: 'Roteiro',
  gastos: 'Gastos',
  diario: 'Diário',
  votacao: 'Votação',
  carteira: 'Carteira',
  mochila: 'Mochila',
  grupo: 'Grupo',
};

/** Cada parte da viagem abre na sua própria tela, com o nome da viagem embaixo do título. */
export default function TripSection() {
  const { id, section } = useLocalSearchParams<{ id: string; section: Section }>();
  const trip = useTrip(id);

  if (!trip || !(section in TITLES)) {
    return (
      <Screen>
        <Empty title="Não encontrado" text="Volte e abra a viagem de novo." />
      </Screen>
    );
  }

  return (
    <Screen style={{ paddingTop: 6 }}>
      <Stack.Screen options={{ title: TITLES[section] }} />
      <Muted style={{ fontSize: 13, marginTop: -4 }}>{trip.name}</Muted>
      {section === 'rota' && <RotaTab trip={trip} />}
      {section === 'roteiro' && <RoteiroTab trip={trip} />}
      {section === 'gastos' && <GastosTab trip={trip} />}
      {section === 'diario' && <DiarioTab trip={trip} />}
      {section === 'votacao' && <VotacaoTab trip={trip} />}
      {section === 'carteira' && <CarteiraTab trip={trip} />}
      {section === 'mochila' && <MochilaTab trip={trip} />}
      {section === 'grupo' && <GrupoTab trip={trip} />}
    </Screen>
  );
}
