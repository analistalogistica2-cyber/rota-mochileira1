export function formatMoney(value: number, currency = 'BRL'): string {
  try {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2).replace('.', ',')}`;
  }
}

/** "1.234,56" | "1234.56" | "12,5" -> número (ou NaN) */
export function parseMoney(text: string): number {
  const clean = text.trim().replace(/[^\d,.-]/g, '');
  if (!clean) return NaN;
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  return Math.round(Number(normalized) * 100) / 100;
}

/** ISO (YYYY-MM-DD) -> dd/mm/aaaa */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return '';
  return `${d}/${m}/${y}`;
}

/** dd/mm/aaaa (ou dd/mm/aa) -> ISO; vazio -> null; inválido -> undefined */
export function parseDate(text: string): string | null | undefined {
  const t = text.trim();
  if (!t) return null;
  const match = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (!match) return undefined;
  const d = Number(match[1]);
  const m = Number(match[2]);
  let y = Number(match[3]);
  if (y < 100) y += 2000;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Máscara simples enquanto digita: 18122026 -> 18/12/2026 */
export function maskDate(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function tripDays(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  const ms = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`);
  if (Number.isNaN(ms) || ms < 0) return null;
  return Math.round(ms / 86400000) + 1;
}

/** "Faltam 12 dias", "Dia 3 de 12", "Terminou" — para mostrar na capa da viagem. */
export function tripStatus(start: string | null, end: string | null): { label: string; kind: 'soon' | 'now' | 'past' | 'none' } {
  if (!start) return { label: 'Sem data', kind: 'none' };
  const today = Date.parse(`${todayIso()}T00:00:00Z`);
  const s = Date.parse(`${start}T00:00:00Z`);
  const e = end ? Date.parse(`${end}T00:00:00Z`) : s;
  const day = 86400000;
  if (today < s) {
    const n = Math.round((s - today) / day);
    return { label: n === 1 ? 'Amanhã!' : `Faltam ${n} dias`, kind: 'soon' };
  }
  if (today <= e) {
    const total = Math.round((e - s) / day) + 1;
    const cur = Math.round((today - s) / day) + 1;
    return { label: `Dia ${cur} de ${total}`, kind: 'now' };
  }
  return { label: 'Concluída', kind: 'past' };
}

/** "18 dez" */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const [, m, d] = iso.slice(0, 10).split('-');
  return `${Number(d)} ${months[Number(m) - 1] ?? ''}`;
}
