/**
 * Descobrir lugares no destino por categoria (praias, onde comer, noite, natureza, cultura, passeios).
 *
 * De onde vêm os lugares, nesta ordem:
 * 1. OpenStreetMap (API Overpass) direto do celular. Os servidores públicos são gratuitos e às vezes
 *    lentos ou cheios, então o app pede a um e, se ele não responder em poucos segundos, também ao
 *    próximo (o primeiro que responder vale).
 * 2. A Edge Function `discover`, que pergunta ao Overpass pelo servidor e guarda o resultado por
 *    14 dias para todo mundo (depois que um celular conseguiu, os outros recebem na hora).
 * 3. Para praias, natureza, cultura e passeios: as atrações da Wikipédia/Wikidata (função `attractions`).
 *
 * Grátis, sem chave. Exige atribuição "© OpenStreetMap" (ou Wikipédia) na tela.
 * As partes puras não dependem do Expo e têm teste em tests/discover.test.ts.
 */

import type { Attraction } from './attractions';
import type { StopKind } from './types';

export type DiscoverCategory = 'praias' | 'comer' | 'noite' | 'natureza' | 'cultura' | 'passeios';

export const CATEGORIES: { value: DiscoverCategory; label: string; icon: string; kind: StopKind; radiusKm: number; tip: string }[] = [
  { value: 'praias', label: 'Praias', icon: 'sunny-outline', kind: 'praia', radiusKm: 25, tip: 'Vá cedo nas mais famosas e leve água: muita praia não tem quiosque.' },
  { value: 'comer', label: 'Onde comer', icon: 'restaurant-outline', kind: 'comer', radiusKm: 6, tip: 'Prato feito e self-service por quilo são o jeito mais barato de comer bem.' },
  { value: 'noite', label: 'Noite', icon: 'moon-outline', kind: 'noite', radiusKm: 8, tip: 'Combine a volta antes de sair e prefira ir em grupo do hostel.' },
  { value: 'natureza', label: 'Natureza', icon: 'leaf-outline', kind: 'natureza', radiusKm: 30, tip: 'Trilha: saia cedo, avise alguém e baixe o mapa da região antes.' },
  { value: 'cultura', label: 'Cultura', icon: 'business-outline', kind: 'museu', radiusKm: 10, tip: 'Muitos museus têm um dia grátis na semana: vale conferir antes.' },
  { value: 'passeios', label: 'Passeios', icon: 'walk-outline', kind: 'passeio', radiusKm: 15, tip: 'Mercados e praças centrais costumam ter passeio grátis a pé.' },
];

export function categoryInfo(c: DiscoverCategory) {
  return CATEGORIES.find((x) => x.value === c) ?? CATEGORIES[0];
}

export type DiscoverItem = {
  id: string; // osm/node/123
  name: string;
  category: DiscoverCategory;
  /** "Restaurante · frutos do mar", "Cachoeira", "Museu" */
  label: string;
  lat: number;
  lng: number;
  distanceKm: number;
  website: string | null;
  phone: string | null;
  openingHours: string | null;
  /** Tem página na Wikipédia/Wikidata: costuma ser mais conhecido. */
  famous: boolean;
};

export type OsmElement = { type: 'node' | 'way' | 'relation'; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

const FILTERS: Record<DiscoverCategory, string[]> = {
  praias: ['["natural"="beach"]'],
  comer: ['["amenity"~"^(restaurant|cafe|fast_food|ice_cream)$"]'],
  noite: ['["amenity"~"^(bar|pub|nightclub|biergarten)$"]'],
  natureza: ['["waterway"="waterfall"]', '["tourism"="viewpoint"]', '["natural"="peak"]', '["leisure"="nature_reserve"]', '["natural"="water"]["water"="lagoon"]'],
  cultura: ['["tourism"~"^(museum|gallery)$"]', '["historic"~"^(monument|fort|castle|church|building|memorial|ruins)$"]', '["amenity"="theatre"]'],
  passeios: ['["tourism"~"^(attraction|zoo|aquarium|theme_park)$"]', '["leisure"="park"]', '["amenity"="marketplace"]'],
};

/** Retângulo (sul, oeste, norte, leste) que cobre o raio em volta do ponto. */
export function bboxAround(lat: number, lng: number, radiusKm: number): [number, number, number, number] {
  const dLat = radiusKm / 111.32;
  const dLng = radiusKm / (111.32 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
  return [lat - dLat, lng - dLng, lat + dLat, lng + dLng];
}

/**
 * Busca Overpass de uma categoria em volta do ponto. Só lugares com nome.
 * Usa retângulo em vez de `around`: o retângulo usa o índice do servidor e responde bem mais rápido;
 * o que fica fora do raio é cortado depois, em `parseDiscover`.
 */
export function buildDiscoverQuery(category: DiscoverCategory, lat: number, lng: number, radiusKm = categoryInfo(category).radiusKm): string {
  const box = `(${bboxAround(lat, lng, radiusKm)
    .map((n) => n.toFixed(4))
    .join(',')})`;
  const parts = FILTERS[category].map((f) => `nwr${f}["name"]${box};`).join('');
  return `[out:json][timeout:20];(${parts});out tags center 400;`;
}

const CUISINE: Record<string, string> = {
  seafood: 'frutos do mar',
  fish: 'peixe',
  regional: 'regional',
  brazilian: 'brasileira',
  pizza: 'pizza',
  italian: 'italiana',
  japanese: 'japonesa',
  sushi: 'sushi',
  burger: 'hambúrguer',
  vegetarian: 'vegetariana',
  vegan: 'vegana',
  coffee_shop: 'café',
  barbecue: 'churrasco',
  steak_house: 'churrasco',
  ice_cream: 'sorvete',
  arab: 'árabe',
  mexican: 'mexicana',
  bakery: 'padaria',
  sandwich: 'sanduíche',
  acai: 'açaí',
};

const TYPE_PT: Record<string, string> = {
  restaurant: 'Restaurante',
  cafe: 'Café',
  fast_food: 'Lanchonete',
  ice_cream: 'Sorveteria',
  bar: 'Bar',
  pub: 'Bar',
  nightclub: 'Balada',
  biergarten: 'Cervejaria',
  beach: 'Praia',
  waterfall: 'Cachoeira',
  viewpoint: 'Mirante',
  peak: 'Morro / pico',
  nature_reserve: 'Reserva natural',
  lagoon: 'Lagoa',
  museum: 'Museu',
  gallery: 'Galeria',
  theatre: 'Teatro',
  monument: 'Monumento',
  fort: 'Forte',
  castle: 'Castelo',
  church: 'Igreja histórica',
  building: 'Prédio histórico',
  memorial: 'Memorial',
  ruins: 'Ruínas',
  attraction: 'Atração',
  zoo: 'Zoológico',
  aquarium: 'Aquário',
  theme_park: 'Parque temático',
  park: 'Parque',
  marketplace: 'Mercado',
};

function km(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function labelOf(t: Record<string, string>): string {
  const type = t.amenity ?? t.waterway ?? t.tourism ?? t.historic ?? (t.water === 'lagoon' ? 'lagoon' : undefined) ?? t.natural ?? t.leisure ?? '';
  const base = TYPE_PT[type] ?? 'Lugar';
  const cuisines = (t.cuisine ?? '')
    .split(/[;,]/)
    .map((c) => CUISINE[c.trim().toLowerCase()])
    .filter(Boolean)
    .slice(0, 2);
  return cuisines.length ? `${base} · ${cuisines.join(', ')}` : base;
}

const https = (u: string | undefined) => (u && /^https:\/\//i.test(u.trim()) && u.length <= 400 ? u.trim() : u && /^www\./i.test(u.trim()) ? `https://${u.trim()}` : null);

/** Lê a resposta do Overpass: tira repetidos, calcula distância e põe os mais conhecidos e completos primeiro. */
export function parseDiscover(
  category: DiscoverCategory,
  elements: OsmElement[],
  lat: number,
  lng: number,
  limit = 30,
  radiusKm = categoryInfo(category).radiusKm,
): DiscoverItem[] {
  const seen = new Set<string>();
  const items: (DiscoverItem & { score: number })[] = [];
  for (const el of elements) {
    const t = el.tags ?? {};
    const name = (t['name:pt'] ?? t.name ?? '').trim();
    const pLat = el.lat ?? el.center?.lat;
    const pLng = el.lon ?? el.center?.lon;
    if (!name || pLat == null || pLng == null) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const famous = !!(t.wikidata || t.wikipedia);
    const website = https(t.website ?? t['contact:website']);
    const openingHours = t.opening_hours ?? null;
    const distanceKm = km(lat, lng, pLat, pLng);
    if (distanceKm > radiusKm) continue; // canto do retângulo
    // conhecido e com informação primeiro; perto de você desempata
    const score = (famous ? 4 : 0) + (website ? 1 : 0) + (openingHours ? 1 : 0) + (t.cuisine ? 0.5 : 0) - distanceKm / 10;
    items.push({
      id: `osm/${el.type}/${el.id}`,
      name: name.slice(0, 160),
      category,
      label: labelOf(t),
      lat: pLat,
      lng: pLng,
      distanceKm,
      website,
      phone: t.phone ?? t['contact:phone'] ?? null,
      openingHours,
      famous,
      score,
    });
  }
  return items
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score: _score, ...rest }) => rest);
}

export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

type FetchLike = (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'text'>>;

/**
 * Pergunta ao Overpass direto do celular. Começa por um servidor e, a cada `staggerMs` sem resposta,
 * chama também o próximo; o primeiro que responder bem vale e os outros são cancelados.
 * Assim um servidor lento não segura a busca (antes: até 20 s por servidor, um depois do outro).
 */
export function fetchOverpass(
  query: string,
  { totalMs = 30_000, staggerMs = 4_000, endpoints = OVERPASS_ENDPOINTS, fetchFn = fetch as unknown as FetchLike } = {},
): Promise<OsmElement[]> {
  return new Promise((resolve, reject) => {
    const controllers: AbortController[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    const errors: string[] = [];
    let settled = false;
    let started = 0;
    let failed = 0;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      timers.forEach(clearTimeout);
      controllers.forEach((c) => c.abort());
      fn();
    };
    const host = (u: string) => u.split('/')[2];
    const fail = (url: string, msg: string) => {
      errors.push(`${host(url)}: ${msg}`);
      failed += 1;
      if (started < endpoints.length) startNext(); // não espera o intervalo: já tenta o próximo
      else if (failed === endpoints.length) finish(() => reject(new Error(errors.join(' | '))));
    };
    const startNext = () => {
      if (settled || started >= endpoints.length) return;
      const url = endpoints[started++];
      const controller = new AbortController();
      controllers.push(controller);
      fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': 'RotaMochileira/1.0 (app de mochileiros)',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      })
        .then(async (res) => {
          const text = await res.text();
          if (settled) return;
          if (!res.ok) return fail(url, `HTTP ${res.status}`);
          if (text.trimStart().startsWith('<')) return fail(url, 'servidor ocupado');
          let elements: OsmElement[];
          try {
            elements = (JSON.parse(text).elements ?? []) as OsmElement[];
          } catch {
            return fail(url, 'resposta inválida');
          }
          finish(() => resolve(elements));
        })
        .catch((e: unknown) => {
          if (!settled) fail(url, e instanceof Error && e.name !== 'AbortError' ? e.message : 'não respondeu');
        });
      if (started < endpoints.length) timers.push(setTimeout(startNext, staggerMs));
    };

    timers.push(
      setTimeout(() => {
        const silent = endpoints.slice(0, started).map(host).filter((h) => !errors.some((e) => e.startsWith(h)));
        finish(() => reject(new Error([...errors, ...silent.map((h) => `${h}: não respondeu em ${Math.round(totalMs / 1000)} s`)].join(' | '))));
      }, totalMs),
    );
    startNext();
  });
}

/** Que tipos de atração da Wikipédia servem para cada categoria (reserva quando o Overpass falha). */
const FROM_ATTRACTIONS: Partial<Record<DiscoverCategory, Attraction['kind'][]>> = {
  praias: ['praia'],
  natureza: ['natureza', 'mirante'],
  cultura: ['museu', 'historia'],
  passeios: ['atracao', 'mirante', 'historia'],
};
const ATTRACTION_LABEL: Record<Attraction['kind'], string> = {
  praia: 'Praia',
  mirante: 'Mirante',
  museu: 'Museu',
  historia: 'Lugar histórico',
  natureza: 'Natureza',
  atracao: 'Atração',
};

export function hasAttractionFallback(category: DiscoverCategory): boolean {
  return category in FROM_ATTRACTIONS;
}

/** Converte atrações da Wikipédia em itens da categoria (mais perto primeiro, com foto ou artigo antes). */
export function fromAttractions(category: DiscoverCategory, list: Attraction[], limit = 30): DiscoverItem[] {
  const kinds = FROM_ATTRACTIONS[category];
  if (!kinds) return [];
  return list
    .filter((a) => kinds.includes(a.kind))
    .map((a) => ({ a, score: (a.wikiTitle ? 2 : 0) + (a.thumb ? 1 : 0) - a.distanceKm / 10 }))
    .sort((x, y) => y.score - x.score)
    .slice(0, limit)
    .map(({ a }) => ({
      id: a.osmId,
      name: a.name,
      category,
      label: a.summary && a.summary.length <= 60 ? a.summary : ATTRACTION_LABEL[a.kind],
      lat: a.lat,
      lng: a.lng,
      distanceKm: a.distanceKm,
      website: a.wikiLang && a.wikiTitle ? `https://${a.wikiLang}.wikipedia.org/wiki/${encodeURIComponent(a.wikiTitle.replace(/ /g, '_'))}` : null,
      phone: null,
      openingHours: null,
      famous: !!a.wikiTitle,
    }));
}

/** Link da fonte de um item: OpenStreetMap (osm/node/1) ou Wikidata (wd/Q1). */
export function sourceOf(item: Pick<DiscoverItem, 'id' | 'website'>): { url: string | null; label: string } {
  if (item.id.startsWith('osm/')) return { url: `https://www.openstreetmap.org/${item.id.slice(4)}`, label: 'OpenStreetMap' };
  if (item.id.startsWith('wd/')) return { url: item.website ?? `https://www.wikidata.org/wiki/${item.id.slice(3)}`, label: item.website ? 'Wikipédia' : 'Wikidata' };
  return { url: item.website, label: 'Wikipédia' };
}

export type DiscoverSources = {
  /** Edge Function `discover`: Overpass pelo servidor, com cache compartilhado. */
  server?: (category: DiscoverCategory, lat: number, lng: number) => Promise<OsmElement[]>;
  /** Edge Function `attractions`: Wikipédia/Wikidata. */
  attractions?: (lat: number, lng: number, radiusKm: number) => Promise<Attraction[]>;
};

/**
 * Lugares de uma categoria: Overpass direto, depois o servidor, depois a Wikipédia.
 * Só dá erro se todos falharem (a mensagem junta o motivo de cada um).
 */
export async function discover(category: DiscoverCategory, lat: number, lng: number, sources: DiscoverSources = {}): Promise<DiscoverItem[]> {
  const errors: string[] = [];
  try {
    return parseDiscover(category, await fetchOverpass(buildDiscoverQuery(category, lat, lng)), lat, lng);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  }
  if (sources.server) {
    try {
      return parseDiscover(category, await sources.server(category, lat, lng), lat, lng);
    } catch (e) {
      errors.push(`servidor: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (sources.attractions && hasAttractionFallback(category)) {
    try {
      const items = fromAttractions(category, await sources.attractions(lat, lng, Math.min(15, categoryInfo(category).radiusKm)));
      if (items.length) return items;
      errors.push('Wikipédia: nada encontrado');
    } catch (e) {
      errors.push(`Wikipédia: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new Error(errors.join(' | '));
}
