import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/components/theme';
import { Button, Empty, Muted, Row, Stamp, tap, Txt } from '@/components/ui';
import type { Poll, PollVote, Trip } from '@/lib/types';
import { closePoll, deletePoll, findMe, useMembers, usePolls, useVotes, vote } from '@/store/actions';

export function VotacaoTab({ trip }: { trip: Trip }) {
  const polls = usePolls(trip.id);
  const votes = useVotes(trip.id);
  const members = useMembers(trip.id);
  const me = findMe(members);

  const create = () => router.push({ pathname: '/poll-form', params: { tripId: trip.id } });

  if (polls.length === 0) {
    return (
      <Empty title="Nenhuma votação" text="Na dúvida entre duas praias, dois hostels ou o horário do busão? Abre uma votação e a galera decide pelo celular.">
        <Button title="Abrir votação" icon="add" onPress={create} />
      </Empty>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      <Button title="Abrir votação" icon="add" onPress={create} />
      {polls.map((p) => (
        <PollCard
          key={p.id}
          poll={p}
          votes={votes.filter((v) => v.poll_id === p.id)}
          total={members.length}
          myMemberId={me?.id ?? null}
          nameOf={(id) => members.find((m) => m.id === id)?.name ?? '?'}
        />
      ))}
    </View>
  );
}

function PollCard({
  poll,
  votes,
  total,
  myMemberId,
  nameOf,
}: {
  poll: Poll;
  votes: PollVote[];
  total: number;
  myMemberId: string | null;
  nameOf: (id: string) => string;
}) {
  const counts = new Map<string, number>();
  for (const v of votes) counts.set(v.option_id, (counts.get(v.option_id) ?? 0) + 1);
  const max = Math.max(0, ...counts.values());
  const mine = votes.find((v) => v.member_id === myMemberId)?.option_id;
  const winners = poll.closed && max > 0 ? poll.options.filter((o) => counts.get(o.id) === max).map((o) => o.id) : [];

  const more = () =>
    Alert.alert(poll.question, undefined, [
      ...(!poll.closed ? [{ text: 'Encerrar votação', onPress: () => closePoll(poll) }] : []),
      {
        text: 'Apagar votação',
        style: 'destructive' as const,
        onPress: () =>
          Alert.alert('Apagar votação?', 'Os votos de todo mundo somem junto.', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Apagar', style: 'destructive', onPress: () => deletePoll(poll) },
          ]),
      },
      { text: 'Cancelar', style: 'cancel' as const },
    ]);

  return (
    <View style={[styles.card, poll.closed && { borderStyle: 'dashed' }]}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Txt weight="bold" size={17} style={{ flex: 1 }}>
          {poll.question}
        </Txt>
        <Pressable onPress={more} hitSlop={10} accessibilityLabel="Opções da votação">
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.inkSoft} />
        </Pressable>
      </Row>
      {poll.closed && <Stamp text="Encerrada" rotate={-3} />}

      <View style={{ gap: 8, marginTop: 4 }}>
        {poll.options.map((o) => {
          const n = counts.get(o.id) ?? 0;
          const pct = votes.length ? n / votes.length : 0;
          const isMine = mine === o.id;
          const won = winners.includes(o.id);
          return (
            <Pressable
              key={o.id}
              disabled={poll.closed || !myMemberId}
              onPress={() => {
                tap();
                if (myMemberId) vote(poll, myMemberId, o.id);
              }}
              style={[styles.option, isMine && { borderColor: colors.accent, borderWidth: 2 }]}>
              <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: won || isMine ? colors.accentSoft : colors.paperDeep }]} />
              <Row style={{ justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 11 }}>
                <Row style={{ gap: 8, flex: 1 }}>
                  {isMine && <Ionicons name="checkmark-circle" size={18} color={colors.accent} />}
                  <Txt weight={isMine || won ? 'bold' : 'medium'} size={15} style={{ flex: 1 }}>
                    {o.text}
                  </Txt>
                </Row>
                <Txt weight="sign" size={18}>
                  {n}
                </Txt>
              </Row>
            </Pressable>
          );
        })}
      </View>

      <Muted style={{ fontSize: 12.5 }}>
        {votes.length} de {total} {total === 1 ? 'pessoa votou' : 'pessoas votaram'}
        {!poll.closed && myMemberId ? '. Toque numa opção para votar; toque de novo para tirar o voto.' : ''}
        {votes.length > 0 ? `\n${votes.map((v) => `${nameOf(v.member_id)}: ${poll.options.find((o) => o.id === v.option_id)?.text ?? '?'}`).join('; ')}` : ''}
      </Muted>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, padding: 16, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.white },
  option: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.white },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
});
