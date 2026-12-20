import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button, Card, Chip, ChipRow, Empty, Field, Label, Muted, Screen } from '@/components/ui';
import { isSupabaseConfigured } from '@/lib/supabase';
import { fetchOpenMembers, joinTrip } from '@/store/actions';
import { useData } from '@/store/data';
import { useStatus } from '@/store/status';

export default function JoinTripScreen() {
  const session = useStatus((s) => s.session);
  const online = useStatus((s) => s.online);
  const savedName = useData((s) => s.myName);

  const [code, setCode] = useState('');
  const [name, setName] = useState(savedName);
  const [open, setOpen] = useState<{ id: string; name: string; trip_name: string }[] | null>(null);
  const [claim, setClaim] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isSupabaseConfigured) {
    return (
      <Screen>
        <Empty icon="cloud-offline-outline" title="Modo local" text="Configure o Supabase (arquivo .env) para viajar em grupo." />
      </Screen>
    );
  }

  if (!session) {
    return (
      <Screen>
        <Empty icon="log-in-outline" title="Entre na sua conta" text="Para entrar numa viagem do grupo você precisa de uma conta (é rapidinho).">
          <Button title="Entrar / criar conta" icon="log-in" onPress={() => router.push('/login')} />
        </Empty>
      </Screen>
    );
  }

  const check = async () => {
    if (code.trim().length < 4) return Alert.alert('Código', 'Digite o código que te mandaram.');
    setLoading(true);
    try {
      const list = await fetchOpenMembers(code);
      setOpen(list);
    } catch (e) {
      Alert.alert('Ops', e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const join = async () => {
    if (!claim && !name.trim()) return Alert.alert('Seu nome', 'Diga como o grupo te chama.');
    setLoading(true);
    try {
      const tripId = await joinTrip(code, name, claim);
      router.replace({ pathname: '/trip/[id]', params: { id: tripId } });
    } catch (e) {
      Alert.alert('Não deu para entrar', e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      {!online && <Muted>Você está offline. Entrar numa viagem precisa de internet.</Muted>}
      <Field
        label="Código de convite"
        value={code}
        onChangeText={(t) => {
          setCode(t.toUpperCase().replace(/\s/g, ''));
          setOpen(null);
          setClaim(null);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="EX.: K7Q2MD"
        maxLength={10}
      />

      {open === null ? (
        <Button title="Continuar" icon="arrow-forward" loading={loading} onPress={check} disabled={!online} />
      ) : (
        <>
          {open.length > 0 && (
            <Card>
              <Label>Você já está na lista de &quot;{open[0].trip_name}&quot;?</Label>
              <Muted>Toque no seu nome para assumir os gastos já lançados para você.</Muted>
              <ChipRow>
                {open.map((m) => (
                  <Chip key={m.id} label={m.name} selected={claim === m.id} onPress={() => setClaim(claim === m.id ? null : m.id)} />
                ))}
              </ChipRow>
            </Card>
          )}
          {!claim && <Field label="Seu nome no grupo" value={name} onChangeText={setName} placeholder="Como a galera te chama" />}
          <Button title="Entrar na viagem" icon="enter" loading={loading} onPress={join} disabled={!online} />
        </>
      )}
    </Screen>
  );
}
