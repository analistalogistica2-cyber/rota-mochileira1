import { supabase } from './supabase';

/**
 * Atrações perto de você (Wikidata + Wikipédia), pela Edge Function `attractions`.
 * Textos e fotos são da Wikipédia / Wikimedia Commons (licenças livres, com crédito na tela).
 */

export type AttractionKind = 'praia' | 'mirante' | 'museu' | 'historia' | 'natureza' | 'atracao';

export type Attraction = {
  osmId: string; // id único (wd/Q123 ou wiki/123)
  name: string;
  kind: AttractionKind;
  lat: number;
  lng: number;
  distanceKm: number;
  wikiLang: string | null;
  wikiTitle: string | null;
  wikidata: string | null;
  thumb: string | null;
  summary: string | null;
};

export type AttractionDetails = {
  title: string;
  extract: string | null;
  url: string;
  photos: { url: string; credit: string | null }[];
};

export const KIND_LABELS: Record<AttractionKind, { one: string; many: string }> = {
  praia: { one: 'Praia', many: 'Praias' },
  mirante: { one: 'Mirante', many: 'Mirantes' },
  museu: { one: 'Museu', many: 'Museus' },
  historia: { one: 'História', many: 'História' },
  natureza: { one: 'Natureza', many: 'Natureza' },
  atracao: { one: 'Atração', many: 'Outras' },
};

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371;
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** "650 m, uns 9 min a pé" / "3,2 km" */
export function walkLabel(km: number): string {
  if (km < 1) {
    const min = Math.max(1, Math.round((km / 4.5) * 60));
    return `${Math.round((km * 1000) / 10) * 10} m, uns ${min} min a pé`;
  }
  if (km <= 3) return `${km.toFixed(1).replace('.', ',')} km, uns ${Math.round((km / 4.5) * 60)} min a pé`;
  return `${km.toFixed(1).replace('.', ',')} km`;
}

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Configure o Supabase (.env) para usar o Explorar.');
  const { data, error } = await supabase.functions.invoke('attractions', { body });
  if (error) {
    let msg = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      const b = ctx ? await ctx.json() : null;
      if (b?.error) msg = b.error;
    } catch {
      // mantém
    }
    throw new Error(msg);
  }
  return data as T;
}

/** Busca e recalcula a distância a partir de onde você está. */
export async function searchAttractions(lat: number, lng: number, radiusKm: number): Promise<Attraction[]> {
  const data = await invoke<{ items?: Attraction[] }>({ action: 'search', lat, lng, radiusKm });
  return (data.items ?? [])
    .map((a) => ({ ...a, distanceKm: distanceKm(lat, lng, a.lat, a.lng) }))
    .filter((a) => a.distanceKm <= radiusKm * 1.05);
}

export async function getAttractionDetails(a: Pick<Attraction, 'wikiLang' | 'wikiTitle' | 'wikidata'>): Promise<AttractionDetails | null> {
  if (a.wikiTitle) {
    const d = await invoke<{ details: AttractionDetails | null }>({ action: 'details', lang: a.wikiLang ?? 'pt', title: a.wikiTitle });
    return d.details;
  }
  if (a.wikidata) {
    const d = await invoke<{ details: AttractionDetails | null }>({ action: 'details', wikidata: a.wikidata });
    return d.details;
  }
  return null;
}
