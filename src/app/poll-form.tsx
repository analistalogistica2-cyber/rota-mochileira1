import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import { colors } from '@/components/theme';
import { Button, Field, Label, Muted, Row, Screen, styles as ui } from '@/components/ui';
import { createPoll, findMe, useMembers } from '@/store/actions';

const MAX = 8;

export default function PollFormScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const members = useMembers(tripId);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);

  const save = () => {
    const opts = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim()) return Alert.alert('Pergunta', 'Ex.: Qual praia amanhã?');
    if (opts.length < 2) return Alert.alert('Opções', 'Coloque pelo menos duas opções.');
    if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) return Alert.alert('Opções repetidas', 'Cada opção precisa ser diferente.');
    createPoll(tripId, question, opts, findMe(members)?.id ?? null);
    router.back();
  };

  return (
    <Screen>
      <Field label="Pergunta" value={question} onChangeText={setQuestion} placeholder="Qual praia amanhã?" autoFocus />
      <View style={{ gap: 8 }}>
        <Label>Opções</Label>
        {options.map((o, i) => (
          <Row key={i}>
            <TextInput
              value={o}
              onChangeText={(t) => setOptions((cur) => cur.map((x, j) => (j === i ? t : x)))}
              placeholder={i === 0 ? 'Praia do Forte' : i === 1 ? 'Praia do Espelho' : `Opção ${i + 1}`}
              placeholderTextColor="#98A2B1"
              selectionColor={colors.ink}
              style={[ui.input, { flex: 1 }]}
            />
            {options.length > 2 && (
              <Pressable hitSlop={8} onPress={() => setOptions((cur) => cur.filter((_, j) => j !== i))} accessibilityLabel="Tirar opção">
                <Ionicons name="close" size={22} color={colors.inkSoft} />
              </Pressable>
            )}
          </Row>
        ))}
        {options.length < MAX && <Button title="Mais uma opção" icon="add" variant="ghost" small onPress={() => setOptions((cur) => [...cur, ''])} />}
      </View>
      <Muted style={{ fontSize: 13 }}>Cada pessoa do grupo vota uma vez e pode mudar o voto até alguém encerrar a votação.</Muted>
      <Button title="Abrir votação" onPress={save} />
    </Screen>
  );
}
