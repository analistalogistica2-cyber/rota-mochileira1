import type { Stop, Trip, TripLeg } from './types';

/**
 * Rota multi-cidade: cada viagem é uma sequência de cidades com número de noites.
 * As datas de cada cidade não são guardadas; saem da data de ida somada às noites
 * das cidades anteriores. O dia de saída de uma cidade é o dia de chegada na próxima.
 *
 * A mesma regra existe no banco (public.set_leg_nights). O app aplica a versão daqui
 * porque precisa funcionar offline; as mudanças sobem pela fila de sincronização.
 * Ordem oficial das cidades: (position, id), igual ao banco.
 */

export type LegWithDates = TripLeg & { checkIn: string; checkOut: string };

export type NightsPlan = {
  leg: TripLeg;
  /** Passeios que mudam de data (já com a data nova). */
  stops: Stop[];
  /** Nova data de volta da viagem (null continua null). */
  endDate: string | null;
  deltaDays: number;
  /** Passeios que ficaram nos dias cortados ao diminuir noites; não são movidos. */
  overlapping: number;
};

const DAY_MS = 86_400_000;
export const MAX_NIGHTS = 365;

/** Soma dias a uma data YYYY-MM-DD em UTC, para o fuso do celular não comer um dia. */
export function addDays(isoDate: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) throw new Error(`Data inválida: ${isoDate}`);
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function isValidNights(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= MAX_NIGHTS;
}

export function sortLegs<T extends Pick<TripLeg, 'id' | 'position'>>(legs: readonly T[]): T[] {
  return [...legs].sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Entrada e saída de cada cidade. Sem data de ida (datas flexíveis), devolve null. */
export function legDates(startDate: string | null, legs: readonly TripLeg[]): LegWithDates[] | null {
  if (!startDate) return null;
  let cursor = startDate;
  return sortLegs(legs).map((leg) => {
    const checkIn = cursor;
    cursor = addDays(checkIn, leg.nights);
    return { ...leg, checkIn, checkOut: cursor };
  });
}

export function totalNights(legs: readonly Pick<TripLeg, 'nights'>[]): number {
  return legs.reduce((sum, l) => sum + l.nights, 0);
}

/** "Rio 3 → Paraty 2 → Salvador 4" para o painel da viagem. */
export function routeSummary(legs: readonly TripLeg[]): string {
  return sortLegs(legs)
    .map((l) => `${l.city} ${l.nights}`)
    .join(' → ');
}

/**
 * Calcula o que muda quando uma cidade passa a ter `nights` noites:
 * os passeios com data a partir do dia de saída antigo andam junto (para frente ou para trás)
 * e a data de volta também. Não altera nada; quem chama grava o resultado.
 */
export function planNightsChange(input: {
  trip: Pick<Trip, 'start_date' | 'end_date'>;
  legs: readonly TripLeg[];
  stops: readonly Stop[];
  legId: string;
  nights: number;
}): NightsPlan {
  const { trip, legs, stops, legId, nights } = input;
  if (!isValidNights(nights)) throw new Error(`O número de noites precisa ficar entre 1 e ${MAX_NIGHTS}`);

  const ordered = sortLegs(legs);
  const index = ordered.findIndex((l) => l.id === legId);
  if (index < 0) throw new Error('Cidade não encontrada');

  const current = ordered[index];
  const deltaDays = nights - current.nights;
  const leg = { ...current, nights };
  const unchanged = { leg, stops: [], endDate: trip.end_date, deltaDays, overlapping: 0 };
  if (deltaDays === 0 || !trip.start_date) return unchanged;

  const oldEnd = addDays(trip.start_date, totalNights(ordered.slice(0, index)) + current.nights);
  const newEnd = addDays(oldEnd, deltaDays);

  const overlapping =
    deltaDays < 0 ? stops.filter((s) => s.date != null && s.date >= newEnd && s.date < oldEnd).length : 0;

  const moved = stops
    .filter((s) => s.date != null && s.date >= oldEnd)
    .map((s) => ({ ...s, date: addDays(s.date as string, deltaDays) }));

  return {
    leg,
    stops: moved,
    endDate: trip.end_date ? addDays(trip.end_date, deltaDays) : null,
    deltaDays,
    overlapping,
  };
}
