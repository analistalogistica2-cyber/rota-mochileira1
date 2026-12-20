// Edge Function: ajuda a montar a viagem a partir do destino.
// action "suggest": autocomplete de cidades/praias/ilhas enquanto a pessoa digita (Photon / OpenStreetMap).
// action "ideas":   lugares para conhecer no destino (reaproveita a função "attractions") + média de diária de hostel.
// action "price":   só a média de diária de hostel perto de um ponto (tabela hostel_price_reference).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const UA = 'RotaMochileira/1.0 (app de mochileiros; busca de destino)';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const ALLOWED_KEYS = new Set([ANON, 'sb_publishable_hRyEt0lQQbbHHIOT7HK2TA_jWGXUzk2'].filter(Boolean));

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Place = { id: string; name: string; subtitle: string; kind: string; lat: number; lng: number };

// tipos de lugar que fazem sentido como destino de viagem
const PLACE_TYPES = new Set(['city', 'town', 'village', 'hamlet', 'island', 'islet', 'suburb', 'neighbourhood', 'quarter', 'locality', 'archipelago']);
const KIND_PT: Record<string, string> = {
  city: 'Cidade', town: 'Cidade', village: 'Vila', hamlet: 'Vila', island: 'Ilha', islet: 'Ilha', archipelago: 'Arquipélago',
  suburb: 'Bairro', neighbourhood: 'Bairro', quarter: 'Bairro', locality: 'Localidade',
};
const UF: Record<string, string> = {
  Acre: 'AC', Alagoas: 'AL', Amapá: 'AP', Amazonas: 'AM', Bahia: 'BA', Ceará: 'CE', 'Distrito Federal': 'DF', 'Espírito Santo': 'ES',
  Goiás: 'GO', Maranhão: 'MA', 'Mato Grosso': 'MT', 'Mato Grosso do Sul': 'MS', 'Minas Gerais': 'MG', Pará: 'PA', Paraíba: 'PB',
  Paraná: 'PR', Pernambuco: 'PE', Piauí: 'PI', 'Rio de Janeiro': 'RJ', 'Rio Grande do Norte': 'RN', 'Rio Grande do Sul': 'RS',
  Rondônia: 'RO', Roraima: 'RR', 'Santa Catarina': 'SC', 'São Paulo': 'SP', Sergipe: 'SE', Tocantins: 'TO',
};

// reserva: geocoding do Open-Meteo (GeoNames), feito para busca por nome e com nomes em português
type OmRow = { id: number; name: string; latitude: number; longitude: number; feature_code?: string; country_code?: string; country?: string; admin1?: string; population?: number };

async function openMeteo(q: string, countryCode?: string): Promise<OmRow[]> {
  const params = new URLSearchParams({ name: q, count: '20', language: 'pt', format: 'json' });
  if (countryCode) params.set('countryCode', countryCode);
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`open-meteo HTTP ${res.status}`);
  const data = await res.json();
  return (data.results ?? []).filter((r: OmRow) => String(r.feature_code ?? '').startsWith('PPL') || ['ISL', 'ISLS'].includes(String(r.feature_code)));
}

function omToPlace(r: OmRow): Place {
  const br = r.country_code === 'BR';
  const state = br ? (UF[r.admin1 ?? ''] ?? r.admin1) : r.admin1;
  return {
    id: `gn${r.id}`,
    name: r.name,
    subtitle: [state, br ? null : r.country].filter(Boolean).join(', '),
    kind: String(r.feature_code).startsWith('ISL') ? 'Ilha' : 'Cidade',
    lat: r.latitude,
    lng: r.longitude,
  };
}

// reserva: geocoding do Open-Meteo (GeoNames). Brasil primeiro e cidades maiores na frente.
async function suggestOpenMeteo(q: string): Promise<Place[]> {
  let rows = await openMeteo(q, 'BR');
  rows.sort((a, b) => (b.population ?? 0) - (a.population ?? 0));
  if (rows.length < 3) rows = [...rows, ...(await openMeteo(q)).filter((r) => r.country_code !== 'BR').sort((a, b) => (b.population ?? 0) - (a.population ?? 0))];
  return rows.map(omToPlace);
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

type Ref = { city: string; state: string; lat: number; lng: number; aliases: string[] };
let refsCache: { at: number; rows: Ref[] } | null = null;

// destinos populares de mochilão (com apelidos: "jeri", "floripa", "chapada"...) aparecem primeiro
// deno-lint-ignore no-explicit-any
async function popular(admin: any, q: string): Promise<Place[]> {
  if (!refsCache || Date.now() - refsCache.at > 3_600_000) {
    const { data } = await admin.from('hostel_price_reference').select('city, state, lat, lng, aliases');
    refsCache = { at: Date.now(), rows: (data ?? []) as Ref[] };
  }
  const nq = norm(q);
  const scored: { p: Place; s: number }[] = [];
  for (const r of refsCache.rows) {
    const names = [r.city, r.city.replace(/\s*\(.*\)$/, ''), ...r.aliases].map(norm);
    let s = 0;
    for (const n of names) {
      if (n === nq) s = Math.max(s, 3);
      else if (n.startsWith(nq)) s = Math.max(s, 2);
      else if (nq.length >= 4 && n.split(' ').some((w) => w.startsWith(nq))) s = Math.max(s, 1);
    }
    if (s) scored.push({ s, p: { id: `ref:${r.city}`, name: r.city.replace(/\s*\(.*\)$/, ''), subtitle: r.city.includes('(') ? `${r.city.match(/\((.*)\)/)?.[1]}, ${r.state}` : r.state, kind: 'Destino popular', lat: r.lat, lng: r.lng } });
  }
  return scored.sort((a, b) => b.s - a.s).map((x) => x.p);
}

// deno-lint-ignore no-explicit-any
async function suggest(admin: any, q: string): Promise<Place[]> {
  const first = await popular(admin, q);
  let rest: Place[] = [];
  try {
    rest = await suggestPhoton(q);
  } catch (e) {
    console.error('photon falhou', e instanceof Error ? e.message : e);
  }
  if (!rest.length) rest = await suggestOpenMeteo(q);
  // junta sem repetir (mesmo nome e estado, ou a menos de 5 km de um destino popular)
  const out: Place[] = [...first];
  for (const p of rest) {
    const dup = out.some((o) => (norm(o.name) === norm(p.name) && o.subtitle.split(', ').pop() === p.subtitle.split(', ').pop()) || (Math.abs(o.lat - p.lat) < 0.05 && Math.abs(o.lng - p.lng) < 0.05));
    if (!dup) out.push(p);
    if (out.length >= 6) break;
  }
  return out.slice(0, 6);
}

async function suggestPhoton(q: string): Promise<Place[]> {
  const params = new URLSearchParams({ q, limit: '15', lang: 'default', osm_tag: 'place', lat: '-14.2', lon: '-51.9', zoom: '4' });
  const res = await fetch(`https://photon.komoot.io/api/?${params}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`photon HTTP ${res.status} ${(await res.text()).slice(0, 120)}`);
  const data = await res.json();
  const out: Place[] = [];
  const seen = new Set<string>();
  for (const f of data.features ?? []) {
    const p = f.properties ?? {};
    if (!PLACE_TYPES.has(p.osm_value)) continue;
    const [lng, lat] = f.geometry?.coordinates ?? [];
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const state = p.country === 'Brasil' || p.countrycode === 'BR' ? (UF[p.state] ?? p.state) : p.state;
    const parent = p.osm_value === 'suburb' || p.osm_value === 'neighbourhood' || p.osm_value === 'quarter' ? p.city : null;
    const subtitle = [parent, state, p.countrycode === 'BR' ? null : p.country].filter(Boolean).join(', ');
    const key = `${p.name}|${subtitle}`.toLowerCase();
    if (!p.name || seen.has(key) || !p.state) continue;
    seen.add(key);
    out.push({ id: `${p.osm_type}${p.osm_id}`, name: p.name, subtitle, kind: KIND_PT[p.osm_value] ?? 'Lugar', lat, lng });
    if (out.length >= 6) break;
  }
  return out;
}

// ---------- complemento pelo OpenStreetMap (praias, cachoeiras, mirantes...) para destinos pequenos ----------
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
type Idea = { osmId: string; name: string; kind: string; lat: number; lng: number; distanceKm: number; thumb: string | null; summary: string | null; wikiLang: string | null; wikiTitle: string | null; wikidata: string | null };

function km(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

async function osmIdeas(lat: number, lng: number): Promise<Idea[]> {
  const a = `(around:12000,${lat.toFixed(4)},${lng.toFixed(4)})`;
  const q = `[out:json][timeout:25];(nwr["natural"="beach"]["name"]${a};nwr["waterway"="waterfall"]["name"]${a};nwr["tourism"="viewpoint"]["name"]${a};nwr["natural"="peak"]["name"]${a};nwr["tourism"="attraction"]["name"]${a};nwr["leisure"="nature_reserve"]["name"]${a};nwr["natural"="water"]["water"="lagoon"]["name"]${a};);out tags center 300;`;
  let elements: { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] = [];
  const errors: string[] = [];
  for (const url of OVERPASS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json, */*', 'User-Agent': UA, Referer: 'https://rotamochileira.app/' },
        body: `data=${encodeURIComponent(q)}`,
        signal: AbortSignal.timeout(25_000),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status} ${text.slice(0, 80).replace(/\s+/g, ' ')}`);
      if (text.trimStart().startsWith('<')) throw new Error(`resposta XML: ${(text.match(/<remark>([\s\S]*?)<\/remark>/)?.[1] ?? text.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').slice(0, 200)}`);
      elements = JSON.parse(text).elements ?? [];
      break;
    } catch (e) {
      errors.push(`${url.split('/')[2]} ${e instanceof Error ? e.message : e}`);
    }
  }
  if (!elements.length && errors.length === OVERPASS.length) throw new Error(errors.join(' | '));
  const kindOf = (t: Record<string, string>) =>
    t.natural === 'beach' ? 'praia' : t.tourism === 'viewpoint' ? 'mirante' : t.waterway === 'waterfall' || t.natural === 'peak' || t.leisure === 'nature_reserve' || t.natural === 'water' ? 'natureza' : 'atracao';
  const out: Idea[] = [];
  const seen = new Set<string>();
  for (const el of elements) {
    const t = el.tags ?? {};
    const pLat = el.lat ?? el.center?.lat;
    const pLng = el.lon ?? el.center?.lon;
    const name = t['name:pt'] ?? t.name;
    if (!name || pLat == null || pLng == null || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ osmId: `osm/${el.type}/${el.id}`, name, kind: kindOf(t), lat: pLat, lng: pLng, distanceKm: km(lat, lng, pLat, pLng), thumb: null, summary: t.description ?? null, wikiLang: null, wikiTitle: null, wikidata: t.wikidata ?? null });
  }
  // praias, cachoeiras e mirantes valem mais que "atração" genérica; depois o mais perto
  const rank = (i: Idea) => (i.kind === 'atracao' ? 1 : 0);
  return out.sort((x, y) => rank(x) - rank(y) || x.distanceKm - y.distanceKm);
}

// ---------- busca de lugares por nome (para adicionar no roteiro) ----------
const TIPOS_BUSCA: [string, RegExp][] = [
  ['praia', /\bpraias?\b/i],
  ['mirante', /\b(mirante|miradouro|belvedere)\b/i],
  ['museu', /\b(museu|galeria|pinacoteca|memorial|centro cultural|planet[aá]rio)\b/i],
  ['natureza', /\b(cachoeira|catarata|parque|reserva|lagoa|lago|ilha|morro|pico|serra|gruta|caverna|trilha|cânion|c[aâ]nion|dunas?|baía|ba[ií]a)\b/i],
  ['historia', /\b(igreja|catedral|bas[ií]lica|capela|convento|forte|fortaleza|farol|pal[aá]cio|monumento|centro hist[oó]rico|teatro|mercado|elevador|pelourinho|pra[cç]a|largo|santu[aá]rio)\b/i],
];
const tipoPorTexto = (t: string) => TIPOS_BUSCA.find(([, re]) => re.test(t))?.[0] ?? 'atracao';

type PaginaWiki = { pageid: number; title: string; index?: number; description?: string; coordinates?: { lat: number; lon: number }[]; thumbnail?: { source: string } };

async function buscaWikipedia(q: string): Promise<PaginaWiki[]> {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    generator: 'search',
    gsrsearch: q,
    gsrlimit: '20',
    gsrnamespace: '0',
    prop: 'coordinates|pageimages|description',
    piprop: 'thumbnail',
    pithumbsize: '480',
    pilimit: '20',
    colimit: '20',
  });
  const res = await fetch(`https://pt.wikipedia.org/w/api.php?${params}`, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`wikipedia HTTP ${res.status}`);
  const data = await res.json();
  return ((data.query?.pages ?? []) as PaginaWiki[]).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
}

/** Lugares com esse nome perto do destino: busca "nome + destino" e "nome", fica com o que tem localização. */
async function buscarLugares(q: string, lat: number | null, lng: number | null, destino: string | null): Promise<Idea[]> {
  const buscas = [buscaWikipedia(q)];
  if (destino && !q.toLowerCase().includes(destino.toLowerCase())) buscas.unshift(buscaWikipedia(`${q} ${destino}`));
  const resultados = await Promise.allSettled(buscas);
  const vistos = new Set<number>();
  const out: Idea[] = [];
  for (const r of resultados) {
    if (r.status !== 'fulfilled') continue;
    for (const p of r.value) {
      const c = p.coordinates?.[0];
      if (!c || vistos.has(p.pageid)) continue;
      vistos.add(p.pageid);
      const dist = lat != null && lng != null ? km(lat, lng, c.lat, c.lon) : 0;
      if (lat != null && dist > 120) continue; // longe demais do destino
      const desc = p.description ?? '';
      out.push({
        osmId: `wiki/${p.pageid}`,
        name: p.title.replace(/\s*\([^)]*\)\s*$/, ''),
        kind: tipoPorTexto(`${p.title} ${desc}`),
        lat: c.lat,
        lng: c.lon,
        distanceKm: dist,
        thumb: p.thumbnail?.source ?? null,
        summary: desc ? desc.charAt(0).toUpperCase() + desc.slice(1) : null,
        wikiLang: 'pt',
        wikiTitle: p.title,
        wikidata: null,
      });
    }
  }
  if (resultados.every((r) => r.status === 'rejected')) throw new Error('wikipedia indisponível');
  return out.slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);
  if (!ALLOWED_KEYS.has(req.headers.get('apikey') ?? '')) return json({ error: 'chave inválida' }, 401);

  let body: { action?: string; q?: string; lat?: number; lng?: number; destino?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'desconhecido';
  const { data: allowed } = await admin.rpc('api_rate_hit', { p_key: `dest:${ip}`, p_max: 400, p_window_seconds: 3600 });
  if (allowed === false) return json({ error: 'Muitas buscas seguidas. Espere alguns minutos e tente de novo.' }, 429);

  if (body.action === 'suggest') {
    const q = String(body.q ?? '').trim().slice(0, 80);
    if (q.length < 2) return json({ places: [] });
    const cell = `dest:${q.toLowerCase()}`;
    const { data: c } = await admin.from('nearby_cache').select('elements, fetched_at').eq('cell', cell).maybeSingle();
    if (c && Date.now() - Date.parse(c.fetched_at) < 30 * 86_400_000) return json({ places: c.elements, cached: true });
    try {
      const places = await suggest(admin, q);
      await admin.from('nearby_cache').upsert({ cell, elements: places, fetched_at: new Date().toISOString() });
      return json({ places, cached: false });
    } catch (e) {
      if (c) return json({ places: c.elements, cached: true, stale: true });
      console.error('suggest falhou', e instanceof Error ? e.message : e);
      return json({ error: `Busca de destino indisponível (${e instanceof Error ? e.message : e})` }, 502);
    }
  }

  if (body.action === 'searchPlaces') {
    const q = String(body.q ?? '').trim().slice(0, 80);
    if (q.length < 2) return json({ places: [] });
    const pLat = Number.isFinite(Number(body.lat)) && body.lat != null ? Number(body.lat) : null;
    const pLng = Number.isFinite(Number(body.lng)) && body.lng != null ? Number(body.lng) : null;
    const destino = body.destino ? String(body.destino).slice(0, 60) : null;
    const cell = `psearch:${q.toLowerCase()}:${pLat?.toFixed(1) ?? '-'},${pLng?.toFixed(1) ?? '-'}`;
    const { data: c } = await admin.from('nearby_cache').select('elements, fetched_at').eq('cell', cell).maybeSingle();
    if (c && Date.now() - Date.parse(c.fetched_at) < 30 * 86_400_000) return json({ places: c.elements, cached: true });
    try {
      const places = await buscarLugares(q, pLat, pLng, destino);
      await admin.from('nearby_cache').upsert({ cell, elements: places, fetched_at: new Date().toISOString() });
      return json({ places, cached: false });
    } catch (e) {
      console.error('searchPlaces falhou', e instanceof Error ? e.message : e);
      if (c) return json({ places: c.elements, cached: true, stale: true });
      return json({ error: 'Busca indisponível agora' }, 502);
    }
  }

  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return json({ error: 'lat/lng inválidos' }, 400);

  const { data: priceRows } = await admin.rpc('hostel_price_estimate', { p_lat: lat, p_lng: lng });
  const price = priceRows?.[0] ?? null;

  if (body.action === 'price') return json({ price });

  if (body.action === 'ideas') {
    let ideas: unknown[] = [];
    let warning: string | null = null;
    const searchAttractions = async (radiusKm: number) => {
      const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/attractions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${ANON}`, 'x-forwarded-for': ip },
        body: JSON.stringify({ action: 'search', lat, lng, radiusKm }),
        signal: AbortSignal.timeout(40_000),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? `HTTP ${res.status}`);
      return (data.items ?? []) as { name: string; kind: string; thumb: string | null }[];
    };
    try {
      // cidade grande: 6 km bastam; destino pequeno (vila, ilha): amplia para 15 km
      let items = await searchAttractions(6);
      if (items.length < 6) {
        const wide = await searchAttractions(15);
        const names = new Set(items.map((i) => i.name.toLowerCase()));
        items = [...items, ...wide.filter((w) => !names.has(w.name.toLowerCase()))];
      }
      if (items.length < 8) {
        // ainda pouco: completa com o OpenStreetMap (com cache de 7 dias)
        const cell = `osmideas:${lat.toFixed(2)},${lng.toFixed(2)}`;
        const { data: c } = await admin.from('nearby_cache').select('elements, fetched_at').eq('cell', cell).maybeSingle();
        let osm: Idea[] = [];
        if (c && Date.now() - Date.parse(c.fetched_at) < 7 * 86_400_000) osm = c.elements as Idea[];
        else {
          try {
            osm = await osmIdeas(lat, lng);
            await admin.from('nearby_cache').upsert({ cell, elements: osm, fetched_at: new Date().toISOString() });
          } catch (e) {
            console.error('overpass falhou', e instanceof Error ? e.message : e);
            if (c) osm = c.elements as Idea[];
          }
        }
        const names = new Set(items.map((i) => i.name.toLowerCase()));
        items = [...items, ...osm.filter((o) => !names.has(o.name.toLowerCase()))];
      }
      const byKind = new Map<string, number>();
      for (const it of items) {
        // variedade: no máximo 4 do mesmo tipo (ex.: não mostrar 12 igrejas)
        const n = byKind.get(it.kind) ?? 0;
        if (n >= 4) continue;
        byKind.set(it.kind, n + 1);
        ideas.push(it);
        if (ideas.length >= 12) break;
      }
    } catch (e) {
      warning = `Não deu para buscar lugares agora (${e instanceof Error ? e.message : e})`;
      ideas = [];
    }
    return json({ ideas, price, warning });
  }

  return json({ error: 'action deve ser suggest, searchPlaces, ideas ou price' }, 400);
});

