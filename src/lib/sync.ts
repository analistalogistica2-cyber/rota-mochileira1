import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { getData, useData } from '@/store/data';
import { useStatus } from '@/store/status';

import { deletePending, prefetchDocuments, uploadPending } from './files';
import { supabase } from './supabase';
import { LOCAL_USER, type TableName, type Tables } from './types';

const PULL_INTERVAL_MS = 30_000;
let running: Promise<void> | null = null;

function isNetworkError(message: string) {
  return /network|fetch|timeout|offline|Failed to/i.test(message);
}

/** Envia a fila local para o Supabase, na ordem em que as alterações aconteceram. */
async function flush(userId: string) {
  if (!supabase) return;
  const ops = [...getData().outbox];
  for (const op of ops) {
    let error: { message: string } | null = null;
    if (op.kind === 'upsert' && op.row) {
      const row = { ...op.row } as Record<string, unknown>;
      if (op.table === 'trip_members' && row.user_id === LOCAL_USER) row.user_id = userId;
      if (op.table === 'trips' && !row.owner_id) row.owner_id = userId;
      if (op.table === 'places' && !row.created_by) row.created_by = userId;
      ({ error } = await supabase.from(op.table).upsert(row));
    } else if (op.kind === 'delete') {
      ({ error } = await supabase.from(op.table).delete().eq('id', op.rowId));
    }

    if (!error) {
      getData().opDone(op.id);
      continue;
    }
    if (isNetworkError(error.message)) throw new Error('Sem conexão');
    // erro de permissão/validação: tenta de novo nas próximas sincronizações e depois desiste
    getData().opFailed(op.id);
    useStatus.getState().set({ lastError: `${op.table}: ${error.message}` });
  }
}

/** Baixa tudo das viagens em que o usuário participa + catálogo de hostels/voluntariado. */
async function pull() {
  if (!supabase) return;
  const trips = await supabase.from('trips').select('*');
  if (trips.error) throw new Error(trips.error.message);
  const tripIds = (trips.data ?? []).map((t) => t.id as string);

  const byTrip = async <T extends TableName>(table: T): Promise<Tables[T][]> => {
    if (tripIds.length === 0) return [];
    const { data, error } = await supabase!.from(table).select('*').in('trip_id', tripIds);
    if (error) throw new Error(error.message);
    return (data ?? []) as Tables[T][];
  };

  const [members, legs, stops, expenses, packing, places, documents, journal, polls, votes] = await Promise.all([
    byTrip('trip_members'),
    byTrip('trip_legs'),
    byTrip('stops'),
    byTrip('expenses'),
    byTrip('packing_items'),
    supabase
      .from('places')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(1000)
      .then(({ data, error }) => {
        if (error) throw new Error(error.message);
        return (data ?? []) as Tables['places'][];
      }),
    byTrip('documents'),
    byTrip('journal_entries'),
    byTrip('polls'),
    byTrip('poll_votes'),
  ]);

  getData().applyRemote({
    trips: (trips.data ?? []) as Tables['trips'][],
    trip_members: members,
    trip_legs: legs,
    stops,
    expenses,
    packing_items: packing,
    places,
    documents,
    journal_entries: journal,
    polls,
    poll_votes: votes,
  });
}

/** Sincroniza agora (se der). Chamadas simultâneas reaproveitam a mesma execução. */
export function syncNow(): Promise<void> {
  if (running) return running;
  const { session, online } = useStatus.getState();
  if (!supabase || !session || !online) return Promise.resolve();

  const status = useStatus.getState();
  status.set({ syncing: true });
  running = (async () => {
    try {
      await flush(session.user.id);
      await uploadPending();
      await deletePending();
      await pull();
      prefetchDocuments().catch(() => {});
      getData().setLastSync(new Date().toISOString());
      if (getData().outbox.every((o) => o.attempts === 0)) useStatus.getState().set({ lastError: null });
    } catch (e) {
      useStatus.getState().set({ lastError: e instanceof Error ? e.message : String(e) });
    } finally {
      useStatus.getState().set({ syncing: false });
      running = null;
    }
  })();
  return running;
}

/** Liga sessão, internet e sincronização automática. Usar uma vez no layout raiz. */
export function useSyncEngine() {
  useEffect(() => {
    const status = useStatus.getState();
    const subs: (() => void)[] = [];

    // sessão
    if (supabase) {
      supabase.auth.getSession().then(({ data }) => {
        status.set({ session: data.session, authReady: true });
        if (data.session) {
          getData().claimLocalUser(data.session.user.id);
          syncNow();
        }
      });
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        useStatus.getState().set({ session });
        if (session && event === 'SIGNED_IN') {
          getData().claimLocalUser(session.user.id);
          syncNow();
        }
      });
      subs.push(() => data.subscription.unsubscribe());
    } else {
      status.set({ authReady: true });
    }

    // internet
    subs.push(
      NetInfo.addEventListener((state) => {
        const online = state.isConnected !== false && state.isInternetReachable !== false;
        const was = useStatus.getState().online;
        useStatus.getState().set({ online });
        if (online && !was) syncNow();
      }),
    );

    // voltou para o app
    const appSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') syncNow();
    });
    subs.push(() => appSub.remove());

    // nova alteração local → envia logo (com pequeno atraso para juntar várias)
    let timer: ReturnType<typeof setTimeout> | undefined;
    subs.push(
      useData.subscribe((s, prev) => {
        if (s.localEdits !== prev.localEdits) {
          clearTimeout(timer);
          timer = setTimeout(() => {
            const d = getData();
            if (d.outbox.length > 0 || d.uploads.length > 0 || d.fileDeletes.length > 0) syncNow();
          }, 1500);
        }
      }),
    );

    // busca alterações do grupo periodicamente
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') syncNow();
    }, PULL_INTERVAL_MS);
    subs.push(() => clearInterval(interval));

    return () => {
      clearTimeout(timer);
      subs.forEach((u) => u());
    };
  }, []);
}
