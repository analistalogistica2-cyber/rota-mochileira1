import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { PhotoButtons, Thumb } from '@/components/Photos';
import { Button, Chip, ChipRow, Field, Label, Muted, Screen } from '@/components/ui';
import { storePhoto } from '@/lib/files';
import { formatDate, maskDate, parseDate, todayIso } from '@/lib/format';
import { newId } from '@/lib/ids';
import { deleteJournal, findMe, saveJournal, useMembers, useStops } from '@/store/actions';
import { useData } from '@/store/data';

type Pic = { key?: string; temp?: string };
const MAX_PHOTOS = 12;

export default function JournalFormScreen() {
  const { tripId, id } = useLocalSearchParams<{ tripId: string; id?: string }>();
  const entry = useData((s) => (id ? s.rows.journal_entries[id] : undefined));
  const members = useMembers(tripId);
  const stops = useStops(tripId);

  const [date, setDate] = useState(formatDate(entry?.date ?? todayIso()));
  const [text, setText] = useState(entry?.text ?? '');
  const [stopId, setStopId] = useState<string | null>(entry?.stop_id ?? null);
  const [pics, setPics] = useState<Pic[]>(() => (entry?.photos ?? []).map((key) => ({ key })));

  const save = () => {
    const iso = parseDate(date);
    if (!iso) return Alert.alert('Data', 'Use o formato dd/mm/aaaa.');
    if (!text.trim() && pics.length === 0) return Alert.alert('Faltou conteúdo', 'Escreva alguma coisa ou coloque uma foto.');
    const photos = pics.map((p) => p.key ?? storePhoto(p.temp as string, tripId));
    saveJournal({
      id: entry?.id ?? newId(),
      trip_id: tripId,
      author_id: entry?.author_id ?? findMe(members)?.id ?? null,
      stop_id: stopId,
      date: iso,
      text: text.trim() || null,
      photos,
    });
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: entry ? 'Editar registro' : 'Diário' }} />
      <Field label="Dia" value={date} onChangeText={(t) => setDate(maskDate(t))} keyboardType="number-pad" placeholder="dd/mm/aaaa" />
      <Field
        label="O que rolou"
        value={text}
        onChangeText={setText}
        multiline
        placeholder="Ex.: Pegamos o catamarã às 9h, o mar tava calmo. Almoço na Segunda Praia."
        maxLength={8000}
        style={{ minHeight: 140, fontSize: 16, lineHeight: 23 }}
        autoFocus={!entry}
      />

      {stops.length > 0 && (
        <View style={{ gap: 8 }}>
          <Label>Onde</Label>
          <ChipRow>
            {stops.map((s) => (
              <Chip key={s.id} label={s.title} selected={stopId === s.id} onPress={() => setStopId(stopId === s.id ? null : s.id)} />
            ))}
          </ChipRow>
        </View>
      )}

      <View style={{ gap: 8 }}>
        <Label>Fotos</Label>
        {pics.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 6 }}>
            {pics.map((p, i) => (
              <Thumb key={p.key ?? p.temp} storageKey={p.key} uri={p.temp} onRemove={() => setPics((cur) => cur.filter((_, j) => j !== i))} />
            ))}
          </View>
        )}
        <PhotoButtons
          multiple
          disabled={pics.length >= MAX_PHOTOS}
          onPicked={(uris) => setPics((cur) => [...cur, ...uris.map((temp) => ({ temp }))].slice(0, MAX_PHOTOS))}
        />
        <Muted style={{ fontSize: 12.5 }}>Até {MAX_PHOTOS} fotos por registro. Elas ficam no celular e sobem para o grupo quando tiver internet.</Muted>
      </View>

      <Button title="Salvar no diário" icon="checkmark" onPress={save} />
      {entry && (
        <Button
          title="Apagar registro"
          variant="danger"
          onPress={() =>
            Alert.alert('Apagar registro?', 'As fotos dele também saem do app.', [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Apagar',
                style: 'destructive',
                onPress: () => {
                  deleteJournal(entry);
                  router.back();
                },
              },
            ])
          }
        />
      )}
    </Screen>
  );
}
