import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { type Attraction, KIND_LABELS } from '@/lib/attractions';

import { colors, radius } from './theme';
import { Muted, tap, Txt } from './ui';

/** Lugares para conhecer no destino, com foto; tocar marca (ou desmarca) para pôr no roteiro. */
export function IdeasList({
  ideas,
  loading,
  error,
  isAdded,
  onToggle,
}: {
  ideas: Attraction[] | null;
  loading?: boolean;
  error?: string | null;
  isAdded: (a: Attraction) => boolean;
  onToggle: (a: Attraction) => void;
}) {
  if (loading && !ideas?.length) {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={colors.accent} />
        <Muted style={{ fontSize: 13.5 }}>Procurando lugares para conhecer...</Muted>
      </View>
    );
  }
  if (!ideas?.length) {
    return <Muted style={{ fontSize: 13.5 }}>{error ? 'Não deu para buscar lugares agora. Tente de novo com internet.' : 'Nenhuma sugestão para esse destino ainda.'}</Muted>;
  }

  return (
    <View style={{ gap: 10 }}>
      {ideas.map((a) => {
        const added = isAdded(a);
        return (
          <Pressable
            key={a.osmId}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: added }}
            accessibilityLabel={`${a.name}${added ? ', no roteiro' : ''}`}
            onPress={() => {
              tap();
              onToggle(a);
            }}
            style={({ pressed }) => [styles.row, added && { borderColor: colors.accent }, pressed && { opacity: 0.85 }]}>
            {a.thumb ? (
              <Image source={{ uri: a.thumb }} style={styles.thumb} contentFit="cover" transition={150} />
            ) : (
              <View style={[styles.thumb, styles.noThumb]}>
                <Ionicons name="image-outline" size={20} color="#9CA3AF" />
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Txt weight="semibold" size={15} numberOfLines={1}>
                {a.name}
              </Txt>
              <Txt size={13} color={colors.muted} numberOfLines={2}>
                {[KIND_LABELS[a.kind]?.one, a.summary].filter(Boolean).join(' · ')}
              </Txt>
            </View>
            <View style={[styles.add, added && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
              <Ionicons name={added ? 'checkmark' : 'add'} size={18} color={added ? colors.onAccent : colors.accent} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  state: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  thumb: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.paperDeep },
  noThumb: { alignItems: 'center', justifyContent: 'center' },
  add: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
});
