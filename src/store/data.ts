import 'expo-sqlite/localStorage/install';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { newId, nowIso } from '@/lib/ids';
import type { Attraction, AttractionDetails } from '@/lib/attractions';
import type { HostelPrice } from '@/lib/destination';
import type { DiscoverItem } from '@/lib/discover';
import type { NearbyPlace } from '@/lib/nearby';
import { LOCAL_USER, TABLES, type TableName, type Tables } from '@/lib/types';

/**
 * Banco local do app (offline-first).
 * Toda alteração vai primeiro para `rows` (a tela atualiza na hora) e entra na fila `outbox`.
 * O motor de sincronização (src/lib/sync.ts) envia a fila ao Supabase quando houver internet.
 */

export type DestinationInfo = { at: string; lat: number; lng: number; price: HostelPrice | null; ideas: Attraction[] | null };

export type Op = {
  id: string;
  table: TableName;
  kind: 'upsert' | 'delete';
  rowId: string;
  row?: Tables[TableName];
  attempts: number;
};

type Rows = { [T in TableName]: Record<string, Tables[T]> };

type DataState = {
  rows: Rows;
  outbox: Op[];
  myName: string;
  lastSyncAt: string | null;
  mapTripId: string | null;
  /** Última busca de hostels próximos (fica salva para ver offline; não sincroniza). */
  nearby: { at: string; lat: number; lng: number; items: NearbyPlace[] } | null;
  setNearby: (n: DataState['nearby']) => void;
  /** Última busca do Explorar e as fichas já abertas (ficam salvas para ver sem internet). */
  attractions: { at: string; lat: number; lng: number; radiusKm: number; items: Attraction[] } | null;
  attractionDetails: Record<string, AttractionDetails & { at: string }>;
  setAttractions: (a: DataState['attractions']) => void;
  /** Ideias de lugares e diária de hostel de cada destino (por viagem). Fica salvo para ver offline; não sincroniza. */
  destinationInfo: Record<string, DestinationInfo>;
  setDestinationInfo: (tripId: string, info: DestinationInfo) => void;
  /** Lugares por categoria do destino ("viagem:categoria"). Fica salvo para ver offline; não sincroniza. */
  discoverCache: Record<string, { at: string; lat: number; lng: number; items: DiscoverItem[] }>;
  setDiscover: (key: string, v: { at: string; lat: number; lng: number; items: DiscoverItem[] }) => void;
  saveAttractionDetails: (id: string, d: AttractionDetails) => void;
  /** Aumenta a cada alteração feita no celular (dispara a sincronização). */
  localEdits: number;
  /** Fotos salvas no celular que ainda não subiram para o Storage (chaves). */
  uploads: string[];
  /** Fotos a apagar do Storage (de documentos e registros apagados). */
  fileDeletes: string[];
  queueUpload: (key: string) => void;
  uploadDone: (key: string) => void;
  queueFileDelete: (keys: string[]) => void;
  fileDeleteDone: (keys: string[]) => void;

  upsert: <T extends TableName>(table: T, row: Omit<Tables[T], 'updated_at'>) => Tables[T];
  remove: (table: TableName, id: string) => void;
  deleteTrip: (tripId: string) => void;
  /** Sai de uma viagem de outra pessoa: apaga só do celular e remove o próprio participante no servidor. */
  leaveTrip: (tripId: string, memberId: string | null) => void;
  setMyName: (name: string) => void;
  setMapTripId: (id: string | null) => void;
  /** Lugares que este usuário denunciou: somem só para ele na hora (o servidor esconde para todos com 3 denúncias). */
  hiddenPlaces: string[];
  hidePlace: (id: string) => void;

  // usados pela sincronização
  applyRemote: (remote: Partial<{ [T in TableName]: Tables[T][] }>) => void;
  claimLocalUser: (userId: string) => void;
  opDone: (opId: string) => void;
  opFailed: (opId: string) => void;
  setLastSync: (iso: string) => void;
  clearAll: () => void;
};

const emptyRows = (): Rows => ({
  trips: {},
  trip_members: {},
  trip_legs: {},
  stops: {},
  expenses: {},
  packing_items: {},
  places: {},
  documents: {},
  journal_entries: {},
  polls: {},
  poll_votes: {},
});

const CHILD_TABLES = ['trip_members', 'trip_legs', 'stops', 'expenses', 'packing_items', 'documents', 'journal_entries', 'polls', 'poll_votes'] as const;
const MAX_ATTEMPTS = 5;

function enqueue(outbox: Op[], op: Omit<Op, 'id' | 'attempts'>): Op[] {
  if (op.kind === 'upsert') {
    // junta com um upsert pendente da mesma linha (mantém a posição para respeitar a ordem pai → filho)
    const idx = outbox.findIndex((o) => o.kind === 'upsert' && o.table === op.table && o.rowId === op.rowId);
    if (idx >= 0) {
      const next = outbox.slice();
      next[idx] = { ...next[idx], row: op.row, attempts: 0 };
      return next;
    }
  } else {
    outbox = outbox.filter((o) => !(o.table === op.table && o.rowId === op.rowId));
  }
  return [...outbox, { ...op, id: newId(), attempts: 0 }];
}

export const useData = create<DataState>()(
  persist(
    (set) => {
      const dropTrip = (tripId: string, finalOp: Omit<Op, 'id' | 'attempts'> | null) =>
        set((s) => {
          const rows = { ...s.rows };
          const removedIds = new Set<string>([tripId]);
          for (const t of CHILD_TABLES) {
            const next = { ...rows[t] } as Record<string, { trip_id: string }>;
            for (const [id, r] of Object.entries(next)) {
              if (r.trip_id === tripId) {
                removedIds.add(id);
                delete next[id];
              }
            }
            (rows as Record<string, unknown>)[t] = next;
          }
          const trips = { ...rows.trips };
          delete trips[tripId];
          rows.trips = trips;
          // o banco apaga os filhos em cascata; basta mandar o delete da viagem
          const kept = s.outbox.filter((o) => !removedIds.has(o.rowId));
          const outbox = finalOp ? enqueue(kept, finalOp) : kept;
          // fotos: quem apaga a viagem apaga as fotos dela no Storage
          const deleting = finalOp?.table === 'trips';
          const tripKeys = [
            ...Object.values(s.rows.documents).filter((d) => d.trip_id === tripId && d.photo).map((d) => d.photo as string),
            ...Object.values(s.rows.journal_entries).filter((j) => j.trip_id === tripId).flatMap((j) => j.photos),
          ];
          const notYetUploaded = new Set(s.uploads.filter((k) => k.startsWith(`${tripId}/`)));
          return {
            rows,
            outbox,
            uploads: s.uploads.filter((k) => !k.startsWith(`${tripId}/`)),
            fileDeletes: deleting ? [...new Set([...s.fileDeletes, ...tripKeys.filter((k) => !notYetUploaded.has(k))])] : s.fileDeletes,
            mapTripId: s.mapTripId === tripId ? null : s.mapTripId,
            localEdits: s.localEdits + 1,
          };
        });

      return {
      rows: emptyRows(),
      outbox: [],
      myName: '',
      lastSyncAt: null,
      mapTripId: null,
      nearby: null,
      setNearby: (nearby) => set({ nearby }),
      attractions: null,
      attractionDetails: {},
      setAttractions: (attractions) => set({ attractions }),
      destinationInfo: {},
      setDestinationInfo: (tripId, info) => set((s) => ({ destinationInfo: { ...s.destinationInfo, [tripId]: info } })),
      discoverCache: {},
      setDiscover: (key, v) => set((s) => ({ discoverCache: { ...s.discoverCache, [key]: v } })),
      saveAttractionDetails: (id, d) =>
        set((s) => {
          // guarda as 80 fichas mais recentes
          const all = { ...s.attractionDetails, [id]: { ...d, at: new Date().toISOString() } };
          const keys = Object.keys(all).sort((a, b) => all[b].at.localeCompare(all[a].at));
          for (const k of keys.slice(80)) delete all[k];
          return { attractionDetails: all };
        }),
      uploads: [],
      fileDeletes: [],
      queueUpload: (key) => set((s) => ({ uploads: s.uploads.includes(key) ? s.uploads : [...s.uploads, key], localEdits: s.localEdits + 1 })),
      uploadDone: (key) => set((s) => ({ uploads: s.uploads.filter((k) => k !== key) })),
      queueFileDelete: (keys) =>
        set((s) => {
          // foto que nem chegou a subir: só tira da fila de envio
          const pendingUp = new Set(s.uploads);
          const remote = keys.filter((k) => !pendingUp.has(k));
          return {
            uploads: s.uploads.filter((k) => !keys.includes(k)),
            fileDeletes: [...new Set([...s.fileDeletes, ...remote])],
            localEdits: s.localEdits + 1,
          };
        }),
      fileDeleteDone: (keys) => set((s) => ({ fileDeletes: s.fileDeletes.filter((k) => !keys.includes(k)) })),
      localEdits: 0,

      upsert: (table, partial) => {
        const row = { ...partial, updated_at: nowIso() } as unknown as Tables[typeof table];
        set((s) => ({
          rows: { ...s.rows, [table]: { ...s.rows[table], [row.id]: row } },
          outbox: enqueue(s.outbox, { table, kind: 'upsert', rowId: row.id, row }),
          localEdits: s.localEdits + 1,
        }));
        return row;
      },

      remove: (table, id) => {
        set((s) => {
          const nextTable = { ...s.rows[table] };
          delete nextTable[id];
          return {
            rows: { ...s.rows, [table]: nextTable },
            outbox: enqueue(s.outbox, { table, kind: 'delete', rowId: id }),
            localEdits: s.localEdits + 1,
          };
        });
      },

      deleteTrip: (tripId) => dropTrip(tripId, { table: 'trips', kind: 'delete', rowId: tripId }),
      leaveTrip: (tripId, memberId) =>
        dropTrip(tripId, memberId ? { table: 'trip_members', kind: 'delete', rowId: memberId } : null),

      setMyName: (name) => set({ myName: name }),
      setMapTripId: (id) => set({ mapTripId: id }),
      hiddenPlaces: [],
      hidePlace: (id) => set((s) => ({ hiddenPlaces: s.hiddenPlaces.includes(id) ? s.hiddenPlaces : [...s.hiddenPlaces, id].slice(-500) })),

      applyRemote: (remote) => {
        set((s) => {
          const pending = new Set(s.outbox.map((o) => `${o.table}:${o.rowId}`));
          const rows = { ...s.rows };
          for (const table of TABLES) {
            const incoming = remote[table];
            if (!incoming) continue;
            const next: Record<string, Tables[TableName]> = {};
            // mantém o que ainda não subiu
            for (const [id, r] of Object.entries(rows[table])) {
              if (pending.has(`${table}:${id}`)) next[id] = r as Tables[TableName];
            }
            for (const r of incoming) {
              if (pending.has(`${table}:${r.id}`)) continue;
              next[r.id] = normalize(table, r);
            }
            (rows as Record<string, unknown>)[table] = next;
          }
          return { rows };
        });
      },

      claimLocalUser: (userId) => {
        const fix = <T extends TableName>(table: T, row: Tables[T]): Tables[T] => {
          if (table === 'trips' && !(row as Tables['trips']).owner_id) return { ...row, owner_id: userId };
          if (table === 'trip_members' && (row as Tables['trip_members']).user_id === LOCAL_USER)
            return { ...row, user_id: userId };
          if (table === 'places' && !(row as Tables['places']).created_by) return { ...row, created_by: userId };
          if (table === 'documents' && !(row as Tables['documents']).owner_id) return { ...row, owner_id: userId };
          return row;
        };
        set((s) => {
          const rows = { ...s.rows };
          for (const table of ['trips', 'trip_members', 'places', 'documents'] as const) {
            const next = { ...rows[table] } as Record<string, Tables[typeof table]>;
            for (const [id, r] of Object.entries(next)) next[id] = fix(table, r);
            (rows as Record<string, unknown>)[table] = next;
          }
          const outbox = s.outbox.map((o) => (o.row ? { ...o, row: fix(o.table, o.row) } : o));
          return { rows, outbox };
        });
      },

      opDone: (opId) => set((s) => ({ outbox: s.outbox.filter((o) => o.id !== opId) })),
      opFailed: (opId) =>
        set((s) => ({
          outbox: s.outbox
            .map((o) => (o.id === opId ? { ...o, attempts: o.attempts + 1 } : o))
            .filter((o) => o.attempts < MAX_ATTEMPTS),
        })),
      setLastSync: (iso) => set({ lastSyncAt: iso }),
      clearAll: () => set({ rows: emptyRows(), outbox: [], lastSyncAt: null, mapTripId: null, uploads: [], fileDeletes: [], destinationInfo: {}, discoverCache: {} }),
      };
    },
    {
      name: 'rota-mochileira-data',
      // A versão de 19/12 do app (cujo código se perdeu) salvou com outro número de versão.
      // Sem `migrate`, o zustand descarta os dados salvos quando o número não bate e o app abre vazio.
      // Aqui qualquer versão é aceita: o `merge` abaixo completa o que faltar no formato atual.
      version: 3,
      migrate: (persisted) => persisted as DataState,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        rows: s.rows,
        outbox: s.outbox,
        myName: s.myName,
        lastSyncAt: s.lastSyncAt,
        mapTripId: s.mapTripId,
        nearby: s.nearby,
        attractions: s.attractions,
        attractionDetails: s.attractionDetails,
        destinationInfo: s.destinationInfo,
        discoverCache: s.discoverCache,
        uploads: s.uploads,
        fileDeletes: s.fileDeletes,
        hiddenPlaces: s.hiddenPlaces,
      }),
      // dados salvos por versões antigas do app não têm as tabelas novas: completa com vazio
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<DataState>;
        const rows = { ...emptyRows() } as Record<string, Record<string, unknown>>;
        for (const [k, v] of Object.entries(p.rows ?? {})) if (v && typeof v === 'object') rows[k] = v as Record<string, unknown>;
        // versões antigas não tinham destino, datas flexíveis nem horário/tipo nas paradas: completa
        for (const t of ['trips', 'stops'] as const) {
          for (const [id, r] of Object.entries(rows[t])) rows[t][id] = normalize(t, r as Tables[typeof t]);
        }
        return {
          ...current,
          ...p,
          rows: rows as unknown as Rows,
          outbox: Array.isArray(p.outbox) ? p.outbox : [],
          uploads: Array.isArray(p.uploads) ? p.uploads : [],
          fileDeletes: Array.isArray(p.fileDeletes) ? p.fileDeletes : [],
          hiddenPlaces: Array.isArray(p.hiddenPlaces) ? p.hiddenPlaces : [],
          attractionDetails: p.attractionDetails && typeof p.attractionDetails === 'object' ? p.attractionDetails : {},
          destinationInfo: p.destinationInfo && typeof p.destinationInfo === 'object' ? p.destinationInfo : {},
          discoverCache: p.discoverCache && typeof p.discoverCache === 'object' ? p.discoverCache : {},
        };
      },
    },
  ),
);

/** O Postgres devolve numeric como número ou string; padroniza. */
function normalize<T extends TableName>(table: T, row: Tables[T]): Tables[T] {
  if (table === 'expenses') {
    const e = row as Tables['expenses'];
    return { ...e, amount: Number(e.amount), split_between: e.split_between ?? [] } as Tables[T];
  }
  if (table === 'places') {
    const p = row as Tables['places'];
    return { ...p, price: p.price == null ? null : Number(p.price) } as Tables[T];
  }
  if (table === 'trips') {
    const t = row as Tables['trips'];
    return {
      ...t,
      budget_total: t.budget_total == null ? null : Number(t.budget_total),
      budget_daily: t.budget_daily == null ? null : Number(t.budget_daily),
      destination_name: t.destination_name ?? null,
      destination_lat: t.destination_lat ?? null,
      destination_lng: t.destination_lng ?? null,
      date_mode: t.date_mode === 'flexible' ? 'flexible' : 'fixed',
      flex_month: t.flex_month ?? null,
      flex_nights: t.flex_nights ?? null,
    } as Tables[T];
  }
  if (table === 'stops') {
    const s = row as Tables['stops'];
    return {
      ...s,
      time: s.time ?? null,
      kind: s.kind ?? 'passeio',
      photo_url: s.photo_url ?? null,
      source_url: s.source_url ?? null,
      source_label: s.source_label ?? null,
    } as Tables[T];
  }
  if (table === 'journal_entries') {
    const j = row as Tables['journal_entries'];
    return { ...j, photos: j.photos ?? [] } as Tables[T];
  }
  if (table === 'polls') {
    const p = row as Tables['polls'];
    const options = typeof p.options === 'string' ? JSON.parse(p.options) : p.options;
    return { ...p, options: Array.isArray(options) ? options : [] } as Tables[T];
  }
  return row;
}

export const getData = () => useData.getState();
