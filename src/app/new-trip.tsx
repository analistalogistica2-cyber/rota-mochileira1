import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { DateRangePicker } from '@/components/DateRangePicker';
import { type ChosenDestination, DestinationField } from '@/components/DestinationField';
import { IdeasList } from '@/components/IdeasList';
import { colors, radius } from '@/components/theme';
import { Button, Chip, ChipRow, Field, Label, Muted, Row, Screen, Segmented, tap, Txt } from '@/components/ui';
import type { Attraction } from '@/lib/attractions';
import { monthTitle, nextMonths, nightsBetween, type Range, shortcuts } from '@/lib/dates';
import { destinationIdeas, type HostelPrice } from '@/lib/destination';
import { formatMoney, shortDate, todayIso } from '@/lib/format';
import type { DateMode } from '@/lib/types';
import { addAttractionToTrip, createTrip, updateTrip, useTrip } from '@/store/actions';
import { getData, useData } from '@/store/data';
import { useStatus } from '@/store/status';

const MAX_PICKS = 20;

/** Criar (sem id) ou editar (com id) uma viagem: destino com sugestões, datas no calendário ou data flexível. */
export default function NewTripScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const trip = useTrip(id);
  const savedName = useData((s) => s.myName);
  const online = useStatus((s) => s.online);
  const today = todayIso();

  const [destination, setDestination] = useState<ChosenDestination | null>(
    trip?.destination_name && trip.destination_lat != null && trip.destination_lng != null
      ? { name: trip.destination_name, lat: trip.destination_lat, lng: trip.destination_lng }
      : null,
  );
  const [destText, setDestText] = useState(trip?.destination_name ?? '');
  const [name, setName] = useState(trip?.name ?? '');
  const [nameTouched, setNameTouched] = useState(!!trip);
  const [mode, setMode] = useState<DateMode>(trip?.date_mode ?? 'fixed');
  const [range, setRange] = useState<Range>({ start: trip?.start_date ?? null, end: trip?.end_date ?? null });
  const [flexMonth, setFlexMonth] = useState<string | null>(trip?.flex_month ?? null);
  const [flexNights, setFlexNights] = useState(trip?.flex_nights ?? 7);
  const [myName, setMyName] = useState(savedName);

  // lugares para conhecer no destino (só ao criar): a pessoa marca e eles entram no roteiro "sem dia"
  const [found, setFound] = useState<{ key: string; ideas: Attraction[]; price: HostelPrice | null; error: string | null } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const ideasKey = !trip && destination ? `${destination.lat},${destination.lng}` : null;
  const current = found && found.key === ideasKey ? found : null;
  const ideasLoading = ideasKey != null && online && !current;
  const ideas = current?.ideas ?? null;
  const price = current?.price ?? null;

  useEffect(() => {
    if (!ideasKey || !destination || !online || current) return;
    let cancelled = false;
    destinationIdeas(destination.lat, destination.lng)
      .then((r) => !cancelled && setFound({ key: ideasKey, ideas: r.ideas, price: r.price, error: r.warning }))
      .catch((e) => !cancelled && setFound({ key: ideasKey, ideas: [], price: null, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ideasKey, online]);

  const suggestedName = destText.trim() ? `Mochilão ${destText.trim()}` : '';
  const finalName = (nameTouched ? name : name || suggestedName).trim();
  const nights = range.start && range.end ? nightsBetween(range.start, range.end) : null;

  const save = () => {
    if (!finalName) return Alert.alert('Falta o destino', 'Escreva para onde vocês vão ou dê um nome para a viagem.');
    if (finalName.length > 120) return Alert.alert('Nome muito longo', 'Use até 120 letras.');
    const dates =
      mode === 'fixed'
        ? { date_mode: 'fixed' as const, start_date: range.start, end_date: range.end ?? range.start, flex_month: null, flex_nights: null }
        : { date_mode: 'flexible' as const, start_date: null, end_date: null, flex_month: flexMonth, flex_nights: flexMonth ? flexNights : null };
    const destinationFields = {
      destination_name: destination?.name ?? (destText.trim().slice(0, 80) || null),
      destination_lat: destination?.lat ?? null,
      destination_lng: destination?.lng ?? null,
    };

    if (trip) {
      updateTrip(trip, { name: finalName, ...destinationFields, ...dates });
      router.back();
      return;
    }

    const created = createTrip({
      name: finalName,
      myName,
      destination: destinationFields.destination_name
        ? { name: destinationFields.destination_name, lat: destinationFields.destination_lat, lng: destinationFields.destination_lng }
        : null,
      ...dates,
    });
    // guarda no celular o que já veio do destino, para ver sem internet
    if (destination) {
      getData().setDestinationInfo(created.id, { at: new Date().toISOString(), lat: destination.lat, lng: destination.lng, price, ideas });
    }
    for (const a of ideas ?? []) if (picked.has(a.osmId)) addAttractionToTrip(a, created.id, null, destination?.name ?? null);
    router.replace({ pathname: '/trip/[id]', params: { id: created.id } });
  };

  const togglePick = (a: Attraction) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(a.osmId)) next.delete(a.osmId);
      else if (next.size < MAX_PICKS) next.add(a.osmId);
      return next;
    });

  return (
    <Screen>
      <Stack.Screen options={{ title: trip ? 'Editar viagem' : 'Nova viagem' }} />

      <DestinationField
        value={destination}
        initialText={trip?.destination_name ?? undefined}
        autoFocus={!trip}
        onChange={(d, typed) => {
          setDestination(d);
          setDestText(typed);
          setPicked(new Set()); // destino novo, sugestões novas
        }}
      />

      <View style={{ gap: 10 }}>
        <Label>Quando?</Label>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'fixed', label: 'Datas certas' },
            { value: 'flexible', label: 'Ainda não sei' },
          ]}
        />
      </View>

      {mode === 'fixed' ? (
        <View style={{ gap: 10 }}>
          <ChipRow>
            {shortcuts(today).map((s) => (
              <Chip
                key={s.label}
                label={s.label}
                selected={range.start === s.start && range.end === s.end}
                onPress={() => setRange({ start: s.start, end: s.end })}
              />
            ))}
          </ChipRow>
          <DateRangePicker value={range} onChange={setRange} minDate={today} />
          <View style={styles.summary}>
            <Ionicons name="calendar-outline" size={18} color={colors.accent} />
            <Txt weight="semibold" size={15} style={{ flex: 1 }}>
              {!range.start
                ? 'Toque no dia da ida e depois no da volta'
                : !range.end
                  ? `Ida ${shortDate(range.start)} · agora toque na volta`
                  : nights === 0
                    ? `${shortDate(range.start)}, bate e volta`
                    : `${shortDate(range.start)} → ${shortDate(range.end)} · ${nights} ${nights === 1 ? 'noite' : 'noites'}`}
            </Txt>
            {range.start ? (
              <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setRange({ start: null, end: null })}>
                <Txt weight="semibold" size={14} color={colors.accent}>
                  Limpar
                </Txt>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Muted style={{ fontSize: 13.5 }}>Escolha o mês e quantas noites. Dá para pôr as datas certas depois.</Muted>
          <ChipRow>
            {nextMonths(today).map((m) => (
              <Chip key={m} label={monthTitle(m)} selected={flexMonth === m} onPress={() => setFlexMonth(flexMonth === m ? null : m)} />
            ))}
          </ChipRow>
          <Row style={styles.nights}>
            <Txt weight="semibold" size={15} style={{ flex: 1 }}>
              Noites
            </Txt>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Menos uma noite"
              disabled={flexNights <= 1}
              onPress={() => {
                tap();
                setFlexNights((n) => Math.max(1, n - 1));
              }}
              style={[styles.step, flexNights <= 1 && { opacity: 0.35 }]}>
              <Ionicons name="remove" size={20} color={colors.ink} />
            </Pressable>
            <Txt weight="bold" size={20} style={{ minWidth: 36, textAlign: 'center' }} accessibilityLabel={`${flexNights} noites`}>
              {flexNights}
            </Txt>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mais uma noite"
              disabled={flexNights >= 365}
              onPress={() => {
                tap();
                setFlexNights((n) => Math.min(365, n + 1));
              }}
              style={styles.step}>
              <Ionicons name="add" size={20} color={colors.ink} />
            </Pressable>
          </Row>
        </View>
      )}

      <Field
        label="Nome da viagem"
        value={nameTouched ? name : name || suggestedName}
        onChangeText={(t) => {
          setName(t);
          setNameTouched(true);
        }}
        placeholder="Mochilão Rio → Salvador"
        maxLength={120}
      />
      {!trip && <Field label="Seu nome no grupo" value={myName} onChangeText={setMyName} placeholder="Como a galera te chama" />}

      {!trip && destination && (
        <View style={{ gap: 10 }}>
          <View style={{ gap: 2 }}>
            <Txt weight="bold" size={18}>
              O que conhecer em {destination.name}
            </Txt>
            <Muted style={{ fontSize: 13.5 }}>
              Marque os que quiser: entram no roteiro como &quot;sem dia&quot;, para encaixar depois.
              {price ? ` Diária média de hostel: ${formatMoney(price.dorm_brl).replace(',00', '')} (quarto compartilhado).` : ''}
            </Muted>
          </View>
          <IdeasList ideas={ideas} loading={ideasLoading} error={current?.error} isAdded={(a) => picked.has(a.osmId)} onToggle={togglePick} />
        </View>
      )}

      <Button
        title={trip ? 'Salvar' : picked.size ? `Criar viagem com ${picked.size} ${picked.size === 1 ? 'lugar' : 'lugares'}` : 'Criar viagem'}
        icon="checkmark"
        onPress={save}
      />
      {mode === 'fixed' && range.start && !range.end && (
        <Muted style={{ fontSize: 12.5, textAlign: 'center' }}>Sem a volta, a viagem fica com um dia só ({shortDate(range.start)}).</Muted>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.paperDeep },
  nights: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8, gap: 10 },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
});
