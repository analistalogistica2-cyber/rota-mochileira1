// Edge Function: lugares de uma categoria (praias, onde comer, noite, natureza, cultura, passeios)
// no OpenStreetMap (Overpass), para quando a busca direto do celular falha.
// O resultado fica 14 dias em cache (tabela nearby_cache) numa célula de ~5 km: depois que uma
// busca deu certo, todo mundo que for para a mesma cidade recebe na hora, mesmo com o Overpass cheio.
// Os filtros abaixo são os mesmos de src/lib/discover.ts (FILTERS e radiusKm): mude os dois juntos.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const ENDPOINTS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
const UA = 'RotaMochileira/1.0 (app de mochileiros; descobrir lugares no destino)';
const CACHE_DAYS = 14;
const CELL = 0.05; // graus (~5,5 km)
const ALLOWED_KEYS = new Set(
  [Deno.env.get('SUPABASE_ANON_KEY'), Deno.env.get('APP_PUBLISHABLE_KEY'), 'sb_publishable_hRyEt0lQQbbHHIOT7HK2TA_jWGXUzk2'].filter(Boolean) as string[],
);

const CATEGORIES: Record<string, { radiusKm: number; filters: string[] }> = {
  praias: { radiusKm: 25, filters: ['["natural"="beach"]'] },
  comer: { radiusKm: 6, filters: ['["amenity"~"^(restaurant|cafe|fast_food|ice_cream)$"]'] },
  noite: { radiusKm: 8, filters: ['["amenity"~"^(bar|pub|nightclub|biergarten)$"]'] },
  natureza: {
    radiusKm: 30,
    filters: ['["waterway"="waterfall"]', '["tourism"="viewpoint"]', '["natural"="peak"]', '["leisure"="nature_reserve"]', '["natural"="water"]["water"="lagoon"]'],
  },
  cultura: { radiusKm: 10, filters: ['["tourism"~"^(museum|gallery)$"]', '["historic"~"^(monument|fort|castle|church|building|memorial|ruins)$"]', '["amenity"="theatre"]'] },
  passeios: { radiusKm: 15, filters: ['["tourism"~"^(attraction|zoo|aquarium|theme_park)$"]', '["leisure"="park"]', '["amenity"="marketplace"]'] },
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
/** Frase do erro dentro da página XHTML do Overpass ("Error: runtime error: ..."). */
function overpassError(text: string): string {
  const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const m = plain.match(/Error\s*:\s*(.{0,200})/i);
  return (m ? m[1] : plain.slice(-160)).trim();
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function buildQuery(filters: string[], lat: number, lng: number, radiusKm: number) {
  const dLat = radiusKm / 111.32;
  const dLng = radiusKm / (111.32 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
  const box = `(${[lat - dLat, lng - dLng, lat + dLat, lng + dLng].map((n) => n.toFixed(4)).join(',')})`;
  return `[out:json][timeout:20];(${filters.map((f) => `nwr${f}["name"]${box};`).join('')});out tags center 600;`;
}

/** Servidores em paralelo escalonado: um novo a cada 3 s sem resposta; o primeiro que responder vale. */
function fetchOverpass(query: string, totalMs = 28_000, staggerMs = 3_000): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const controllers: AbortController[] = [];
    const timers: number[] = [];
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
    const fail = (url: string, msg: string) => {
      errors.push(`${url.split('/')[2]} ${msg}`);
      failed += 1;
      if (started < ENDPOINTS.length) startNext();
      else if (failed === ENDPOINTS.length) finish(() => reject(new Error(errors.join(' | '))));
    };
    const startNext = () => {
      if (settled || started >= ENDPOINTS.length) return;
      const url = ENDPOINTS[started++];
      const controller = new AbortController();
      controllers.push(controller);
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': UA, Referer: 'https://rotamochileira.app/' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      })
        .then(async (res) => {
          const text = await res.text();
          if (settled) return;
          if (!res.ok) return fail(url, `HTTP ${res.status} ${overpassError(text)}`);
          try {
            const data = JSON.parse(text);
            if (!Array.isArray(data.elements)) throw new Error('sem elements');
            finish(() => resolve(data.elements));
          } catch {
            fail(url, `erro do Overpass: ${overpassError(text)}`);
          }
        })
        .catch((e) => !settled && fail(url, e instanceof Error ? e.message : String(e)));
      if (started < ENDPOINTS.length) timers.push(setTimeout(startNext, staggerMs));
    };
    timers.push(setTimeout(() => finish(() => reject(new Error(`${errors.join(' | ') || 'sem resposta'} (limite de ${totalMs / 1000} s)`))), totalMs));
    startNext();
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);
  if (!ALLOWED_KEYS.has(req.headers.get('apikey') ?? '')) return json({ error: 'chave inválida' }, 401);

  let body: { category?: string; lat?: number; lng?: number };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }
  const category = String(body.category ?? '');
  const info = Object.hasOwn(CATEGORIES, category) ? CATEGORIES[category] : null;
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (!info) return json({ error: 'categoria inválida' }, 400);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return json({ error: 'lat/lng inválidos' }, 400);

  const cLat = Math.round(lat / CELL) * CELL;
  const cLng = Math.round(lng / CELL) * CELL;
  const cell = `disc:${category}:${cLat.toFixed(2)},${cLng.toFixed(2)}`;

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'desconhecido';
  const { data: allowed } = await admin.rpc('api_rate_hit', { p_key: `discover:${ip}`, p_max: 120, p_window_seconds: 3600 });
  if (allowed === false) return json({ error: 'Muitas buscas seguidas. Espere alguns minutos e tente de novo.' }, 429);

  const { data: cached } = await admin.from('nearby_cache').select('elements, fetched_at').eq('cell', cell).maybeSingle();
  if (cached && Date.now() - Date.parse(cached.fetched_at) < CACHE_DAYS * 86_400_000) {
    return json({ elements: cached.elements, cached: true, fetched_at: cached.fetched_at });
  }

  try {
    // raio um pouco maior: cobre qualquer ponto da célula; o app corta no raio a partir do destino
    const elements = await fetchOverpass(buildQuery(info.filters, cLat, cLng, info.radiusKm + 4));
    const fetched_at = new Date().toISOString();
    await admin.from('nearby_cache').upsert({ cell, elements, fetched_at });
    return json({ elements, cached: false, fetched_at });
  } catch (e) {
    console.error('discover falhou', cell, e instanceof Error ? e.message : e);
    if (cached) return json({ elements: cached.elements, cached: true, stale: true, fetched_at: cached.fetched_at });
    return json({ error: `Busca indisponível agora (${e instanceof Error ? e.message : e})` }, 502);
  }
});
