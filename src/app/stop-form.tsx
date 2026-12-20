import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { Button, Card, Field, Muted, Row, Screen } from '@/components/ui';
import { formatDate, maskDate, parseDate } from '@/lib/format';
import { newId } from '@/lib/ids';
import { cityFromCoords, coordsFromText, getMyLocation, type Coords } from '@/lib/location';
import { saveStop } from '@/store/actions';
import { getData, useData } from '@/store/data';

export default function StopFormScreen() {
  const params = useLocalSearchParams<{ tripId: string; id?: string; lat?: string; lng?: string }>();
  const stop = useData((s) => (params.id ? s.rows.stops[params.id] : undefined));

  const initialCoords: Coords | null =
    stop?.lat != null && stop.lng != null
      ? { latitude: stop.lat, longitude: stop.lng }
      : params.lat && params.lng
        ? { latitude: Number(params.lat), longitude: Number(params.lng) }
        : null;

  const [title, setTitle] = useState(stop?.title ?? '');
  const [city, setCity] = useState(stop?.city ?? '');
  const [date, setDate] = useState(formatDate(stop?.date));
  const [notes, setNotes] = useState(stop?.notes ?? '');
  const [coords, setCoords] = useState<Coords | null>(initialCoords);
  const [busy, setBusy] = useState(false);

  // marcou no mapa: tenta descobrir a cidade
  useEffect(() => {
    if (!stop && initialCoords && !city) {
      cityFromCoords(initialCoords).then((c) => c && setCity((prev) => prev || c));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const useMine = async () => {
    setBusy(true);
    const c = await getMyLocation();
    setBusy(false);
    if (!c) return;
    setCoords(c);
    if (!city) {
      const name = await cityFromCoords(c);
      if (name) setCity(name);
    }
  };

  const findByName = async () => {
    const q = [title, city].filter(Boolean).join(', ');
    if (!q) return Alert.alert('Busca', 'Preencha o nome ou a cidade primeiro.');
    setBusy(true);
    const c = await coordsFromText(q);
    setBusy(false);
    if (c) setCoords(c);
    else Alert.alert('Não achei', 'Sem internet ou endereço não encontrado. Você pode marcar segurando o dedo no mapa.');
  };

  const save = () => {
    if (!title.trim()) return Alert.alert('Nome', 'Ex.: Chapada Diamantina, Hostel do Zé, Praia do Forte');
    const iso = parseDate(date);
    if (iso === undefined) return Alert.alert('Data inválida', 'Use dd/mm/aaaa.');
    saveStop({
      id: stop?.id ?? newId(),
      trip_id: params.tripId,
      title: title.trim(),
      city: city.trim() || null,
      date: iso,
      notes: notes.trim() || null,
      lat: coords?.latitude ?? null,
      lng: coords?.longitude ?? null,
    });
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: stop ? 'Editar parada' : 'Nova parada' }} />
      <Field label="O quê / onde" value={title} onChangeText={setTitle} placeholder="Ex.: Morro de São Paulo" autoFocus={!stop} />
      <Field label="Cidade" value={city} onChangeText={setCity} placeholder="Ex.: Cairu - BA" />
      <Field label="Data" value={date} onChangeText={(t) => setDate(maskDate(t))} placeholder="dd/mm/aaaa" keyboardType="number-pad" />
      <Field label="Anotações" value={notes} onChangeText={setNotes} placeholder="Como chegar, preço do busão, dicas…" multiline maxLength={3000} />

      <Card>
        <Muted>
          {coords ? `📍 No mapa: ${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}` : 'Sem posição no mapa ainda.'}
        </Muted>
        <Row>
          <Button title="Minha localização" icon="locate" variant="ghost" onPress={useMine} loading={busy} style={{ flex: 1 }} />
          <Button title="Buscar pelo nome" icon="search" variant="ghost" onPress={findByName} disabled={busy} style={{ flex: 1 }} />
        </Row>
        {coords && <Button title="Tirar do mapa" variant="ghost" onPress={() => setCoords(null)} />}
      </Card>

      <Button title="Salvar" icon="checkmark" onPress={save} />
      {stop && (
        <Button
          title="Remover parada"
          variant="danger"
          icon="trash-outline"
          onPress={() => {
            getData().remove('stops', stop.id);
            router.back();
          }}
        />
      )}
    </Screen>
  );
}
