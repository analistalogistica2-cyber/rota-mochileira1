import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SyncBadge } from '@/components/SyncBadge';
import { colors } from '@/components/theme';
import { Badge, Button, Field, Figure, H1, Muted, Row, Screen, SectionHeader, Txt } from '@/components/ui';
import { formatMoney } from '@/lib/format';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { syncNow } from '@/lib/sync';
import { useData } from '@/store/data';
import { useStatus } from '@/store/status';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const myName = useData((s) => s.myName);
  const setMyName = useData((s) => s.setMyName);
  const pending = useData((s) => s.outbox.length);
  const lastSyncAt = useData((s) => s.lastSyncAt);
  const rows = useData((s) => s.rows);
  const session = useStatus((s) => s.session);
  const syncing = useStatus((s) => s.syncing);
  const online = useStatus((s) => s.online);
  const lastError = useStatus((s) => s.lastError);
  const [name, setName] = useState(myName);

  const stats = useMemo(() => {
    const cities = new Set(
      Object.values(rows.stops)
        .map((s) => (s.city ?? '').split(/[-,]/)[0].trim().toLowerCase())
        .filter(Boolean),
    );
    const total = Object.values(rows.expenses).reduce((s, e) => s + Number(e.amount), 0);
    return { trips: Object.keys(rows.trips).length, cities: [...cities], total };
  }, [rows]);

  const logout = () => {
    const warn = pending > 0 ? `\n\n${pending} alteração(ões) ainda não foram enviadas e vão se perder.` : '';
    Alert.alert('Sair da conta?', `Os dados saem deste celular, mas continuam na sua conta.${warn}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          await supabase?.auth.signOut();
          useData.getState().clearAll();
        },
      },
    ]);
  };

  return (
    <Screen style={{ paddingTop: insets.top + 10 }}>
      <H1 size={40} style={{ marginTop: 8 }}>
        {myName || 'Mochileiro'}
      </H1>
      <Muted>{session?.user.email ?? 'Sem conta. Tudo fica salvo neste celular.'}</Muted>

      <View style={styles.board}>
        <Figure value={String(stats.trips)} label={stats.trips === 1 ? 'viagem' : 'viagens'} size={30} />
        <Figure value={String(stats.cities.length)} label={stats.cities.length === 1 ? 'cidade' : 'cidades'} size={30} />
        <Figure value={formatMoney(stats.total).replace(',00', '')} label="gastos" size={30} />
      </View>

      {stats.cities.length > 0 && (
        <>
          <SectionHeader title="Cidades por onde passou" />
          <View style={styles.stamps}>
            {stats.cities.slice(0, 12).map((c) => (
              <Badge key={c} icon="location-outline" text={c.replace(/(^|\s)(\p{L})/gu, (m) => m.toUpperCase()).replace(/\bDe\b/g, 'de')} color={colors.accentDeep} bg={colors.accentSoft} />
            ))}
          </View>
        </>
      )}

      <SectionHeader title="Seu nome" />
      <Field label="Como a galera te chama" value={name} onChangeText={setName} onBlur={() => setMyName(name.trim())} placeholder="Seu nome" />

      <SectionHeader title="Conta" />
      <SyncBadge />
      {!isSupabaseConfigured ? (
        <Muted>Sem servidor configurado: o app funciona só neste celular.</Muted>
      ) : session ? (
        <>
          <Muted>
            {lastSyncAt ? `Última sincronização em ${new Date(lastSyncAt).toLocaleString('pt-BR')}.` : 'Ainda não sincronizou.'}
            {!online ? ' Sem sinal agora: o que você mudar é enviado quando a conexão voltar.' : ''}
          </Muted>
          {lastError && <Txt size={12.5} color={colors.stamp}>Erro na última tentativa: {lastError}</Txt>}
          <Row style={{ gap: 10 }}>
            <Button title="Sincronizar agora" variant="ghost" loading={syncing} onPress={() => syncNow()} style={{ flex: 1 }} />
            <Button title="Sair" variant="danger" onPress={logout} style={{ flex: 0.6 }} />
          </Row>
        </>
      ) : (
        <>
          <Muted>Com conta, suas viagens ficam guardadas na nuvem e a galera vê o mesmo roteiro e os mesmos gastos.</Muted>
          <Button title="Entrar ou criar conta" onPress={() => router.push('/login')} />
        </>
      )}

      <SectionHeader title="Sem sinal na estrada" />
      <View style={{ gap: 12 }}>
        <Tip text="Roteiro, gastos e mochila funcionam offline. O que mudar é enviado sozinho quando o sinal voltar." />
        <Tip text="Antes de ir para lugar sem sinal, baixe a região no app de mapas do celular. O botão Como chegar abre direto lá." />
        <Tip text="A última busca de hostels fica guardada no mapa para consultar sem internet." />
      </View>

      <SectionHeader title="Algo não funciona?" />
      <Button title="Testar mapa e buscas" icon="pulse-outline" variant="ghost" onPress={() => router.push('/diagnostico')} />
    </Screen>
  );
}

function Tip({ text }: { text: string }) {
  return (
    <Row style={{ alignItems: 'stretch', gap: 12 }}>
      <View style={{ width: 3, borderRadius: 3, backgroundColor: colors.accent }} />
      <Txt size={14.5} color={colors.inkSoft} style={{ flex: 1, lineHeight: 21 }}>
        {text}
      </Txt>
    </Row>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 2, borderBottomWidth: 2, borderColor: colors.line, paddingVertical: 14, marginTop: 6 },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingVertical: 6 },
});
