import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

import { buildDiscoverQuery, fetchOverpass } from '@/lib/discover';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type CheckStatus = 'ok' | 'warn' | 'fail';
export type CheckResult = { id: string; label: string; status: CheckStatus; detail: string; ms: number };

const FLORIPA = { lat: -27.5954, lng: -48.548 };

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${what}: demorou mais de ${ms / 1000} s`)), ms))]);
}

async function step(id: string, label: string, fn: () => Promise<{ status: CheckStatus; detail: string }>): Promise<CheckResult> {
  const t0 = Date.now();
  try {
    const r = await fn();
    return { id, label, ...r, ms: Date.now() - t0 };
  } catch (e) {
    return { id, label, status: 'fail', detail: e instanceof Error ? e.message : String(e), ms: Date.now() - t0 };
  }
}

/** Testa, uma por uma, as peças de que o mapa e as buscas dependem. Nada é alterado. */
export async function runDiagnostics(onProgress?: (r: CheckResult[]) => void): Promise<CheckResult[]> {
  const out: CheckResult[] = [];
  const push = (r: CheckResult) => {
    out.push(r);
    onProgress?.([...out]);
  };

  push(
    await step('app', 'Versão do app', async () => ({
      status: 'ok',
      detail: `${Platform.OS} ${String(Platform.Version)} · Expo SDK ${Constants.expoConfig?.sdkVersion ?? '?'} · ${Constants.executionEnvironment ?? '?'}`,
    })),
  );

  push(
    await step('net', 'Internet', async () => {
      const s = await NetInfo.fetch();
      if (s.isConnected === false) return { status: 'fail', detail: 'Sem conexão' };
      return { status: s.isInternetReachable === false ? 'warn' : 'ok', detail: `${s.type}${s.isInternetReachable === false ? ', internet não respondeu' : ''}` };
    }),
  );

  push(
    await step('env', 'Arquivo .env (Supabase)', async () =>
      isSupabaseConfigured
        ? { status: 'ok', detail: 'Configurado' }
        : { status: 'fail', detail: 'Não achei EXPO_PUBLIC_SUPABASE_URL e a chave. Copie o .env para a pasta do projeto e rode npx expo start -c.' },
    ),
  );

  push(
    await step('server', 'Servidor do app (Supabase)', async () => {
      if (!supabase) return { status: 'fail', detail: 'Sem .env, não dá para chamar o servidor' };
      const { data, error } = await withTimeout(supabase.functions.invoke('trip-destination', { body: { action: 'price', ...FLORIPA } }), 15_000, 'servidor');
      if (error) return { status: 'fail', detail: error.message };
      const price = (data as { price?: { dorm_brl?: number } })?.price;
      return { status: 'ok', detail: price ? `Respondeu (hostel em Floripa: R$ ${price.dorm_brl})` : 'Respondeu' };
    }),
  );

  push(
    await step('suggest', 'Sugestões de destino', async () => {
      if (!supabase) return { status: 'fail', detail: 'Precisa do .env' };
      const { data, error } = await withTimeout(supabase.functions.invoke('trip-destination', { body: { action: 'suggest', q: 'floripa' } }), 20_000, 'sugestões');
      if (error) return { status: 'fail', detail: error.message };
      const n = (data as { places?: unknown[] })?.places?.length ?? 0;
      return { status: n ? 'ok' : 'warn', detail: `${n} sugestões para "floripa"` };
    }),
  );

  push(
    await step('osm', 'OpenStreetMap direto do celular', async () => {
      const els = await fetchOverpass(buildDiscoverQuery('praias', FLORIPA.lat, FLORIPA.lng, 10));
      return { status: 'ok', detail: `${els.length} praias perto do centro de Floripa` };
    }),
  );

  push(
    await step('osm-server', 'OpenStreetMap pelo servidor (reserva)', async () => {
      if (!supabase) return { status: 'fail', detail: 'Precisa do .env' };
      const { data, error } = await withTimeout(
        supabase.functions.invoke('discover', { body: { category: 'praias', ...FLORIPA } }),
        45_000,
        'servidor',
      );
      if (error) return { status: 'fail', detail: error.message };
      const d = data as { elements?: unknown[]; cached?: boolean };
      return { status: 'ok', detail: `${d.elements?.length ?? 0} lugares${d.cached ? ' (guardados)' : ''}` };
    }),
  );

  push(
    await step('loc-perm', 'Permissão de localização', async () => {
      const p = await Location.getForegroundPermissionsAsync();
      if (p.status === 'granted') return { status: 'ok', detail: 'Permitida' };
      return p.canAskAgain
        ? { status: 'warn', detail: 'Ainda não permitida (o app pergunta ao usar)' }
        : { status: 'fail', detail: 'Negada. Ative em Ajustes > Expo Go > Localização' };
    }),
  );

  push(
    await step('loc-gps', 'Serviços de localização (GPS)', async () => {
      const on = await Location.hasServicesEnabledAsync();
      if (!on) return { status: 'fail', detail: 'Desligados em Ajustes > Privacidade e Segurança' };
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== 'granted') return { status: 'warn', detail: 'Ligados, mas sem permissão para o app' };
      const pos = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 10_000, 'GPS');
      return { status: 'ok', detail: `Posição recebida (precisão ${Math.round(pos.coords.accuracy ?? 0)} m)` };
    }),
  );

  push(
    await step('maps-app', 'Abrir app de mapas', async () => {
      const url = Platform.OS === 'ios' ? 'https://maps.apple.com/?q=Florian%C3%B3polis' : 'geo:0,0?q=Florianopolis';
      const ok = await Linking.canOpenURL(url);
      return ok ? { status: 'ok', detail: 'O celular aceita o link do mapa' } : { status: 'fail', detail: 'O celular não aceitou o link do mapa' };
    }),
  );

  return out;
}
