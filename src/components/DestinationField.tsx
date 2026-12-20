import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { type DestinationPlace, suggestDestinations } from '@/lib/destination';
import { useStatus } from '@/store/status';

import { colors, fonts, radius } from './theme';
import { Label, Muted, tap, Txt } from './ui';

export type ChosenDestination = { name: string; lat: number; lng: number; subtitle?: string };

/**
 * Campo de destino com sugestões enquanto digita (destinos populares de mochilão primeiro).
 * Sem internet, o texto digitado vale como destino, só sem mapa nem sugestões de lugares.
 */
export function DestinationField({
  value,
  initialText,
  onChange,
  autoFocus,
}: {
  value: ChosenDestination | null;
  /** Texto inicial quando o destino foi digitado sem escolher uma sugestão (sem mapa). */
  initialText?: string;
  onChange: (d: ChosenDestination | null, typed: string) => void;
  autoFocus?: boolean;
}) {
  const online = useStatus((s) => s.online);
  const [text, setText] = useState(value?.name ?? initialText ?? '');
  // resultado da última busca, guardado junto com o texto buscado
  const [result, setResult] = useState<{ q: string; items: DestinationPlace[]; error: string | null } | null>(null);
  const reqId = useRef(0);

  const q = text.trim();
  const chosen = value != null && value.name === q;
  const wantsSearch = online && q.length >= 2 && !chosen;
  const current = result && result.q === q ? result : null;
  const loading = wantsSearch && !current;
  const items = wantsSearch && current ? current.items : [];
  const error = wantsSearch && current ? current.error : null;

  useEffect(() => {
    if (!wantsSearch) return;
    const id = ++reqId.current;
    const timer = setTimeout(() => {
      suggestDestinations(q)
        .then((r) => id === reqId.current && setResult({ q, items: r, error: null }))
        .catch((e) => id === reqId.current && setResult({ q, items: [], error: e instanceof Error ? e.message : String(e) }));
    }, 300);
    return () => clearTimeout(timer);
  }, [q, wantsSearch]);

  return (
    <View style={{ gap: 6 }}>
      <Label>Para onde?</Label>
      <View style={[styles.input, value && { borderColor: colors.accent }]}>
        <Ionicons name={value ? 'location' : 'search'} size={18} color={value ? colors.accent : colors.muted} />
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            onChange(null, t);
          }}
          placeholder="Cidade, praia ou ilha"
          placeholderTextColor="#9CA3AF"
          selectionColor={colors.accent}
          autoFocus={autoFocus}
          autoCorrect={false}
          maxLength={80}
          returnKeyType="done"
          accessibilityLabel="Destino da viagem"
          style={styles.text}
        />
        {loading ? <ActivityIndicator size="small" color={colors.accent} /> : null}
        {text ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Limpar destino"
            hitSlop={10}
            onPress={() => {
              setText('');
              onChange(null, '');
            }}>
            <Ionicons name="close-circle" size={18} color="#9CA3AF" />
          </Pressable>
        ) : null}
      </View>

      {value?.subtitle ? <Muted style={{ fontSize: 13 }}>{value.subtitle}</Muted> : null}
      {!online && text.trim().length >= 2 && !value ? <Muted style={{ fontSize: 13 }}>Sem internet: o destino fica só com o nome.</Muted> : null}
      {error ? <Muted style={{ fontSize: 13 }}>Não deu para buscar sugestões agora.</Muted> : null}

      {items.length > 0 && (
        <View style={styles.list}>
          {items.map((p, i) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              onPress={() => {
                tap();
                setText(p.name);
                onChange({ name: p.name, lat: p.lat, lng: p.lng, subtitle: p.subtitle }, p.name);
              }}
              style={({ pressed }) => [styles.item, i > 0 && styles.itemBorder, pressed && { backgroundColor: colors.paperDeep }]}>
              <View style={styles.pin}>
                <Ionicons name={p.kind === 'Ilha' ? 'boat-outline' : p.kind === 'Destino popular' ? 'star-outline' : 'location-outline'} size={16} color={colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt weight="semibold" size={15}>
                  {p.name}
                </Txt>
                <Txt size={13} color={colors.muted} numberOfLines={1}>
                  {[p.kind, p.subtitle].filter(Boolean).join(' · ')}
                </Txt>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
  },
  text: { flex: 1, paddingVertical: 13, fontSize: 16, fontFamily: fonts.medium, color: colors.ink },
  list: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.white },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 52 },
  itemBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  pin: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
});
