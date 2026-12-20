import * as Crypto from 'expo-crypto';
import { useMemo } from 'react';

import { newId, newInviteCode, nowIso } from '@/lib/ids';
import { isValidNights, planNightsChange, sortLegs } from '@/lib/legs';
import { categoryInfo, type DiscoverItem } from '@/lib/discover';
import { kindFromAttraction, safeHttps } from '@/lib/stops';
import { supabase } from '@/lib/supabase';
import { syncNow } from '@/lib/sync';
import type { Attraction } from '@/lib/attractions';
import { discardPhotos } from '@/lib/files';
import {
  LOCAL_USER,
  type Expense,
  type JournalEntry,
  type Member,
  type PackingItem,
  type Place,
  type Poll,
  type PollVote,
  type Stop,
  type Trip,
  type TripDocument,
  type TripLeg,
} from '@/lib/types';

import { getData, useData } from './data';
import { currentUserId } from './status';

// ───────────────────────── leitura ─────────────────────────

export function useTrips(): Trip[] {
  const trips = useData((s) => s.rows.trips);
  return useMemo(
    () =>
      Object.values(trips).sort((a, b) =>
        (b.start_date ?? b.updated_at).localeCompare(a.start_date ?? a.updated_at),
      ),
    [trips],
  );
}

export function useTrip(id: string | undefined): Trip | undefined {
  return useData((s) => (id ? s.rows.trips[id] : undefined));
}

export function useMembers(tripId: string | undefined): Member[] {
  const all = useData((s) => s.rows.trip_members);
  return useMemo(
    () =>
      Object.values(all)
        .filter((m) => m.trip_id === tripId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [all, tripId],
  );
}

export function useStops(tripId: string | undefined | null): Stop[] {
  const all = useData((s) => s.rows.stops);
  return useMemo(
    () =>
      Object.values(all)
        .filter((x) => x.trip_id === tripId)
        .sort((a, b) => a.position - b.position || (a.date ?? '').localeCompare(b.date ?? '')),
    [all, tripId],
  );
}

export function useExpenses(tripId: string | undefined): Expense[] {
  const all = useData((s) => s.rows.expenses);
  return useMemo(
    () =>
      Object.values(all)
        .filter((x) => x.trip_id === tripId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.updated_at.localeCompare(a.updated_at)),
    [all, tripId],
  );
}

export function usePacking(tripId: string | undefined): PackingItem[] {
  const all = useData((s) => s.rows.packing_items);
  return useMemo(
    () =>
      Object.values(all)
        .filter((x) => x.trip_id === tripId)
        .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)),
    [all, tripId],
  );
}

export function usePlaces(): Place[] {
  const all = useData((s) => s.rows.places);
  const hidden = useData((s) => s.hiddenPlaces);
  return useMemo(() => {
    const skip = new Set(hidden);
    return Object.values(all)
      .filter((p) => !skip.has(p.id))
      .sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
  }, [all, hidden]);
}

/** O participante que representa o usuário deste celular na viagem. */
export function findMe(members: Member[]): Member | undefined {
  const uid = currentUserId();
  return members.find((m) => m.user_id === LOCAL_USER || (uid != null && m.user_id === uid));
}

// ───────────────────────── escrita ─────────────────────────

export type TripDatesInput = Pick<Trip, 'start_date' | 'end_date' | 'date_mode' | 'flex_month' | 'flex_nights'>;
/** lat/lng null = destino digitado sem internet (sem sugestão escolhida). */
export type DestinationInput = { name: string; lat: number | null; lng: number | null } | null;

export function createTrip(input: { name: string; myName: string; destination: DestinationInput } & TripDatesInput) {
  const { upsert, setMyName } = getData();
  const uid = currentUserId();
  const trip = upsert('trips', {
    id: newId(),
    name: input.name.trim(),
    start_date: input.start_date,
    end_date: input.end_date,
    date_mode: input.date_mode,
    flex_month: input.flex_month,
    flex_nights: input.flex_nights,
    destination_name: input.destination?.name ?? null,
    destination_lat: input.destination?.lat ?? null,
    destination_lng: input.destination?.lng ?? null,
    currency: 'BRL',
    invite_code: newInviteCode(),
    owner_id: uid,
    budget_total: null,
    budget_daily: null,
  });
  upsert('trip_members', {
    id: newId(),
    trip_id: trip.id,
    user_id: uid ?? LOCAL_USER,
    name: input.myName.trim() || 'Eu',
  });
  if (input.myName.trim()) setMyName(input.myName.trim());
  return trip;
}

export function updateTrip(trip: Trip, patch: Partial<Pick<Trip, 'name' | 'destination_name' | 'destination_lat' | 'destination_lng'> & TripDatesInput>) {
  getData().upsert('trips', { ...trip, ...patch });
}

export function addMember(tripId: string, name: string) {
  return getData().upsert('trip_members', { id: newId(), trip_id: tripId, user_id: null, name: name.trim() });
}

export function renameMember(member: Member, name: string) {
  getData().upsert('trip_members', { ...member, name: name.trim() });
}

/** Não deixa remover quem tem gastos (senão a conta não fecha). */
export function removeMember(member: Member): { ok: true } | { ok: false; reason: string } {
  const expenses = Object.values(getData().rows.expenses).filter((e) => e.trip_id === member.trip_id);
  if (expenses.some((e) => e.paid_by === member.id || e.split_between.includes(member.id))) {
    return { ok: false, reason: `${member.name} aparece em gastos da viagem. Edite ou apague esses gastos antes.` };
  }
  getData().remove('trip_members', member.id);
  return { ok: true };
}

type StopExtras = 'position' | 'done' | 'time' | 'kind' | 'photo_url' | 'source_url' | 'source_label';

export function saveStop(input: Omit<Stop, 'updated_at' | StopExtras> & Partial<Pick<Stop, StopExtras>>) {
  const existing = getData().rows.stops[input.id];
  const siblings = Object.values(getData().rows.stops).filter((s) => s.trip_id === input.trip_id);
  const position = input.position ?? existing?.position ?? (siblings.length ? Math.max(...siblings.map((s) => s.position)) + 1 : 0);
  const merged = {
    done: existing?.done ?? false,
    time: existing?.time ?? null,
    kind: existing?.kind ?? 'passeio',
    photo_url: existing?.photo_url ?? null,
    source_url: existing?.source_url ?? null,
    source_label: existing?.source_label ?? null,
    ...input,
  };
  // o banco só aceita https: o que não for vira null em vez de travar a fila de envio
  return getData().upsert('stops', {
    ...merged,
    photo_url: safeHttps(merged.photo_url, 600),
    source_url: safeHttps(merged.source_url),
    source_label: merged.source_label?.slice(0, 80) ?? null,
    position,
  });
}

/** Muda a parada de dia (ou para "Sem dia", com null). */
export function setStopDate(stop: Stop, date: string | null) {
  getData().upsert('stops', { ...stop, date });
}


export function toggleStopDone(stop: Stop) {
  getData().upsert('stops', { ...stop, done: !stop.done });
}

// ───────────────────────── rota multi-cidade ─────────────────────────

export function useLegs(tripId: string | undefined): TripLeg[] {
  const all = useData((s) => s.rows.trip_legs);
  return useMemo(() => sortLegs(Object.values(all).filter((l) => l.trip_id === tripId)), [all, tripId]);
}

function tripLegs(tripId: string) {
  return sortLegs(Object.values(getData().rows.trip_legs).filter((l) => l.trip_id === tripId));
}

export function addLeg(tripId: string, input: { city: string; nights: number; lat?: number | null; lng?: number | null }) {
  const city = input.city.trim().slice(0, 80);
  if (!city) throw new Error('Escreva o nome da cidade');
  if (!isValidNights(input.nights)) throw new Error('O número de noites precisa ficar entre 1 e 365');
  const legs = tripLegs(tripId);
  return getData().upsert('trip_legs', {
    id: newId(),
    trip_id: tripId,
    city,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    nights: input.nights,
    position: legs.length ? Math.max(...legs.map((l) => l.position)) + 1 : 0,
    created_at: nowIso(),
  });
}

/**
 * Muda as noites de uma cidade e empurra (ou puxa) as datas dos passeios seguintes
 * e a data de volta. Tudo vai para a fila e sobe quando houver internet.
 */
export function changeLegNights(tripId: string, legId: string, nights: number) {
  const { rows, upsert } = getData();
  const trip = rows.trips[tripId];
  if (!trip) throw new Error('Viagem não encontrada');
  const stops = Object.values(rows.stops).filter((s) => s.trip_id === trip.id);
  const plan = planNightsChange({ trip, legs: tripLegs(trip.id), stops, legId, nights });
  if (plan.deltaDays === 0) return plan;
  upsert('trip_legs', plan.leg);
  for (const s of plan.stops) upsert('stops', s);
  if (plan.endDate !== trip.end_date) upsert('trips', { ...trip, end_date: plan.endDate });
  return plan;
}

export function renameLeg(leg: TripLeg, city: string) {
  const name = city.trim().slice(0, 80);
  if (!name) throw new Error('Escreva o nome da cidade');
  getData().upsert('trip_legs', { ...leg, city: name });
}

/** Troca a cidade de lugar na rota. As datas dos passeios não mudam. */
export function moveLeg(legs: TripLeg[], index: number, dir: -1 | 1) {
  const target = index + dir;
  if (target < 0 || target >= legs.length) return;
  const reordered = legs.slice();
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
  const { upsert } = getData();
  reordered.forEach((l, i) => {
    if (l.position !== i) upsert('trip_legs', { ...l, position: i });
  });
}

export function removeLeg(leg: TripLeg) {
  getData().remove('trip_legs', leg.id);
}

// ───────────────────────── gastos ─────────────────────────

export function saveExpense(input: Omit<Expense, 'updated_at'>) {
  return getData().upsert('expenses', input);
}

export function addPackingItem(tripId: string, name: string, category = 'geral') {
  return getData().upsert('packing_items', { id: newId(), trip_id: tripId, name: name.trim(), category, checked: false });
}

export function togglePacking(item: PackingItem) {
  getData().upsert('packing_items', { ...item, checked: !item.checked });
}

export const BASIC_PACKING: { category: string; items: string[] }[] = [
  { category: 'documentos', items: ['RG ou passaporte', 'Cartão do SUS / seguro viagem', 'Cartões e um pouco de dinheiro', 'Cópia dos documentos (foto no celular)'] },
  { category: 'roupas', items: ['Camisetas', 'Bermuda / calça leve', 'Casaco corta-vento', 'Roupa de banho', 'Chinelo', 'Tênis confortável', 'Roupas íntimas e meias'] },
  { category: 'higiene', items: ['Escova e pasta de dente', 'Protetor solar', 'Repelente', 'Toalha de secagem rápida', 'Remédios de uso pessoal'] },
  { category: 'eletrônicos', items: ['Carregador do celular', 'Power bank', 'Fone de ouvido', 'Adaptador de tomada'] },
  { category: 'hostel', items: ['Cadeado para locker', 'Tapa-olho e protetor auricular', 'Lanterna', 'Saco estanque / ziplocs'] },
];

export function addBasicPacking(tripId: string) {
  const existing = new Set(
    Object.values(getData().rows.packing_items)
      .filter((p) => p.trip_id === tripId)
      .map((p) => p.name.toLowerCase()),
  );
  let added = 0;
  for (const group of BASIC_PACKING) {
    for (const name of group.items) {
      if (existing.has(name.toLowerCase())) continue;
      addPackingItem(tripId, name, group.category);
      added++;
    }
  }
  return added;
}

export function savePlace(input: Omit<Place, 'updated_at' | 'created_by'> & { created_by?: string | null }) {
  const existing = getData().rows.places[input.id];
  return getData().upsert('places', { ...input, created_by: existing?.created_by ?? input.created_by ?? currentUserId() });
}

export function canEditPlace(place: Place) {
  const uid = currentUserId();
  return place.created_by == null || place.created_by === uid;
}

/** Denuncia um lugar do catálogo (golpe, não existe, spam...). Com 3 denúncias some para todos. */
export async function reportPlace(place: Place, reason: string) {
  if (!supabase) throw new Error('Supabase não configurado');
  const uid = currentUserId();
  if (!uid) throw new Error('Entre na sua conta para denunciar.');
  const { error } = await supabase.from('place_reports').insert({ place_id: place.id, user_id: uid, reason: reason.slice(0, 300) });
  // 23505 = já denunciou esse lugar antes: tudo bem
  if (error && error.code !== '23505') throw new Error(error.message);
  getData().hidePlace(place.id);
}

/** Só o dono da viagem: troca o código de convite (o antigo para de funcionar). */
export async function regenerateInviteCode(tripId: string) {
  if (!supabase) throw new Error('Supabase não configurado');
  const { data, error } = await supabase.rpc('regenerate_invite_code', { p_trip_id: tripId });
  if (error) throw new Error(error.message);
  await syncNow();
  return data as string;
}

/** Dono da viagem (ou viagem só no celular). */
export function isTripOwner(trip: Trip) {
  return trip.owner_id == null || trip.owner_id === currentUserId();
}

export function addPlaceToTrip(place: Place, tripId: string) {
  return saveStop({
    id: newId(),
    trip_id: tripId,
    title: place.name,
    city: place.city,
    date: null,
    kind: 'hospedagem',
    notes: [place.description, place.contact].filter(Boolean).join('\n') || null,
    lat: place.lat,
    lng: place.lng,
  });
}

// ───────────────────────── online ─────────────────────────

export async function fetchOpenMembers(code: string) {
  if (!supabase) throw new Error('Supabase não configurado');
  const { data, error } = await supabase.rpc('trip_open_members', { p_code: code });
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; name: string; trip_name: string }[];
}

export async function joinTrip(code: string, name: string, memberId: string | null) {
  if (!supabase) throw new Error('Supabase não configurado');
  const { data, error } = await supabase.rpc('join_trip', { p_code: code, p_name: name, p_member_id: memberId });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Código de convite não encontrado. Confira com quem te mandou.');
  if (name.trim()) getData().setMyName(name.trim());
  await syncNow();
  return data as string;
}

// ───────────────────────── orçamento ─────────────────────────

export function saveBudget(trip: Trip, total: number | null, daily: number | null) {
  getData().upsert('trips', { ...trip, budget_total: total, budget_daily: daily });
}

// ───────────────────────── carteira ─────────────────────────

export function useDocuments(tripId: string | undefined): TripDocument[] {
  const all = useData((s) => s.rows.documents);
  return useMemo(
    () =>
      Object.values(all)
        .filter((d) => d.trip_id === tripId)
        .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.title.localeCompare(b.title)),
    [all, tripId],
  );
}

export function saveDocument(input: Omit<TripDocument, 'updated_at' | 'owner_id'>) {
  const existing = getData().rows.documents[input.id];
  if (existing?.photo && existing.photo !== input.photo) discardPhotos([existing.photo]);
  return getData().upsert('documents', { ...input, owner_id: existing?.owner_id ?? currentUserId() });
}

export function deleteDocument(doc: TripDocument) {
  if (doc.photo) discardPhotos([doc.photo]);
  getData().remove('documents', doc.id);
}

// ───────────────────────── diário ─────────────────────────

export function useJournal(tripId: string | undefined): JournalEntry[] {
  const all = useData((s) => s.rows.journal_entries);
  return useMemo(
    () =>
      Object.values(all)
        .filter((j) => j.trip_id === tripId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.updated_at.localeCompare(a.updated_at)),
    [all, tripId],
  );
}

export function saveJournal(input: Omit<JournalEntry, 'updated_at'>) {
  const existing = getData().rows.journal_entries[input.id];
  if (existing) {
    const removed = existing.photos.filter((k) => !input.photos.includes(k));
    discardPhotos(removed);
  }
  return getData().upsert('journal_entries', input);
}

export function deleteJournal(entry: JournalEntry) {
  discardPhotos(entry.photos);
  getData().remove('journal_entries', entry.id);
}

// ───────────────────────── votação ─────────────────────────

export function usePolls(tripId: string | undefined): Poll[] {
  const all = useData((s) => s.rows.polls);
  return useMemo(
    () =>
      Object.values(all)
        .filter((p) => p.trip_id === tripId)
        .sort((a, b) => Number(a.closed) - Number(b.closed) || b.updated_at.localeCompare(a.updated_at)),
    [all, tripId],
  );
}

export function useVotes(tripId: string | undefined): PollVote[] {
  const all = useData((s) => s.rows.poll_votes);
  return useMemo(() => Object.values(all).filter((v) => v.trip_id === tripId), [all, tripId]);
}

export function createPoll(tripId: string, question: string, options: string[], createdBy: string | null) {
  return getData().upsert('polls', {
    id: newId(),
    trip_id: tripId,
    question: question.trim(),
    options: options.map((t, i) => ({ id: `o${i + 1}`, text: t.trim() })),
    created_by: createdBy,
    closed: false,
  });
}

/** Id do voto = hash de enquete + participante: votar de novo (até em outro celular) troca o voto. */
async function voteId(pollId: string, memberId: string) {
  const hex = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${pollId}:${memberId}`);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export async function vote(poll: Poll, memberId: string, optionId: string) {
  if (poll.closed) return;
  const id = await voteId(poll.id, memberId);
  const existing = getData().rows.poll_votes[id];
  if (existing?.option_id === optionId) {
    getData().remove('poll_votes', id); // tocar de novo tira o voto
    return;
  }
  getData().upsert('poll_votes', { id, poll_id: poll.id, trip_id: poll.trip_id, member_id: memberId, option_id: optionId });
}

export function closePoll(poll: Poll) {
  getData().upsert('polls', { ...poll, closed: true });
}

export function deletePoll(poll: Poll) {
  const votes = Object.values(getData().rows.poll_votes).filter((v) => v.poll_id === poll.id);
  for (const v of votes) getData().remove('poll_votes', v.id);
  getData().remove('polls', poll.id);
}

// ───────────────────────── explorar ─────────────────────────

/** Põe um lugar do "Descobrir" (OpenStreetMap) no roteiro, no dia escolhido (null = sem dia). */
export function addDiscoverToTrip(item: DiscoverItem, tripId: string, date: string | null, city?: string | null) {
  const notes = [item.label, item.openingHours ? `Horário: ${item.openingHours}` : null, item.website, item.phone].filter(Boolean).join('\n');
  return saveStop({
    id: newId(),
    trip_id: tripId,
    title: item.name.slice(0, 160),
    city: city ?? null,
    date,
    kind: categoryInfo(item.category).kind,
    notes: notes.slice(0, 3000) || null,
    lat: item.lat,
    lng: item.lng,
    source_url: `https://www.openstreetmap.org/${item.id.replace(/^osm\//, '')}`,
    source_label: 'OpenStreetMap',
  });
}

/** Põe uma atração no roteiro, "sem dia" se não vier dia, com foto e link da fonte quando houver. */
export function addAttractionToTrip(a: Attraction, tripId: string, summary?: string | null, city?: string | null, date: string | null = null) {
  const wiki = a.wikiLang && a.wikiTitle ? `https://${a.wikiLang}.wikipedia.org/wiki/${encodeURIComponent(a.wikiTitle.replace(/ /g, '_'))}` : null;
  const osm = a.osmId.startsWith('osm/') ? `https://www.openstreetmap.org/${a.osmId.slice(4)}` : null;
  return saveStop({
    id: newId(),
    trip_id: tripId,
    title: a.name.slice(0, 160),
    city: city ?? null,
    date,
    kind: kindFromAttraction(a.kind),
    notes: (summary ?? a.summary)?.slice(0, 3000) || null,
    lat: a.lat,
    lng: a.lng,
    photo_url: a.thumb,
    source_url: wiki ?? osm,
    source_label: wiki ? 'Wikipédia' : osm ? 'OpenStreetMap' : null,
  });
}
