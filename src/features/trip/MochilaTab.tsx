import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { colors, radius } from '@/components/theme';
import { Button, Empty, IconButton, Muted, Progress, Row, SectionHeader, styles as ui, tap, Txt } from '@/components/ui';
import type { Trip } from '@/lib/types';
import { addBasicPacking, addPackingItem, togglePacking, usePacking } from '@/store/actions';
import { getData } from '@/store/data';

const CATEGORY_NAMES: Record<string, string> = {
  documentos: 'Documentos',
  roupas: 'Roupas',
  higiene: 'Higiene',
  eletrônicos: 'Eletrônicos',
  hostel: 'Para o hostel',
  geral: 'Outros',
};

export function MochilaTab({ trip }: { trip: Trip }) {
  const items = usePacking(trip.id);
  const [text, setText] = useState('');
  const done = items.filter((i) => i.checked).length;

  const add = () => {
    if (!text.trim()) return;
    tap();
    addPackingItem(trip.id, text);
    setText('');
  };

  const order = Object.keys(CATEGORY_NAMES);
  const sorted = [...items].sort((a, b) => {
    const ia = order.indexOf(a.category) === -1 ? 99 : order.indexOf(a.category);
    const ib = order.indexOf(b.category) === -1 ? 99 : order.indexOf(b.category);
    return ia - ib || a.name.localeCompare(b.name);
  });
  const groups = new Map<string, typeof items>();
  for (const it of sorted) groups.set(it.category, [...(groups.get(it.category) ?? []), it]);

  return (
    <View style={{ gap: 12 }}>
      <Row>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Ex.: cadeado do locker"
          placeholderTextColor="#98A2B1"
          onSubmitEditing={add}
          returnKeyType="done"
          selectionColor={colors.ink}
          style={[ui.input, { flex: 1 }]}
        />
        <Pressable onPress={add} style={styles.add} accessibilityLabel="Adicionar item">
          <Ionicons name="add" size={24} color={colors.ink} />
        </Pressable>
      </Row>

      {items.length === 0 ? (
        <Empty title="A mochila está vazia" text="Comece pela lista básica de mochileiro (documentos, roupas, higiene, cadeado) e tire o que não fizer sentido.">
          <Button
            title="Usar a lista básica"
            variant="ghost"
            onPress={() => {
              const n = addBasicPacking(trip.id);
              if (n === 0) Alert.alert('Nada novo', 'Os itens da lista básica já estão na mochila.');
            }}
          />
        </Empty>
      ) : (
        <>
          <View style={{ gap: 8, marginTop: 4 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <Txt weight="signBlack" size={34}>
                {done}
                <Txt weight="sign" size={22} color={colors.muted}>
                  /{items.length}
                </Txt>
              </Txt>
              <Pressable onPress={() => addBasicPacking(trip.id)} hitSlop={8}>
                <Txt weight="semibold" size={14} style={{ textDecorationLine: 'underline' }}>
                  Completar com a lista básica
                </Txt>
              </Pressable>
            </Row>
            <Progress value={done / items.length} height={10} />
          </View>

          {[...groups.entries()].map(([category, list]) => (
            <View key={category}>
              <SectionHeader title={CATEGORY_NAMES[category] ?? category} />
              {list.map((it) => (
                <Row key={it.id} style={styles.item}>
                  <Pressable
                    onPress={() => {
                      tap();
                      togglePacking(it);
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, paddingVertical: 2 }}>
                    <View style={[styles.box, it.checked && { backgroundColor: colors.ink }]}>
                      {it.checked && <Ionicons name="checkmark" size={16} color={colors.yellow} />}
                    </View>
                    <Txt size={15.5} color={it.checked ? colors.muted : colors.ink} style={{ flex: 1, textDecorationLine: it.checked ? 'line-through' : 'none' }}>
                      {it.name}
                    </Txt>
                  </Pressable>
                  <IconButton icon="close" label="Tirar da lista" color={colors.muted} onPress={() => getData().remove('packing_items', it.id)} />
                </Row>
              ))}
            </View>
          ))}
          <Muted style={{ fontSize: 12.5, marginTop: 4 }}>A lista é da viagem: o que alguém marcar aparece marcado para todo o grupo.</Muted>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  add: { width: 50, height: 50, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' },
  item: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  box: { width: 24, height: 24, borderRadius: 3, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
});
