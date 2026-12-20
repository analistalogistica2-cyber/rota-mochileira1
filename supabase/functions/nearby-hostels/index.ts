// Edge Function: busca hostels/pousadas no OpenStreetMap (Overpass) para o app.
// Por que existe: o servidor público do Overpass recusa (HTTP 406) pedidos que não se identificam
// direito, como os do app no iPhone. Aqui o pedido sai identificado e o resultado fica em cache
// por 7 dias numa "célula" de ~2 km, o que alivia o servidor gratuito e deixa a busca mais rápida.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const CACHE_DAYS = 7;
const CELL = 0.02; // graus (~2,2 km)
const USER_AGENT = 'RotaMochileira/1.0 (app de mochileiros; busca de hostels proximos)';

// chaves públicas do app (publishable/anon): só filtram chamadas de fora do app
const ALLOWED_KEYS = new Set(
  [Deno.env.get('SUPABASE_ANON_KEY'), Deno.env.get('APP_PUBLISHABLE_KEY'), 'sb_publishable_hRyEt0lQQbbHHIOT7HK2TA_jWGXUzk2'].filter(
    Boolean,
  ) as string[],
);

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function buildQuery(lat: number, lng: number, radiusM: number) {
  const around = `(around:${Math.round(radiusM)},${lat.toFixed(5)},${lng.toFixed(5)})`;
  return `[out:json][timeout:25];(nwr["tourism"="hostel"]${around};nwr["tourism"="guest_house"]${around};);out center 200;`;
}

async function fetchOverpass(query: string) {
  const errors: string[] = [];
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json, */*',
          'User-Agent': USER_AGENT,
          Referer: 'https://rotamochileira.app/',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(20_000),
      });
      const text = await res.text();
      if (!res.ok) {
        errors.push(`${url.split('/')[2]} HTTP ${res.status} ${text.slice(0, 80).replace(/\s+/g, ' ')}`);
        continue;
      }
      try {
        const data = JSON.parse(text);
        if (!Array.isArray(data.elements)) throw new Error('sem elements');
        return data.elements as unknown[];
      } catch {
        errors.push(`${url.split('/')[2]} resposta não-JSON: ${text.slice(0, 120).replace(/\s+/g, ' ')}`);
      }
    } catch (e) {
      errors.push(`${url.split('/')[2]} ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new Error(errors.join(' | ') || 'overpass indisponível');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);

  const key = req.headers.get('apikey') ?? '';
  if (!ALLOWED_KEYS.has(key)) return json({ error: 'chave inválida' }, 401);

  let body: { lat?: number; lng?: number; radiusKm?: number };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  const radiusKm = Math.min(15, Math.max(1, Number(body.radiusKm) || 5));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return json({ error: 'lat/lng inválidos' }, 400);
  }

  // célula do cache: centro arredondado + faixa de raio
  const cLat = Math.round(lat / CELL) * CELL;
  const cLng = Math.round(lng / CELL) * CELL;
  const bucket = radiusKm <= 3 ? 3 : radiusKm <= 6 ? 6 : radiusKm <= 10 ? 10 : 15;
  const cell = `${cLat.toFixed(2)},${cLng.toFixed(2)},${bucket}`;

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // limite por aparelho/rede: protege a cota do Supabase e evita bloqueio pelos servidores gratuitos
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'desconhecido';
  const { data: allowed } = await admin.rpc('api_rate_hit', { p_key: `hostel:${ip}`, p_max: 120, p_window_seconds: 3600 });
  if (allowed === false) return json({ error: 'Muitas buscas seguidas. Espere alguns minutos e tente de novo.' }, 429);

  const { data: cached } = await admin.from('nearby_cache').select('elements, fetched_at').eq('cell', cell).maybeSingle();
  const fresh = cached && Date.now() - Date.parse(cached.fetched_at) < CACHE_DAYS * 86_400_000;
  if (fresh) return json({ elements: cached.elements, cached: true, fetched_at: cached.fetched_at });

  try {
    // raio um pouco maior para cobrir qualquer ponto dentro da célula
    const elements = await fetchOverpass(buildQuery(cLat, cLng, (bucket + 1.6) * 1000));
    const fetched_at = new Date().toISOString();
    await admin.from('nearby_cache').upsert({ cell, elements, fetched_at });
    return json({ elements, cached: false, fetched_at });
  } catch (e) {
    // servidor fora do ar: devolve o cache velho se tiver
    if (cached) return json({ elements: cached.elements, cached: true, stale: true, fetched_at: cached.fetched_at });
    return json({ error: `Busca indisponível agora (${e instanceof Error ? e.message : e})` }, 502);
  }
});
