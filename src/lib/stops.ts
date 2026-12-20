import type { Stop, StopKind, Trip } from './types';

/**
 * Roteiro por dia: paradas agrupadas pelo dia da viagem, em ordem de horário,
 * e uma lista "Sem dia" com os lugares salvos para encaixar depois.
 * Sem dependência do Expo, para dar para testar com `npm test`.
 */

export const STOP_KINDS: { value: StopKind; label: string; icon: string }[] = [
  { value: 'passeio', label: 'Passeio', icon: 'walk-outline' },
  { value: 'praia', label: 'Praia', icon: 'sunny-outline' },
  { value: 'natureza', label: 'Natureza', icon: 'leaf-outline' },
  { value: 'museu', label: 'Museu', icon: 'business-outline' },
  { value: 'comer', label: 'Comer', icon: 'restaurant-outline' },
  { value: 'noite', label: 'Noite', icon: 'moon-outline' },
  { value: 'transporte', label: 'Transporte', icon: 'bus-outline' },
  { value: 'hospedagem', label: 'Hospedagem', icon: 'bed-outline' },
  { value: 'outro', label: 'Outro', icon: 'ellipse-outline' },
];

const KIND_SET = new Set<string>(STOP_KINDS.map((k) => k.value));

export function isStopKind(v: unknown): v is StopKind {
  return typeof v === 'string' && KIND_SET.has(v);
}

export function kindInfo(kind: StopKind | null | undefined) {
  return STOP_KINDS.find((k) => k.value === kind) ?? STOP_KINDS[0];
}

/** Tipos das atrações (Explorar / sugestões do destino) para o tipo da parada. */
export function kindFromAttraction(kind: string): StopKind {
  if (kind === 'praia') return 'praia';
  if (kind === 'museu') return 'museu';
  if (kind === 'natureza' || kind === 'mirante') return 'natureza';
  return 'passeio';
}

/** "9", "9h", "930", "9:30", "09h30" -> "09:30"; vazio -> null; inválido -> undefined. */
export function parseTime(text: string): string | null | undefined {
  const t = text.trim().toLowerCase().replace(/\s/g, '');
  if (!t) return null;
  const m = t.match(/^(\d{1,2})(?:[:h.]?(\d{2}))?h?$/);
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Máscara enquanto digita: 930 -> 09:30, 1415 -> 14:15. */
export function maskTime(text: string): string {
  const d = text.replace(/\D/g, '').slice(0, 4);
  if (d.length <= 2) return d;
  return `${d.slice(0, d.length - 2)}:${d.slice(-2)}`;
}

/** Só aceita link https e dentro do limite do banco; o resto vira null. */
export function safeHttps(url: string | null | undefined, max = 400): string | null {
  if (!url) return null;
  const u = url.trim();
  return /^https:\/\//i.test(u) && u.length <= max ? u : null;
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DAY_MS = 86_400_000;

const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** "sáb, 11 jan" */
export function dayLabel(iso: string): string {
  const d = new Date(toUtc(iso));
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export type DayGroup = {
  /** null = "Sem dia" */
  date: string | null;
  /** Dia 1, 2, 3... da viagem (null fora das datas da viagem ou em "Sem dia"). */
  number: number | null;
  label: string;
  stops: Stop[];
};

function byTimeThenPosition(a: Stop, b: Stop) {
  // sem horário vai para o fim do dia, na ordem em que foi colocado
  if (a.time && b.time && a.time !== b.time) return a.time.localeCompare(b.time);
  if (a.time && !b.time) return -1;
  if (!a.time && b.time) return 1;
  return a.position - b.position;
}

/**
 * Agrupa as paradas por dia. Com data de ida e volta, todos os dias da viagem aparecem
 * (mesmo vazios, para planejar). Paradas com data fora da viagem também aparecem, no seu dia.
 * "Sem dia" vem por último e só se tiver algum lugar salvo.
 */
export function groupByDay(trip: Pick<Trip, 'start_date' | 'end_date'>, stops: readonly Stop[]): DayGroup[] {
  const byDate = new Map<string, Stop[]>();
  const undated: Stop[] = [];
  for (const s of stops) {
    if (!s.date) undated.push(s);
    else byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
  }

  const dates = new Set(byDate.keys());
  const start = trip.start_date;
  if (start) {
    const end = trip.end_date && trip.end_date >= start ? trip.end_date : start;
    // limite de segurança: viagens muito longas não geram centenas de dias vazios
    const last = Math.min(toUtc(end), toUtc(start) + 120 * DAY_MS);
    for (let ms = toUtc(start); ms <= last; ms += DAY_MS) dates.add(fromUtc(ms));
  }

  const groups: DayGroup[] = [...dates].sort().map((date) => {
    const n = start ? Math.round((toUtc(date) - toUtc(start)) / DAY_MS) + 1 : null;
    const inTrip = n != null && n >= 1 && (!trip.end_date || date <= trip.end_date);
    return {
      date,
      number: inTrip ? n : null,
      label: dayLabel(date),
      stops: (byDate.get(date) ?? []).slice().sort(byTimeThenPosition),
    };
  });

  if (undated.length) groups.push({ date: null, number: null, label: 'Sem dia', stops: undated.slice().sort((a, b) => a.position - b.position) });
  return groups;
}
