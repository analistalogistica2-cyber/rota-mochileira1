import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/components/theme';
import { TripCard } from '@/components/TripCard';
import { Empty, IconButton, Muted, Row, Screen, tap, Txt, type IconName } from '@/components/ui';
import { computeBalances } from '@/lib/balances';
import { formatMoney, shortDate, todayIso } from '@/lib/format';
import { routeSummary, totalNights } from '@/lib/legs';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { Section } from '@/lib/types';
import {
  findMe,
  isTripOwner,
  regenerateInviteCode,
  useDocuments,
  useExpenses,
  useJournal,
  useLegs,
  useMembers,
  usePacking,
  usePolls,
  useStops,
  useTrip,
  useVotes,
} from '@/store/actions';
import { getData } from '@/store/data';
import { useStatus } from '@/store/status';

/** Painel da viagem: o cartão da viagem em cima e, embaixo, uma linha para cada parte da viagem. */
export default function TripHub() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const trip = useTrip(id);
  const members = useMembers(id);
  const expenses = useExpenses(id);
  const stops = useStops(id);
  const legs = useLegs(id);
  const packing = usePacking(id);
  const journal = useJournal(id);
  const polls = usePolls(id);
  const votes = useVotes(id);
  const docs = useDocuments(id);
  const session = useStatus((s) => s.session);
  const online = useStatus((s) => s.online);
  const [renewing, setRenewing] = useState(false);

  if (!trip) {
    return (
      <Screen>
        <Empty title="Viagem não encontrada" text="Ela pode ter sido apagada por outra pessoa do grupo." />
      </Screen>
    );
  }

  const me = findMe(members);
  const isOwner = isTripOwner(trip);
  // só dá para trocar o código de uma viagem que já está na conta (sincronizada) e com internet
  const canRenewCode = isSupabaseConfigured && !!session && trip.owner_id != null && isOwner;
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const money = (v: number) => formatMoney(v, trip.currency).replace(',00', '');
  const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  // resumos de cada linha
  const today = todayIso();
  const dated = stops.filter((s) => s.date).sort((a, b) => (a.date as string).localeCompare(b.date as string) || (a.time ?? '99').localeCompare(b.time ?? '99'));
  const undated = stops.length - dated.length;
  const nextStop = dated.find((s) => !s.done && (s.date as string) >= today) ?? dated.find((s) => !s.done);
  const myBalance = me ? computeBalances(members, expenses).find((b) => b.memberId === me.id)?.net ?? 0 : 0;
  const openPolls = polls.filter((p) => !p.closed);
  const pendingVote = me ? openPolls.filter((p) => !votes.some((v) => v.poll_id === p.id && v.member_id === me.id)).length : 0;
  const photos = journal.reduce((n, j) => n + j.photos.length, 0);
  const packed = packing.filter((p) => p.checked).length;
  const tickets = docs.filter((d) => d.kind === 'passagem').length;

  const rows: { section: Section; title: string; icon: IconName; summary: string; alert?: string }[] = [
    {
      section: 'rota',
      title: 'Rota',
      icon: 'git-commit-outline',
      summary: legs.length === 0 ? 'Cidades e noites em cada uma' : `${pl(totalNights(legs), 'noite', 'noites')}: ${routeSummary(legs)}`,
    },
    {
      section: 'roteiro',
      title: 'Roteiro',
      icon: 'map-outline',
      summary:
        stops.length === 0
          ? 'Nenhuma parada ainda'
          : nextStop
            ? `Próxima: ${nextStop.title}, ${shortDate(nextStop.date)}${nextStop.time ? ` às ${nextStop.time}` : ''}`
            : undated
              ? `${pl(undated, 'lugar salvo', 'lugares salvos')} sem dia`
              : `${stops.length} paradas, todas feitas`,
    },
    {
      section: 'gastos',
      title: 'Gastos',
      icon: 'wallet-outline',
      summary:
        expenses.length === 0
          ? trip.budget_total || trip.budget_daily
            ? 'Orçamento definido, nada lançado'
            : 'Nada lançado ainda'
          : `${money(total)} no total${me ? (myBalance > 0.004 ? `. Você recebe ${money(myBalance)}` : myBalance < -0.004 ? `. Você deve ${money(-myBalance)}` : '. Você está quite') : ''}`,
    },
    {
      section: 'votacao',
      title: 'Votação',
      icon: 'hand-left-outline',
      summary: polls.length === 0 ? 'Nenhuma votação' : openPolls.length === 0 ? pl(polls.length, 'encerrada', 'encerradas') : pl(openPolls.length, 'aberta', 'abertas'),
      alert: pendingVote > 0 ? (pendingVote === 1 ? 'Falta o seu voto' : `Falta o seu voto em ${pendingVote}`) : undefined,
    },
    {
      section: 'diario',
      title: 'Diário',
      icon: 'book-outline',
      summary: journal.length === 0 ? 'Em branco' : `${pl(journal.length, 'registro', 'registros')}, ${pl(photos, 'foto', 'fotos')}`,
    },
    {
      section: 'carteira',
      title: 'Carteira',
      icon: 'documents-outline',
      summary: docs.length === 0 ? 'Passagens, reservas e documentos' : `${pl(docs.length, 'guardado', 'guardados')}${tickets ? `, ${pl(tickets, 'passagem', 'passagens')}` : ''}`,
    },
    {
      section: 'mochila',
      title: 'Mochila',
      icon: 'bag-handle-outline',
      summary: packing.length === 0 ? 'Lista vazia' : `${packed} de ${packing.length} itens`,
    },
    {
      section: 'grupo',
      title: 'Grupo',
      icon: 'people-outline',
      summary: members.map((m) => m.name).join(', ') || 'Só você',
    },
  ];

  const share = () => {
    tap();
    Share.share({ message: `Bora pro mochilão "${trip.name}"! Baixe o Rota Mochileira e entre com o código ${trip.invite_code}` });
  };

  const askNewCode = () => {
    if (!online) return Alert.alert('Sem internet', 'Trocar o código precisa de internet.');
    Alert.alert(
      'Gerar código novo?',
      `O código ${trip.invite_code} para de funcionar. Quem já está no grupo continua. Use se o código vazou ou foi para a pessoa errada.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Gerar novo',
          onPress: async () => {
            setRenewing(true);
            try {
              const code = await regenerateInviteCode(trip.id);
              Alert.alert('Código novo', `Agora o código é ${code}.`);
            } catch (e) {
              Alert.alert('Não deu', e instanceof Error ? e.message : String(e));
            } finally {
              setRenewing(false);
            }
          },
        },
      ],
    );
  };

  const askDelete = () =>
    Alert.alert('Apagar viagem?', `"${trip.name}" e tudo dentro dela (roteiro, gastos, diário, fotos) será apagado para todo o grupo.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          getData().deleteTrip(trip.id);
          router.back();
        },
      },
    ]);

  const askLeave = () =>
    Alert.alert('Sair da viagem?', `Você deixa de ver "${trip.name}" neste celular. O grupo continua com tudo.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: () => {
          getData().leaveTrip(trip.id, me?.id ?? null);
          router.back();
        },
      },
    ]);

  return (
    <Screen style={{ paddingTop: 4 }}>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => (
            <Row style={{ gap: 4 }}>
              <IconButton icon="create-outline" label="Editar viagem" color={colors.ink} onPress={() => router.push({ pathname: '/new-trip', params: { id: trip.id } })} />
              {isOwner ? (
                <IconButton icon="trash-outline" label="Apagar viagem" color={colors.stamp} onPress={askDelete} />
              ) : (
                <IconButton icon="exit-outline" label="Sair da viagem" color={colors.stamp} onPress={askLeave} />
              )}
            </Row>
          ),
        }}
      />

      <TripCard trip={trip} stops={stops} passengers={members.length} total={total} big />

      {isSupabaseConfigured && (
        <Pressable onPress={share} style={({ pressed }) => [styles.invite, pressed && { backgroundColor: colors.paperDeep }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Muted style={{ fontSize: 13 }}>Código para a galera entrar</Muted>
            <Txt weight="bold" size={24} style={{ letterSpacing: 3 }}>
              {trip.invite_code}
            </Txt>
          </View>
          <Row style={{ gap: 6 }}>
            <Ionicons name="share-outline" size={18} color={colors.accent} />
            <Txt weight="bold" size={14.5} color={colors.accent}>
              Convidar
            </Txt>
          </Row>
        </Pressable>
      )}
      {canRenewCode && (
        <Pressable onPress={askNewCode} disabled={renewing} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -4 }}>
          {renewing ? <ActivityIndicator size="small" color={colors.ink} /> : <Ionicons name="refresh" size={14} color={colors.muted} />}
          <Txt size={13} color={colors.accent}>Gerar código novo</Txt>
        </Pressable>
      )}

      <View style={styles.list}>
        {rows.map((r) => (
          <Pressable
            key={r.section}
            onPress={() => {
              tap();
              router.push({ pathname: '/trip/[id]/[section]', params: { id: trip.id, section: r.section } });
            }}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.paperDeep }]}>
            <View style={styles.icon}>
              <Ionicons name={r.icon} size={20} color={colors.accentDeep} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Txt weight="semibold" size={16.5}>
                {r.title}
              </Txt>
              <Muted style={{ fontSize: 13.5 }} numberOfLines={1}>
                {r.summary}
              </Muted>
              {r.alert && (
                <Txt weight="semibold" size={13} color={colors.stamp}>
                  {r.alert}
                </Txt>
              )}
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.paperDeep,
  },
  list: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', marginTop: 4, backgroundColor: colors.white },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
});
