import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/components/theme';
import { Button, Muted, Row, Screen, Txt } from '@/components/ui';
import { type CheckResult, runDiagnostics } from '@/features/diagnostics/run';

const ICON = { ok: 'checkmark-circle', warn: 'alert-circle', fail: 'close-circle' } as const;
const COLOR = { ok: colors.forest, warn: '#B45309', fail: colors.stamp } as const;

/** Teste do mapa e das buscas: mostra o que funciona neste celular, para mandar um print se algo falhar. */
export default function DiagnosticsScreen() {
  const [results, setResults] = useState<CheckResult[] | null>(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    setRunning(true);
    setResults([]);
    try {
      await runDiagnostics(setResults);
    } finally {
      setRunning(false);
    }
  };

  const share = () => {
    if (!results?.length) return;
    const text = results.map((r) => `${r.status === 'ok' ? 'OK' : r.status === 'warn' ? 'ATENÇÃO' : 'FALHOU'} · ${r.label}: ${r.detail} (${r.ms} ms)`).join('\n');
    Share.share({ message: `Teste do Rota Mochileira\n${text}` });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Testar mapa e buscas' }} />
      <Muted style={{ fontSize: 14.5, lineHeight: 21 }}>
        Confere internet, servidor, OpenStreetMap, localização e o app de mapas. Não muda nada nas suas viagens.
      </Muted>
      <Button title={running ? 'Testando...' : results ? 'Testar de novo' : 'Começar teste'} icon="pulse-outline" onPress={run} loading={running} />

      {results?.map((r) => (
        <View key={r.id} style={styles.row}>
          <Ionicons name={ICON[r.status]} size={22} color={COLOR[r.status]} />
          <View style={{ flex: 1, gap: 2 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt weight="semibold" size={15} style={{ flex: 1 }}>
                {r.label}
              </Txt>
              <Txt size={12} color={colors.muted}>
                {r.ms} ms
              </Txt>
            </Row>
            <Txt size={13.5} color={colors.inkSoft} selectable>
              {r.detail}
            </Txt>
          </View>
        </View>
      ))}

      {results && !running && results.length > 0 && <Button title="Enviar resultado" icon="share-outline" variant="ghost" onPress={share} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
});
