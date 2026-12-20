/**
 * Descobrir lugares no destino por categoria (praias, onde comer, noite, natureza, cultura, passeios)
 * com dados do OpenStreetMap (API Overpass). A busca sai do próprio celular: os servidores do
 * OpenStreetMap recusam pedidos vindos da nuvem do Supabase (erros 403/406 nos registros de 19/12).
 * Grátis, sem chave. Exige atribuição "© OpenStreetMap" na tela.
 * As partes puras (montar a busca, ler o resultado) não dependem do Expo e têm teste em tests/discover.test.ts.
 */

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

type OsmElement = { type: 'node' | 'way' | 'relation'; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

const FILTERS: Record<DiscoverCategory, string[]> = {
  praias: ['["natural"="beach"]'],
  comer: ['["amenity"~"^(restaurant|cafe|fast_food|ice_cream)$"]'],
  noite: ['["amenity"~"^(bar|pub|nightclub|biergarten)$"]'],
  natureza: ['["waterway"="waterfall"]', '["tourism"="viewpoint"]', '["natural"="peak"]', '["leisure"="nature_reserve"]', '["natural"="water"]["water"="lagoon"]'],
  cultura: ['["tourism"~"^(museum|gallery)$"]', '["historic"~"^(monument|fort|castle|church|building|memorial|ruins)$"]', '["amenity"="theatre"]'],
  passeios: ['["tourism"~"^(attraction|zoo|aquarium|theme_park)$"]', '["leisure"="park"]', '["amenity"="marketplace"]'],
};

/** Busca Overpass de uma categoria em volta do ponto. Só lugares com nome. */
export function buildDiscoverQuery(category: DiscoverCategory, lat: number, lng: number, radiusKm = categoryInfo(category).radiusKm): string {
  const around = `(around:${Math.round(radiusKm * 1000)},${lat.toFixed(5)},${lng.toFixed(5)})`;
  const parts = FILTERS[category].map((f) => `nwr${f}["name"]${around};`).join('');
  return `[out:json][timeout:25];(${parts});out tags center 250;`;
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
export function parseDiscover(category: DiscoverCategory, elements: OsmElement[], lat: number, lng: number, limit = 30): DiscoverItem[] {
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
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

/** Busca no Overpass direto do celular, tentando os servidores públicos em ordem. */
export async function fetchOverpass(query: string, timeoutMs = 25_000): Promise<OsmElement[]> {
  const errors: string[] = [];
  for (const url of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (text.trimStart().startsWith('<')) throw new Error('resposta em XML (servidor ocupado)');
      return (JSON.parse(text).elements ?? []) as OsmElement[];
    } catch (e) {
      errors.push(`${url.split('/')[2]}: ${e instanceof Error ? (e.name === 'AbortError' ? 'demorou demais' : e.message) : String(e)}`);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(errors.join(' | '));
}

export async function discover(category: DiscoverCategory, lat: number, lng: number): Promise<DiscoverItem[]> {
  const elements = await fetchOverpass(buildDiscoverQuery(category, lat, lng));
  return parseDiscover(category, elements, lat, lng);
}
