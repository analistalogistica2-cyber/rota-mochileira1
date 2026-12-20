import type { Attraction } from './attractions';
import { supabase } from './supabase';

/**
 * Busca de destino pela Edge Function `trip-destination` (supabase/functions/trip-destination):
 * - suggest: cidades, praias e ilhas enquanto a pessoa digita (destinos populares de mochilão primeiro);
 * - ideas:   lugares para conhecer no destino + média de diária de hostel;
 * - price:   só a média de diária de hostel perto de um ponto.
 */

export type DestinationPlace = { id: string; name: string; subtitle: string; kind: string; lat: number; lng: number };

export type HostelPrice = {
  city: string;
  state: string;
  distance_km: number;
  dorm_brl: number;
  private_brl: number | null;
  hostels_count: number | null;
  source: string;
  researched_at: string;
};

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Sem conexão com o servidor do app.');
  const { data, error } = await supabase.functions.invoke('trip-destination', { body });
  if (error) {
    let msg = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      const b = ctx ? await ctx.json() : null;
      if (b?.error) msg = b.error;
    } catch {
      // mantém a mensagem original
    }
    throw new Error(msg);
  }
  return data as T;
}

const num = (v: unknown) => (v == null ? null : Number(v));

function normalizePrice(p: HostelPrice | null | undefined): HostelPrice | null {
  if (!p) return null;
  return { ...p, dorm_brl: Number(p.dorm_brl), private_brl: num(p.private_brl), distance_km: Number(p.distance_km) };
}

export async function suggestDestinations(q: string): Promise<DestinationPlace[]> {
  const query = q.trim().slice(0, 80);
  if (query.length < 2) return [];
  const data = await invoke<{ places?: DestinationPlace[] }>({ action: 'suggest', q: query });
  return (data.places ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
}

export async function destinationIdeas(lat: number, lng: number): Promise<{ ideas: Attraction[]; price: HostelPrice | null; warning: string | null }> {
  const data = await invoke<{ ideas?: Attraction[]; price?: HostelPrice | null; warning?: string | null }>({ action: 'ideas', lat, lng });
  return { ideas: data.ideas ?? [], price: normalizePrice(data.price), warning: data.warning ?? null };
}

export async function hostelPrice(lat: number, lng: number): Promise<HostelPrice | null> {
  const data = await invoke<{ price?: HostelPrice | null }>({ action: 'price', lat, lng });
  return normalizePrice(data.price);
}
