import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PhotoViewer, TripPhoto } from '@/components/Photos';
import { colors } from '@/components/theme';
import { Button, Empty, Muted, Row, SectionHeader, Txt } from '@/components/ui';
import { hasLocal } from '@/lib/files';
import { shortDate } from '@/lib/format';
import type { DocumentKind, Trip } from '@/lib/types';
import { useDocuments } from '@/store/actions';

export const DOC_KINDS: { value: DocumentKind; label: string; plural: string }[] = [
  { value: 'passagem', label: 'Passagem', plural: 'Passagens' },
  { value: 'reserva', label: 'Reserva', plural: 'Reservas' },
  { value: 'documento', label: 'Documento', plural: 'Documentos' },
  { value: 'outro', label: 'Outro', plural: 'Outros' },
];

export function CarteiraTab({ trip }: { trip: Trip }) {
  const docs = useDocuments(trip.id);
  const [viewing, setViewing] = useState<{ key: string; caption: string } | null>(null);
  const add = () => router.push({ pathname: '/doc-form', params: { tripId: trip.id } });

  if (docs.length === 0) {
    return (
      <Empty
        title="Carteira vazia"
        text="Tire foto das passagens de ônibus, das reservas e dos documentos. Elas ficam guardadas no celular e abrem mesmo sem sinal, na hora do embarque.">
        <Button title="Guardar o primeiro" icon="camera-outline" onPress={add} />
      </Empty>
    );
  }

  return (
    <View style={{ gap: 4 }}>
      <Button title="Guardar documento" icon="camera-outline" onPress={add} />
      {DOC_KINDS.map((k) => {
        const list = docs.filter((d) => d.kind === k.value);
        if (list.length === 0) return null;
        return (
          <View key={k.value}>
            <SectionHeader title={k.plural} />
            {list.map((d) => {
              const offline = d.photo ? hasLocal(d.photo) : true;
              return (
                <Pressable
                  key={d.id}
                  onPress={() =>
                    d.photo ? setViewing({ key: d.photo, caption: d.title }) : router.push({ pathname: '/doc-form', params: { tripId: trip.id, id: d.id } })
                  }
                  onLongPress={() => router.push({ pathname: '/doc-form', params: { tripId: trip.id, id: d.id } })}
                  style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.paperDeep }]}>
                  {d.photo ? (
                    <TripPhoto storageKey={d.photo} style={styles.thumb} />
                  ) : (
                    <View style={[styles.thumb, styles.noPhoto]}>
                      <Ionicons name="document-text-outline" size={22} color={colors.muted} />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt weight="bold" size={15.5} numberOfLines={1}>
                      {d.title}
                    </Txt>
                    {(d.date || d.notes) && (
                      <Muted style={{ fontSize: 13 }} numberOfLines={1}>
                        {[d.date ? shortDate(d.date) : null, d.notes].filter(Boolean).join(', ')}
                      </Muted>
                    )}
                    <Row style={{ gap: 12, marginTop: 2 }}>
                      {d.private && (
                        <Row style={{ gap: 4 }}>
                          <Ionicons name="lock-closed" size={12} color={colors.inkSoft} />
                          <Txt size={12} color={colors.inkSoft}>
                            Só você vê
                          </Txt>
                        </Row>
                      )}
                      <Row style={{ gap: 4 }}>
                        <Ionicons name={offline ? 'checkmark-circle' : 'cloud-download-outline'} size={12} color={offline ? colors.forest : colors.muted} />
                        <Txt size={12} color={offline ? colors.forest : colors.muted}>
                          {offline ? 'Abre sem sinal' : 'Baixa quando tiver internet'}
                        </Txt>
                      </Row>
                    </Row>
                  </View>
                  <Pressable
                    hitSlop={10}
                    onPress={() => router.push({ pathname: '/doc-form', params: { tripId: trip.id, id: d.id } })}
                    accessibilityLabel="Editar">
                    <Ionicons name="create-outline" size={20} color={colors.inkSoft} />
                  </Pressable>
                </Pressable>
              );
            })}
          </View>
        );
      })}
      <Muted style={{ fontSize: 12.5, marginTop: 10 }}>Toque para abrir a foto em tela cheia. Documentos marcados como só seus não aparecem para o resto do grupo.</Muted>
      <PhotoViewer storageKey={viewing?.key ?? null} caption={viewing?.caption} onClose={() => setViewing(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  thumb: { width: 58, height: 58 },
  noPhoto: { backgroundColor: colors.paperDeep, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
});
