import { supabase } from './supabase';

/**
 * Busca hostels e pousadas reais perto de um ponto usando o OpenStreetMap (API Overpass).
 * Chama o Overpass direto do celular e, se falhar, a Edge Function `nearby-hostels` (que guarda cache).
 * Grátis e sem chave. Os dados são colaborativos: alguns lugares podem faltar ou estar desatualizados.
 * Exige atribuição "© OpenStreetMap" na tela.
 */

import { fetchOverpass } from './discover';
import { buildQuery, parseElements, type NearbyPlace, type OsmElement } from './osm';

export * from './osm';

async function viaSupabase(lat: number, lng: number, radiusKm: number): Promise<OsmElement[]> {
  if (!supabase) throw new Error('sem supabase');
  const { data, error } = await supabase.functions.invoke('nearby-hostels', { body: { lat, lng, radiusKm } });
  if (error) {
    let msg = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      const body = ctx ? await ctx.json() : null;
      if (body?.error) msg = body.error;
    } catch {
      // mantém a mensagem original
    }
    throw new Error(msg);
  }
  return ((data as { elements?: OsmElement[] })?.elements ?? []) as OsmElement[];
}

/** Direto do celular, com os servidores em paralelo escalonado (ver `fetchOverpass`). */
async function direct(lat: number, lng: number, radiusKm: number, includePousadas: boolean): Promise<OsmElement[]> {
  return (await fetchOverpass(buildQuery(lat, lng, radiusKm * 1000, includePousadas))) as OsmElement[];
}

export async function searchNearby(
  lat: number,
  lng: number,
  radiusKm: number,
  includePousadas = true,
): Promise<NearbyPlace[]> {
  let elements: OsmElement[];
  try {
    // direto do celular primeiro: os servidores do OpenStreetMap recusam pedidos da nuvem do Supabase (403/406)
    elements = await direct(lat, lng, radiusKm, includePousadas);
  } catch (first) {
    // se falhar, tenta pela função do Supabase (tem cache de buscas antigas da região)
    try {
      if (!supabase) throw first;
      elements = await viaSupabase(lat, lng, radiusKm);
    } catch {
      throw new Error(
        first instanceof Error && first.name === 'AbortError'
          ? 'A busca demorou demais. Tente de novo ou aproxime o mapa.'
          : 'Não deu para buscar hostels agora. Confira a internet e tente de novo em alguns minutos.',
      );
    }
  }
  // a função devolve uma área um pouco maior (cache por região): corta no raio pedido
  return parseElements(elements, lat, lng).filter(
    (p) => p.distanceKm <= radiusKm * 1.05 && (includePousadas || p.kind === 'hostel'),
  );
}
