import { searchAttractions } from '@/lib/attractions';
import type { DiscoverCategory, DiscoverSources, OsmElement } from '@/lib/discover';
import { supabase } from '@/lib/supabase';

/** Overpass pela Edge Function `discover` (resultado em cache por 14 dias para todos). */
async function viaServer(category: DiscoverCategory, lat: number, lng: number): Promise<OsmElement[]> {
  if (!supabase) throw new Error('sem .env');
  const { data, error } = await supabase.functions.invoke('discover', { body: { category, lat, lng } });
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
  const elements = (data as { elements?: unknown })?.elements;
  if (!Array.isArray(elements)) throw new Error('resposta sem lugares');
  return elements as OsmElement[];
}

/** Reservas do Descobrir quando o Overpass direto falha. Sem .env, só o direto funciona. */
export function discoverSources(): DiscoverSources {
  if (!supabase) return {};
  return { server: viaServer, attractions: searchAttractions };
}
