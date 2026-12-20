import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button, Field, Row, Screen } from '@/components/ui';
import { formatDate, maskDate, parseDate } from '@/lib/format';
import { createTrip, updateTrip, useTrip } from '@/store/actions';
import { useData } from '@/store/data';

/** Criar (sem id) ou editar (com id) uma viagem. */
export default function NewTripScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const trip = useTrip(id);
  const savedName = useData((s) => s.myName);

  const [name, setName] = useState(trip?.name ?? '');
  const [start, setStart] = useState(formatDate(trip?.start_date));
  const [end, setEnd] = useState(formatDate(trip?.end_date));
  const [myName, setMyName] = useState(savedName);

  const save = () => {
    if (!name.trim()) return Alert.alert('Dê um nome', 'Ex.: Mochilão Rio → Salvador');
    const startIso = parseDate(start);
    const endIso = parseDate(end);
    if (startIso === undefined || endIso === undefined) return Alert.alert('Data inválida', 'Use o formato dd/mm/aaaa.');
    if (startIso && endIso && endIso < startIso) return Alert.alert('Datas trocadas', 'A volta está antes da ida.');

    if (trip) {
      updateTrip(trip, { name: name.trim(), start_date: startIso, end_date: endIso });
      router.back();
    } else {
      const created = createTrip({ name, start_date: startIso, end_date: endIso, myName });
      router.replace({ pathname: '/trip/[id]', params: { id: created.id } });
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: trip ? 'Editar viagem' : 'Nova viagem' }} />
      <Field label="Nome da viagem" value={name} onChangeText={setName} placeholder="Mochilão Rio → Salvador" autoFocus={!trip} />
      <Row>
        <Field
          label="Ida"
          value={start}
          onChangeText={(t) => setStart(maskDate(t))}
          placeholder="dd/mm/aaaa"
          keyboardType="number-pad"
          containerStyle={{ flex: 1 }}
        />
        <Field
          label="Volta"
          value={end}
          onChangeText={(t) => setEnd(maskDate(t))}
          placeholder="dd/mm/aaaa"
          keyboardType="number-pad"
          containerStyle={{ flex: 1 }}
        />
      </Row>
      {!trip && <Field label="Seu nome no grupo" value={myName} onChangeText={setMyName} placeholder="Como a galera te chama" />}
      <Button title={trip ? 'Salvar' : 'Criar viagem'} icon="checkmark" onPress={save} />
    </Screen>
  );
}
