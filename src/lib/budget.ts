/**
 * "Livre hoje": quanto a pessoa ainda pode gastar hoje sem estourar o combinado.
 * Com limite por dia, é o limite menos o que já foi hoje. Sem limite por dia mas com total,
 * divide o que sobra do total (sem contar hoje) pelos dias que faltam, contando hoje.
 */
export type FreeToday = { limit: number; free: number; from: 'daily' | 'total' };

export function freeToday(input: {
  daily: number | null;
  total: number | null;
  mine: number;
  mineToday: number;
  /** dias que faltam contando hoje; null quando a viagem não tem data de volta */
  daysLeft: number | null;
}): FreeToday | null {
  const { daily, total, mine, mineToday, daysLeft } = input;
  const round = (v: number) => Math.round(v * 100) / 100;
  if (daily && daily > 0) return { limit: daily, free: round(daily - mineToday), from: 'daily' };
  if (total && total > 0 && daysLeft && daysLeft > 0) {
    const limit = round((total - (mine - mineToday)) / daysLeft);
    return { limit, free: round(limit - mineToday), from: 'total' };
  }
  return null;
}

/** Hospedagem estimada: diária de hostel × noites. */
export function lodgingEstimate(nightly: number | null | undefined, nights: number | null | undefined): number | null {
  if (!nightly || !nights || nightly <= 0 || nights <= 0) return null;
  return Math.round(nightly * nights);
}
