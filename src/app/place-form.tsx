import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button, Card, Chip, ChipRow, Field, Label, Muted, Row, Screen } from '@/components/ui';
import { parseMoney } from '@/lib/format';
import { newId } from '@/lib/ids';
import { cityFromCoords, coordsFromText, getMyLocation, type Coords } from '@/lib/location';
import type { PlaceType } from '@/lib/types';
import { isSupabaseConfigured } from '@/lib/supabase';
import { canEditPlace, reportPlace, savePlace } from '@/store/actions';
import { useStatus } from '@/store/status';
import { getData, useData } from '@/store/data';

export default function PlaceFormScreen() {
  const params = useLocalSearchParams<{ id?: string; type?: PlaceType }>();
  const place = useData((s) => (params.id ? s.rows.places[params.id] : undefined));

  const [type, setType] = useState<PlaceType>(place?.type ?? params.type ?? 'hostel');
  const [name, setName] = useState(place?.name ?? '');
  const [city, setCity] = useState(place?.city ?? '');
  const [price, setPrice] = useState(place?.price != null ? String(place.price).replace('.', ',') : '');
  const [contact, setContact] = useState(place?.contact ?? '');
  const [description, setDescription] = useState(place?.description ?? '');
  const [coords, setCoords] = useState<Coords | null>(
    place?.lat != null && place.lng != null ? { latitude: place.lat, longitude: place.lng } : null,
  );
  const [busy, setBusy] = useState(false);
  const readOnly = place ? !canEditPlace(place) : false;
  const session = useStatus((s) => s.session);
  const online = useStatus((s) => s.online);

  const askReport = () => {
    if (!place) return;
    if (!session) return Alert.alert('Entre na sua conta', 'Para denunciar um lugar você precisa estar logado.');
    if (!online) return Alert.alert('Sem internet', 'Denunciar precisa de internet.');
    const send = (reason: string) =>
      reportPlace(place, reason)
        .then(() => {
          Alert.alert('Obrigado', 'O lugar sumiu da sua lista. Com 3 denúncias ele some para todo mundo.');
          router.back();
        })
        .catch((e) => Alert.alert('Não deu', e instanceof Error ? e.message : String(e)));
    Alert.alert('Denunciar lugar', 'Qual o problema?', [
      { text: 'Golpe ou cobrança falsa', onPress: () => send('golpe') },
      { text: 'Não existe ou fechou', onPress: () => send('nao_existe') },
      { text: 'Spam ou conteúdo ofensivo', onPress: () => send('spam') },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const save = () => {
    if (!name.trim() || !city.trim()) return Alert.alert('Faltou', 'Nome e cidade são obrigatórios.');
    const p = price.trim() ? parseMoney(price) : null;
    if (p !== null && Number.isNaN(p)) return Alert.alert('Preço', 'Digite só o número, ex.: 60 ou 59,90');
    savePlace({
      id: place?.id ?? newId(),
      type,
      name: name.trim(),
      city: city.trim(),
      price: p,
      contact: contact.trim() || null,
      description: description.trim() || null,
      lat: coords?.latitude ?? null,
      lng: coords?.longitude ?? null,
    });
    router.back();
  };

  const locate = async (mode: 'gps' | 'name') => {
    setBusy(true);
    const c = mode === 'gps' ? await getMyLocation() : await coordsFromText([name, city].filter(Boolean).join(', '));
    setBusy(false);
    if (!c) {
      if (mode === 'name') Alert.alert('Não achei', 'Sem internet ou endereço não encontrado.');
      return;
    }
    setCoords(c);
    if (!city) {
      const n = await cityFromCoords(c);
      if (n) setCity(n);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: place ? (readOnly ? place.name : 'Editar lugar') : 'Novo lugar' }} />
      {readOnly && <Muted>Cadastrado por outro mochileiro — só quem criou pode editar.</Muted>}

      <Label>Tipo</Label>
      <ChipRow>
        <Chip label="Hostel" selected={type === 'hostel'} onPress={() => !readOnly && setType('hostel')} />
        <Chip label="Voluntariado" selected={type === 'voluntariado'} onPress={() => !readOnly && setType('voluntariado')} />
      </ChipRow>

      <Field label="Nome" value={name} onChangeText={setName} editable={!readOnly} placeholder={type === 'hostel' ? 'Nome do hostel' : 'Projeto / anfitrião'} />
      <Field label="Cidade" value={city} onChangeText={setCity} editable={!readOnly} placeholder="Ex.: Itacaré - BA" />
      <Field
        label={type === 'hostel' ? 'Diária (R$)' : 'Custo (R$, se houver)'}
        value={price}
        onChangeText={setPrice}
        editable={!readOnly}
        keyboardType="decimal-pad"
        placeholder="Ex.: 60"
      />
      <Field
        label="Contato / link"
        value={contact}
        onChangeText={setContact}
        editable={!readOnly}
        autoCapitalize="none"
        placeholder="WhatsApp, Instagram ou site"
      />
      <Field
        label={type === 'hostel' ? 'Como é' : 'Troca (o que faz × o que ganha)'}
        value={description}
        onChangeText={setDescription}
        editable={!readOnly}
        multiline
        placeholder={type === 'hostel' ? 'Café incluso, cozinha, perto da praia…' : '4h/dia na recepção em troca de cama e café'}
      />

      {!readOnly && (
        <Card>
          <Muted>{coords ? `📍 ${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}` : 'Sem posição no mapa.'}</Muted>
          <Row>
            <Button title="Estou aqui" icon="locate" variant="ghost" loading={busy} onPress={() => locate('gps')} style={{ flex: 1 }} />
            <Button title="Buscar endereço" icon="search" variant="ghost" disabled={busy} onPress={() => locate('name')} style={{ flex: 1 }} />
          </Row>
        </Card>
      )}

      {!readOnly && <Button title="Salvar" icon="checkmark" onPress={save} />}
      {place && !readOnly && (
        <Button
          title="Apagar"
          icon="trash-outline"
          variant="danger"
          onPress={() => {
            getData().remove('places', place.id);
            router.back();
          }}
        />
      )}
      {place && readOnly && isSupabaseConfigured && (
        <Button title="Denunciar este lugar" icon="flag-outline" variant="ghost" onPress={askReport} />
      )}
    </Screen>
  );
}
