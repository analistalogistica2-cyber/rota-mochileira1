import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { colors } from '@/components/theme';
import { Button, Card, Chip, ChipRow, Field, type IconName, Label, Muted, Row, Screen } from '@/components/ui';
import { formatDate, maskDate, parseDate } from '@/lib/format';
import { dayLabel, groupByDay, maskTime, parseTime, STOP_KINDS } from '@/lib/stops';
import type { StopKind } from '@/lib/types';
import { newId } from '@/lib/ids';
import { cityFromCoords, coordsFromText, getMyLocation, type Coords } from '@/lib/location';
import { saveStop, useTrip } from '@/store/actions';
import { getData, useData } from '@/store/data';

export default function StopFormScreen() {
  const params = useLocalSearchParams<{ tripId: string; id?: string; lat?: string; lng?: string; date?: string }>();
  const stop = useData((s) => (params.id ? s.rows.stops[params.id] : undefined));
  const trip = useTrip(params.tripId);
  // dias da viagem para escolher com um toque (sem data de ida, fica o campo de data)
  const tripDaysList = trip?.start_date ? groupByDay(trip, []).filter((d) => d.date && d.number) : [];

  const initialCoords: Coords | null =
    stop?.lat != null && stop.lng != null
      ? { latitude: stop.lat, longitude: stop.lng }
      : params.lat && params.lng
        ? { latitude: Number(params.lat), longitude: Number(params.lng) }
        : null;

  const [title, setTitle] = useState(stop?.title ?? '');
  const [city, setCity] = useState(stop?.city ?? '');
  const [date, setDate] = useState(formatDate(stop?.date ?? (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : null)));
  const [time, setTime] = useState(stop?.time ?? '');
  const [kind, setKind] = useState<StopKind>(stop?.kind ?? 'passeio');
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
    const hhmm = parseTime(time);
    if (hhmm === undefined) return Alert.alert('Horário inválido', 'Use horas e minutos, ex.: 9:30 ou 14h.');
    saveStop({
      id: stop?.id ?? newId(),
      trip_id: params.tripId,
      title: title.trim(),
      city: city.trim() || null,
      date: iso,
      time: hhmm,
      kind,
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
      <View style={{ gap: 8 }}>
        <Label>Tipo</Label>
        <ChipRow>
          {STOP_KINDS.map((k) => (
            <Chip key={k.value} label={k.label} icon={k.icon as IconName} selected={kind === k.value} onPress={() => setKind(k.value)} />
          ))}
        </ChipRow>
      </View>

      {tripDaysList.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Label>Dia</Label>
          <ChipRow>
            <Chip label="Sem dia" selected={!parseDate(date)} onPress={() => setDate('')} />
            {tripDaysList.map((d) => (
              <Chip key={d.date} label={`Dia ${d.number} · ${d.label}`} selected={parseDate(date) === d.date} onPress={() => setDate(formatDate(d.date))} />
            ))}
          </ChipRow>
          {parseDate(date) && !tripDaysList.some((d) => d.date === parseDate(date)) ? (
            <Muted style={{ fontSize: 13, color: colors.inkSoft }}>Data fora da viagem: {dayLabel(parseDate(date) as string)}</Muted>
          ) : null}
        </View>
      ) : (
        <Field label="Data" value={date} onChangeText={(t) => setDate(maskDate(t))} placeholder="dd/mm/aaaa (vazio = sem dia)" keyboardType="number-pad" />
      )}
      <Field
        label="Horário (opcional)"
        value={time}
        onChangeText={(t) => setTime(maskTime(t))}
        placeholder="Ex.: 9:30"
        keyboardType="number-pad"
        maxLength={5}
      />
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
