// Edge Function: atrações perto de um ponto, com resumo e fotos da Wikipédia.
// action "search": lista de pontos com categoria, distância, foto pequena e 2 frases de resumo.
// action "details": texto de introdução completo + galeria de fotos (Wikimedia Commons) de um ponto.
// Tudo com cache (7 dias para a busca, 30 para os detalhes) na tabela nearby_cache.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const UA = 'RotaMochileira/1.0 (app de mochileiros; guia de atracoes proximas)';
const CELL = 0.02;
const ALLOWED_KEYS = new Set(
  [Deno.env.get('SUPABASE_ANON_KEY'), 'sb_publishable_hRyEt0lQQbbHHIOT7HK2TA_jWGXUzk2'].filter(Boolean) as string[],
);

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export type Kind = 'praia' | 'mirante' | 'museu' | 'historia' | 'natureza' | 'atracao';

function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371;
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function getJson(url: string) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

type Item = {
  osmId: string;
  name: string;
  kind: Kind;
  lat: number;
  lng: number;
  distanceKm: number;
  wikiLang: string | null;
  wikiTitle: string | null;
  wikidata: string | null;
  thumb: string | null;
  summary: string | null;
  website: string | null;
  hours: string | null;
  fee: string | null;
  description: string | null;
};

// Classificação pelo título + descrição curta da Wikipédia (em português)
const EXCLUDE = /\b(ser humano|bairro|munic[ií]pio|cidade|distrito|regi[aã]o|organiza[cç][aã]o|empresa|escola|col[eé]gio|universidade|faculdade|hospital|rua|avenida|rodovia|esta[cç][aã]o|aeroporto|demolid|extint|clube|time|banda|jornal|emissora|partido|shopping|hotel|condom[ií]nio|loteamento|conjunto habitacional|bloco de carnaval|sindicato|associa[cç][aã]o|grupo|subprefeitura|edif[ií]cio residencial|torre residencial|restaurante|bar\b|loja|estrada|ponte|rio\b|córrego|biblioteca|cemit[eé]rio|tribunal|prefeitura|c[aâ]mara municipal|delegacia|banco|ag[eê]ncia)/i;
const KINDS: [Kind, RegExp][] = [
  ['praia', /\bpraias?\b/i],
  ['mirante', /\b(mirante|miradouro|belvedere)\b/i],
  ['museu', /\b(museu|galeria de arte|pinacoteca|memorial|centro cultural|casa de cultura|planet[aá]rio)\b/i],
  ['historia', /\b(igreja|catedral|bas[ií]lica|capela|convento|mosteiro|forte|fortaleza|farol|pal[aá]cio|solar|casar[aã]o|monumento|est[aá]tua|centro hist[oó]rico|s[ií]tio arqueol[oó]gico|ru[ií]nas|bem tombado|patrim[oóô]nio|tombad[oa]|teatro|mercado|elevador|pelourinho|largo|pra[cç]a|plano inclinado|ascensor|santu[aá]rio|terreiro|cine-teatro|chafariz|aqueduto|engenho)\b/i],
  ['natureza', /\b(cachoeira|catarata|queda d.água|parque|reserva|[aá]rea de prote[cç][aã]o|lagoa|lago|ilha|morro|pico|serra|gruta|caverna|trilha|jardim bot[aâ]nico|dique|ba[ií]a|c[aâ]nion|restinga|manguezal|dunas?|recife|enseada|saco)\b/i],
  ['atracao', /\b(zool[oó]gico|aqu[aá]rio|est[aá]dio|arena|feira|orla|cal[cç]ad[aã]o|roda-gigante|parque aqu[aá]tico|ponto tur[ií]stico|atra[cç][aã]o tur[ií]stica|marco)\b/i],
];

function classify(title: string, description: string, classes = ''): Kind | null {
  // título do próprio lugar vale mais que a descrição (ex.: "Praia do Porto da Barra, bairro tal")
  for (const [k, re] of KINDS) if (re.test(title)) return k;
  // tipo no Wikidata (ex.: "igreja", "praia") vem antes da descrição
  for (const [k, re] of KINDS) if (re.test(classes)) return k;
  if (EXCLUDE.test(`${classes} ${description}`)) return null;
  for (const [k, re] of KINDS) if (re.test(description)) return k;
  return null;
}

const filePathThumb = (url: string, width = 480) => `${url.replace(/^http:/, 'https:')}?width=${width}`;

/**
 * Fonte principal: Wikidata (cobre cidade pequena também: igrejas, fortes, praias, ilhas),
 * com o artigo da Wikipédia em português quando existe.
 */
async function searchWikidata(lat: number, lng: number, radiusKm: number): Promise<Item[]> {
  const q = `SELECT ?item ?label ?desc ?coord ?image ?article (GROUP_CONCAT(DISTINCT ?clsLabel; separator=" | ") AS ?classes) WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?coord. bd:serviceParam wikibase:center "Point(${lng} ${lat})"^^geo:wktLiteral; wikibase:radius "${Math.min(15, radiusKm)}". }
  ?item rdfs:label ?label FILTER(LANG(?label) = "pt")
  OPTIONAL { ?item schema:description ?desc FILTER(LANG(?desc) = "pt") }
  OPTIONAL { ?item wdt:P18 ?image }
  OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://pt.wikipedia.org/> }
  OPTIONAL { ?item wdt:P31 ?cls. ?cls rdfs:label ?clsLabel FILTER(LANG(?clsLabel) = "pt") }
} GROUP BY ?item ?label ?desc ?coord ?image ?article LIMIT 600`;
  const res = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, {
    headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 160)}`);
  const data = await res.json();
  const byItem = new Map<string, Item>();
  for (const b of data.results?.bindings ?? []) {
    const qid = String(b.item.value).split('/').pop() as string;
    if (byItem.has(qid)) continue; // várias fotos: fica a primeira
    const m = String(b.coord?.value ?? '').match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    if (!m) continue;
    const pLng = Number(m[1]);
    const pLat = Number(m[2]);
    const label: string = b.label.value;
    const desc: string = b.desc?.value ?? '';
    const classes: string = b.classes?.value ?? '';
    const kind = classify(label, desc, classes);
    if (!kind) continue;
    const article: string | undefined = b.article?.value;
    const title = article ? decodeURIComponent(article.split('/wiki/')[1] ?? '').replace(/_/g, ' ') : null;
    byItem.set(qid, {
      osmId: `wd/${qid}`,
      name: label.replace(/\s*\([^)]*\)\s*$/, ''),
      kind,
      lat: pLat,
      lng: pLng,
      distanceKm: distanceKm(lat, lng, pLat, pLng),
      wikiLang: title ? 'pt' : null,
      wikiTitle: title,
      wikidata: qid,
      thumb: b.image?.value ? filePathThumb(b.image.value) : null,
      summary: desc ? desc.charAt(0).toUpperCase() + desc.slice(1) : classes.split(' | ')[0] ? classes.split(' | ')[0].charAt(0).toUpperCase() + classes.split(' | ')[0].slice(1) : null,
      website: null,
      hours: null,
      fee: null,
      description: null,
    });
  }
  return [...byItem.values()];
}

/**
 * Busca pela localização da Wikipédia (estável e rápida): artigos com coordenadas perto do ponto,
 * já com foto e descrição curta. Depois filtra o que é atração (tira bairro, escola, empresa...).
 */
async function searchWikipedia(lat: number, lng: number, radiusKm: number): Promise<Item[]> {
  const radius = Math.min(10000, Math.round(radiusKm * 1000));
  const items: Item[] = [];
  const seen = new Set<string>();
  let cont: Record<string, string> = {};
  for (let page = 0; page < 3; page++) {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      generator: 'geosearch',
      ggscoord: `${lat}|${lng}`,
      ggsradius: String(radius),
      ggslimit: '50',
      prop: 'coordinates|pageimages|pageprops|description',
      piprop: 'thumbnail',
      pithumbsize: '480',
      pilimit: '50',
      ppprop: 'wikibase_item',
      colimit: '50',
      ...cont,
    });
    const data = await getJson(`https://pt.wikipedia.org/w/api.php?${params}`);
    for (const p of data.query?.pages ?? []) {
      const c = p.coordinates?.[0];
      if (!c || seen.has(p.title)) continue;
      seen.add(p.title);
      const description: string = p.description ?? '';
      const kind = classify(p.title, description);
      if (!kind) continue;
      items.push({
        osmId: `wiki/${p.pageid}`,
        name: p.title.replace(/\s*\([^)]*\)\s*$/, ''),
        kind,
        lat: c.lat,
        lng: c.lon,
        distanceKm: distanceKm(lat, lng, c.lat, c.lon),
        wikiLang: 'pt',
        wikiTitle: p.title,
        wikidata: p.pageprops?.wikibase_item ?? null,
        thumb: p.thumbnail?.source ?? null,
        summary: description ? description.charAt(0).toUpperCase() + description.slice(1) : null,
        website: null,
        hours: null,
        fee: null,
        description: null,
      });
    }
    // a geosearch devolve no máximo 50 por vez; pede mais páginas se houver
    if (!data.continue) break;
    cont = data.continue;
  }
  return items;
}

const warnings: string[] = [];

async function search(lat: number, lng: number, radiusKm: number) {
  let items: Item[] = [];
  try {
    items = await searchWikidata(lat, lng, radiusKm);
  } catch (e) {
    // Wikidata fora do ar: só a Wikipédia
    warnings.push(`wikidata: ${e instanceof Error ? e.message : e}`);
  }
  // completa com a busca da Wikipédia (às vezes tem artigo sem coordenada no Wikidata e vice-versa)
  try {
    const wiki = await searchWikipedia(lat, lng, radiusKm);
    const known = new Set(items.map((i) => i.wikidata).filter(Boolean));
    const names = new Set(items.map((i) => i.name.toLowerCase()));
    for (const w of wiki) if (!(w.wikidata && known.has(w.wikidata)) && !names.has(w.name.toLowerCase())) items.push(w);
  } catch (e) {
    if (items.length === 0) throw e;
  }
  // quem tem artigo e foto primeiro, depois o mais perto
  const score = (i: Item) => (i.thumb ? 0 : 2) + (i.wikiTitle ? 0 : 1);
  items.sort((a, b) => score(a) - score(b) || a.distanceKm - b.distanceKm);
  return items.slice(0, 150);
}

async function details(lang: string, title: string) {
  const base = `https://${lang}.wikipedia.org/w/api.php?format=json&formatversion=2&redirects=1`;
  const [intro, imgs] = await Promise.all([
    getJson(`${base}&action=query&prop=extracts|pageimages|info&exintro=1&explaintext=1&piprop=original&inprop=url&titles=${encodeURIComponent(title)}`),
    getJson(
      `${base}&action=query&generator=images&gimlimit=40&prop=imageinfo&iiprop=url|mime|extmetadata&iiurlwidth=1100&iiextmetadatafilter=Artist|LicenseShortName&titles=${encodeURIComponent(title)}`,
    ).catch(() => null),
  ]);
  const page = intro.query?.pages?.[0];
  if (!page || page.missing) return null;

  const skip = /(flag|bandeira|logo|icon|ícone|coat|brasão|bras%C3%A3o|map|mapa|locator|location|commons-|wiki|symbol|signature|assinatura|seal|selo)/i;
  const photos: { url: string; credit: string | null }[] = [];
  const mainUrl: string | undefined = page.original?.source;
  for (const p of imgs?.query?.pages ?? []) {
    const info = p.imageinfo?.[0];
    if (!info || !/^image\/(jpeg|png|webp)$/.test(info.mime) || skip.test(p.title)) continue;
    const artist = info.extmetadata?.Artist?.value?.replace(/<[^>]+>/g, '').trim();
    const license = info.extmetadata?.LicenseShortName?.value;
    photos.push({ url: info.thumburl ?? info.url, credit: [artist, license].filter(Boolean).join(', ') || null });
  }
  // foto principal do artigo primeiro
  if (mainUrl) {
    const name = decodeURIComponent(mainUrl.split('/').pop() ?? '');
    photos.sort((a, b) => Number(b.url.includes(name)) - Number(a.url.includes(name)));
  }
  return {
    title: page.title as string,
    extract: (page.extract as string | undefined)?.trim() ?? null,
    url: (page.fullurl as string | undefined) ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    photos: photos.slice(0, 12),
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);
  if (!ALLOWED_KEYS.has(req.headers.get('apikey') ?? '')) return json({ error: 'chave inválida' }, 401);

  let body: { action?: string; lat?: number; lng?: number; radiusKm?: number; lang?: string; title?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const cached = async (cell: string, days: number) => {
    const { data } = await admin.from('nearby_cache').select('elements, fetched_at').eq('cell', cell).maybeSingle();
    return { data, fresh: !!data && Date.now() - Date.parse(data.fetched_at) < days * 86_400_000 };
  };

  // limite por aparelho/rede: protege a cota do Supabase e evita bloqueio pelos servidores gratuitos
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'desconhecido';
  const { data: allowed } = await admin.rpc('api_rate_hit', { p_key: `attr:${ip}`, p_max: 300, p_window_seconds: 3600 });
  if (allowed === false) return json({ error: 'Muitas buscas seguidas. Espere alguns minutos e tente de novo.' }, 429);

  if (body.action === 'details' && !body.title && /^Q\d+$/.test(String((body as { wikidata?: string }).wikidata ?? ''))) {
    // ponto sem artigo: monta a ficha com a descrição e as fotos do Wikidata
    const qid = String((body as { wikidata?: string }).wikidata);
    const cell = `wd:${qid}`;
    const c = await cached(cell, 30);
    if (c.fresh) return json({ details: c.data!.elements, cached: true });
    try {
      const wd = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&ids=${qid}&props=labels|descriptions|claims&languages=pt|en`);
      const ent = wd.entities?.[qid];
      const files: string[] = (ent?.claims?.P18 ?? []).map((x: { mainsnak?: { datavalue?: { value?: string } } }) => x.mainsnak?.datavalue?.value).filter(Boolean);
      const d = {
        title: ent?.labels?.pt?.value ?? ent?.labels?.en?.value ?? qid,
        extract: ent?.descriptions?.pt?.value ? ent.descriptions.pt.value.charAt(0).toUpperCase() + ent.descriptions.pt.value.slice(1) + '.' : null,
        url: `https://www.wikidata.org/wiki/${qid}`,
        photos: files.slice(0, 6).map((f) => ({ url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(f.replace(/ /g, '_'))}?width=1100`, credit: 'Wikimedia Commons' })),
      };
      await admin.from('nearby_cache').upsert({ cell, elements: d, fetched_at: new Date().toISOString() });
      return json({ details: d, cached: false });
    } catch (e) {
      if (c.data) return json({ details: c.data.elements, cached: true, stale: true });
      return json({ error: `Wikidata indisponível (${e instanceof Error ? e.message : e})` }, 502);
    }
  }

  if (body.action === 'details') {
    const lang = /^[a-z-]{2,10}$/.test(body.lang ?? '') ? (body.lang as string) : 'pt';
    const title = String(body.title ?? '').slice(0, 300);
    if (!title) return json({ error: 'title obrigatório' }, 400);
    const cell = `wiki:${lang}:${title}`;
    const c = await cached(cell, 30);
    if (c.fresh) return json({ details: c.data!.elements, cached: true });
    try {
      const d = await details(lang, title);
      if (d) await admin.from('nearby_cache').upsert({ cell, elements: d, fetched_at: new Date().toISOString() });
      return json({ details: d, cached: false });
    } catch (e) {
      if (c.data) return json({ details: c.data.elements, cached: true, stale: true });
      return json({ error: `Wikipédia indisponível (${e instanceof Error ? e.message : e})` }, 502);
    }
  }

  // search
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  const radiusKm = Math.min(15, Math.max(1, Number(body.radiusKm) || 3));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return json({ error: 'lat/lng inválidos' }, 400);
  const cLat = Math.round(lat / CELL) * CELL;
  const cLng = Math.round(lng / CELL) * CELL;
  const bucket = radiusKm <= 3 ? 3 : radiusKm <= 6 ? 6 : radiusKm <= 10 ? 10 : 15;
  const cell = `attrwd:${cLat.toFixed(2)},${cLng.toFixed(2)},${bucket}`;
  const c = await cached(cell, 7);
  if (c.fresh) return json({ items: c.data!.elements, cached: true, center: [cLat, cLng] });
  try {
    warnings.length = 0;
    const items = await search(cLat, cLng, bucket + 1.6);
    // só guarda no cache se as duas fontes responderam (senão tenta de novo na próxima)
    if (warnings.length === 0) await admin.from('nearby_cache').upsert({ cell, elements: items, fetched_at: new Date().toISOString() });
    return json({ items, cached: false, center: [cLat, cLng], warnings });
  } catch (e) {
    if (c.data) return json({ items: c.data.elements, cached: true, stale: true, center: [cLat, cLng] });
    return json({ error: `Busca indisponível agora (${e instanceof Error ? e.message : e})` }, 502);
  }
});
