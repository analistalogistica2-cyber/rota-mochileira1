import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Switch, View } from 'react-native';

import { PhotoButtons, Thumb } from '@/components/Photos';
import { colors } from '@/components/theme';
import { Button, Chip, ChipRow, Field, Label, Muted, Row, Screen, Txt } from '@/components/ui';
import { DOC_KINDS } from '@/features/trip/CarteiraTab';
import { hasLocal, localFile, storePhoto } from '@/lib/files';
import { formatDate, maskDate, parseDate } from '@/lib/format';
import { newId } from '@/lib/ids';
import type { DocumentKind } from '@/lib/types';
import { deleteDocument, saveDocument } from '@/store/actions';
import { useData } from '@/store/data';

const PLACEHOLDERS: Record<DocumentKind, string> = {
  passagem: 'Ônibus Rio → Paraty, poltrona 22',
  reserva: 'Hostel em Santa Teresa, 3 noites',
  documento: 'RG',
  outro: 'Seguro viagem',
};

export default function DocFormScreen() {
  const { tripId, id } = useLocalSearchParams<{ tripId: string; id?: string }>();
  const doc = useData((s) => (id ? s.rows.documents[id] : undefined));

  const [kind, setKind] = useState<DocumentKind>(doc?.kind ?? 'passagem');
  const [title, setTitle] = useState(doc?.title ?? '');
  const [date, setDate] = useState(formatDate(doc?.date));
  const [notes, setNotes] = useState(doc?.notes ?? '');
  const [isPrivate, setIsPrivate] = useState(doc?.private ?? false);
  const [privateTouched, setPrivateTouched] = useState(!!doc);
  const [pic, setPic] = useState<{ key?: string; temp?: string } | null>(doc?.photo ? { key: doc.photo } : null);

  const chooseKind = (k: DocumentKind) => {
    setKind(k);
    // documento pessoal: sugere "só eu vejo", a menos que a pessoa já tenha escolhido
    if (!privateTouched) setIsPrivate(k === 'documento');
  };

  const save = () => {
    if (!title.trim()) return Alert.alert('Nome', `Ex.: ${PLACEHOLDERS[kind]}`);
    const iso = parseDate(date);
    if (iso === undefined) return Alert.alert('Data', 'Use o formato dd/mm/aaaa.');
    let photo = pic?.key ?? null;
    if (pic?.temp) photo = storePhoto(pic.temp, tripId, isPrivate);
    else if (pic?.key && doc && doc.private !== isPrivate) {
      // mudou quem vê: a foto vai para a pasta certa (privada ou do grupo) com uma chave nova
      if (!hasLocal(pic.key)) {
        Alert.alert('Foto', 'Abra a foto uma vez com internet antes de mudar quem vê, ou escolha a foto de novo.');
        return;
      }
      photo = storePhoto(localFile(pic.key).uri, tripId, isPrivate);
    }
    saveDocument({
      id: doc?.id ?? newId(),
      trip_id: tripId,
      kind,
      title: title.trim(),
      date: iso,
      notes: notes.trim() || null,
      photo,
      private: isPrivate,
    });
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: doc ? 'Editar' : 'Guardar na carteira' }} />
      <View style={{ gap: 8 }}>
        <Label>Tipo</Label>
        <ChipRow>
          {DOC_KINDS.map((k) => (
            <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => chooseKind(k.value)} />
          ))}
        </ChipRow>
      </View>

      <View style={{ gap: 8 }}>
        <Label>Foto</Label>
        {pic ? (
          <Row style={{ gap: 12, paddingTop: 6 }}>
            <Thumb storageKey={pic.key} uri={pic.temp} size={110} onRemove={() => setPic(null)} />
            <Muted style={{ flex: 1, fontSize: 13 }}>A foto fica guardada no celular e abre na hora do embarque, mesmo sem sinal.</Muted>
          </Row>
        ) : (
          <PhotoButtons onPicked={(uris) => setPic({ temp: uris[0] })} />
        )}
      </View>

      <Field label="Nome" value={title} onChangeText={setTitle} placeholder={PLACEHOLDERS[kind]} />
      <Field label="Data" value={date} onChangeText={(t) => setDate(maskDate(t))} keyboardType="number-pad" placeholder="dd/mm/aaaa" />
      <Field label="Anotação" value={notes} onChangeText={setNotes} placeholder="Código da reserva, horário, plataforma…" />

      <Row style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt weight="bold" size={15}>
            Só eu vejo
          </Txt>
          <Muted style={{ fontSize: 13 }}>
            {isPrivate ? 'O resto do grupo não vê esse documento nem a foto.' : 'Todo mundo da viagem vê (bom para passagens e reservas do grupo).'}
          </Muted>
        </View>
        <Switch
          value={isPrivate}
          onValueChange={(v) => {
            setPrivateTouched(true);
            setIsPrivate(v);
          }}
          trackColor={{ true: colors.ink, false: colors.line }}
          thumbColor={isPrivate ? colors.yellow : colors.white}
        />
      </Row>

      <Button title="Guardar" icon="checkmark" onPress={save} />
      {doc && (
        <Button
          title="Apagar"
          variant="danger"
          onPress={() =>
            Alert.alert('Apagar da carteira?', doc.title, [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Apagar',
                style: 'destructive',
                onPress: () => {
                  deleteDocument(doc);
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
