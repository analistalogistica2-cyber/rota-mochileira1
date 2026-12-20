/**
 * Datas da viagem sem fuso: tudo em 'YYYY-MM-DD' calculado em UTC.
 * Calendário do mês, atalhos ("próximo fim de semana", "1 semana") e meses para a data flexível.
 */

const DAY_MS = 86_400_000;
export const MONTH_NAMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const WEEKDAY_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDaysIso(iso: string, days: number): string {
  return toIso(toMs(iso) + days * DAY_MS);
}

export function nightsBetween(start: string, end: string): number {
  return Math.round((toMs(end) - toMs(start)) / DAY_MS);
}

/** Primeiro dia do mês de uma data ('2027-01-17' -> '2027-01-01'). */
export function monthOf(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function addMonths(monthIso: string, n: number): string {
  const y = Number(monthIso.slice(0, 4));
  const m = Number(monthIso.slice(5, 7)) - 1 + n;
  const d = new Date(Date.UTC(y + Math.floor(m / 12), ((m % 12) + 12) % 12, 1));
  return toIso(d.getTime());
}

export function monthTitle(monthIso: string): string {
  return `${MONTH_NAMES[Number(monthIso.slice(5, 7)) - 1]} ${monthIso.slice(0, 4)}`;
}

/** Semanas do mês (domingo a sábado); null nos dias de fora do mês. */
export function monthGrid(monthIso: string): (string | null)[][] {
  const first = toMs(monthOf(monthIso));
  const startWeekday = new Date(first).getUTCDay();
  const daysInMonth = nightsBetween(monthOf(monthIso), addMonths(monthOf(monthIso), 1));
  const cells: (string | null)[] = [...Array(startWeekday).fill(null)];
  for (let d = 0; d < daysInMonth; d++) cells.push(toIso(first + d * DAY_MS));
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export type Range = { start: string | null; end: string | null };

/**
 * Toque no calendário: o 1º toque marca a ida; o 2º marca a volta (se for depois da ida);
 * tocar antes da ida, ou tocar de novo com as duas marcadas, recomeça pela ida.
 */
export function tapDay(range: Range, day: string): Range {
  if (!range.start || range.end) return { start: day, end: null };
  if (day < range.start) return { start: day, end: null };
  return { start: range.start, end: day };
}

export type DayState = 'start' | 'end' | 'single' | 'inside' | 'none';

export function dayState(range: Range, day: string): DayState {
  const { start, end } = range;
  if (!start) return 'none';
  if (day === start && (!end || end === start)) return 'single';
  if (day === start) return 'start';
  if (end && day === end) return 'end';
  if (end && day > start && day < end) return 'inside';
  return 'none';
}

export type Shortcut = { label: string; start: string; end: string };

/** Atalhos a partir de hoje: próximo fim de semana, feriadão (sex a seg), 1 e 2 semanas a partir do próximo sábado. */
export function shortcuts(today: string): Shortcut[] {
  const weekday = new Date(toMs(today)).getUTCDay(); // 0 = domingo
  const daysToSat = (6 - weekday + 7) % 7 || 7; // sempre o próximo sábado (não hoje)
  const sat = addDaysIso(today, daysToSat);
  return [
    { label: 'Próximo fim de semana', start: sat, end: addDaysIso(sat, 1) },
    { label: 'Feriadão (sex a seg)', start: addDaysIso(sat, -1), end: addDaysIso(sat, 2) },
    { label: '1 semana', start: sat, end: addDaysIso(sat, 7) },
    { label: '15 dias', start: sat, end: addDaysIso(sat, 14) },
  ];
}

/** Os próximos 12 meses, começando no atual, para a data flexível. */
export function nextMonths(today: string, count = 12): string[] {
  return Array.from({ length: count }, (_, i) => addMonths(monthOf(today), i));
}
