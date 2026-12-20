// Descobrir por categoria: `npm test`
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bboxAround, buildDiscoverQuery, discover, fetchOverpass, fromAttractions, parseDiscover, sourceOf } from '../src/lib/discover.ts';

// centro de Florianópolis
const LAT = -27.5954;
const LNG = -48.548;

test('busca de restaurantes pede só lugares com nome, num retângulo do raio da categoria', () => {
  const q = buildDiscoverQuery('comer', LAT, LNG);
  assert.match(q, /^\[out:json\]\[timeout:20\];/);
  // 6 km: ±0,0539° de latitude e ±0,0608° de longitude em Floripa
  assert.match(q, /nwr\["amenity"~"\^\(restaurant\|cafe\|fast_food\|ice_cream\)\$"\]\["name"\]\(-27\.6493,-48\.6088,-27\.5415,-48\.4872\);/);
  assert.ok(!q.includes('around'), 'around é lento no servidor');
  assert.match(q, /out tags center 400;$/);
});

test('retângulo cobre o raio nos dois sentidos', () => {
  const [s, w, n, e] = bboxAround(LAT, LNG, 10);
  assert.ok(Math.abs(n - s - 2 * (10 / 111.32)) < 1e-9);
  assert.ok(e - w > n - s, 'longitude abre mais longe do Equador');
});

test('corta o que fica no canto do retângulo, fora do raio', () => {
  const items = parseDiscover(
    'comer',
    [
      { type: 'node', id: 1, lat: -27.596, lon: -48.549, tags: { name: 'Perto', amenity: 'cafe' } },
      { type: 'node', id: 2, lat: -27.645, lon: -48.6, tags: { name: 'No canto', amenity: 'cafe' } },
    ],
    LAT,
    LNG,
  );
  assert.deepEqual(items.map((i) => i.name), ['Perto']);
});

test('busca de natureza junta cachoeira, mirante, morro, reserva e lagoa', () => {
  const q = buildDiscoverQuery('natureza', LAT, LNG);
  for (const f of ['"waterway"="waterfall"', '"tourism"="viewpoint"', '"natural"="peak"', '"leisure"="nature_reserve"', '"water"="lagoon"']) assert.ok(q.includes(f), f);
  const [south] = bboxAround(LAT, LNG, 30);
  assert.ok(q.includes(`(${south.toFixed(4)},`));
});

test('lê o resultado: tradução, sem repetidos e conhecidos primeiro', () => {
  const items = parseDiscover(
    'comer',
    [
      { type: 'node', id: 1, lat: -27.6, lng: -48.55, tags: { name: 'Bar sem lat' } } as never,
      { type: 'node', id: 2, lat: -27.596, lon: -48.549, tags: { name: 'Box 32', amenity: 'restaurant', cuisine: 'seafood;regional' } },
      { type: 'way', id: 3, center: { lat: -27.61, lon: -48.56 }, tags: { name: 'Ostradamus', amenity: 'restaurant', cuisine: 'seafood', wikidata: 'Q1', website: 'https://ostradamus.com.br' } },
      { type: 'node', id: 4, lat: -27.597, lon: -48.548, tags: { name: 'box 32', amenity: 'restaurant' } },
      { type: 'node', id: 5, lat: -27.598, lon: -48.547, tags: { amenity: 'cafe' } },
      { type: 'node', id: 6, lat: -27.599, lon: -48.546, tags: { name: 'Café da Praça', amenity: 'cafe', website: 'www.cafe.com' } },
    ],
    LAT,
    LNG,
  );
  assert.deepEqual(
    items.map((i) => [i.name, i.label, i.id]),
    [
      ['Ostradamus', 'Restaurante · frutos do mar', 'osm/way/3'],
      ['Café da Praça', 'Café', 'osm/node/6'],
      ['Box 32', 'Restaurante · frutos do mar, regional', 'osm/node/2'],
    ],
  );
  assert.equal(items[0].famous, true);
  assert.equal(items[1].website, 'https://www.cafe.com');
  assert.ok(items[2].distanceKm < 1);
});

test('tipos de natureza e cultura em português', () => {
  const items = parseDiscover(
    'natureza',
    [
      { type: 'node', id: 1, lat: -27.5, lon: -48.5, tags: { name: 'Cachoeira do Ribeirão', waterway: 'waterfall' } },
      { type: 'node', id: 2, lat: -27.5, lon: -48.5, tags: { name: 'Lagoa da Conceição', natural: 'water', water: 'lagoon' } },
      { type: 'node', id: 3, lat: -27.5, lon: -48.5, tags: { name: 'Morro da Cruz', tourism: 'viewpoint' } },
    ],
    LAT,
    LNG,
  );
  assert.deepEqual(items.map((i) => i.label).sort(), ['Cachoeira', 'Lagoa', 'Mirante']);
});

test('respeita o limite', () => {
  const many = Array.from({ length: 50 }, (_, i) => ({ type: 'node' as const, id: i, lat: -27.6, lon: -48.55, tags: { name: `Praia ${i}`, natural: 'beach' } }));
  assert.equal(parseDiscover('praias', many, LAT, LNG, 30).length, 30);
});


// fetch falso: cada servidor responde depois de `ms` com o texto dado (ou erro)
function fakeFetch(plan: Record<string, { ms: number; status?: number; text?: string; error?: string }>, calls: string[]) {
  return (url: string, init: RequestInit) =>
    new Promise<{ ok: boolean; status: number; text: () => Promise<string> }>((resolve, reject) => {
      const host = url.split('/')[2];
      calls.push(host);
      const p = plan[host];
      const t = setTimeout(() => {
        if (p.error) reject(new Error(p.error));
        else resolve({ ok: (p.status ?? 200) < 400, status: p.status ?? 200, text: async () => p.text ?? '{"elements":[]}' });
      }, p.ms);
      init.signal?.addEventListener('abort', () => {
        clearTimeout(t);
        const e = new Error('aborted');
        e.name = 'AbortError';
        reject(e);
      });
    });
}
const EPS = ['https://a.test/api', 'https://b.test/api', 'https://c.test/api'];
const ok1 = '{"elements":[{"type":"node","id":1,"lat":-27.6,"lon":-48.5,"tags":{"name":"Praia Mole","natural":"beach"}}]}';

test('servidor lento não segura a busca: o segundo, chamado depois, responde antes', async () => {
  const calls: string[] = [];
  const t0 = Date.now();
  const els = await fetchOverpass('q', {
    endpoints: EPS,
    staggerMs: 30,
    totalMs: 2000,
    fetchFn: fakeFetch({ 'a.test': { ms: 1500 }, 'b.test': { ms: 20, text: ok1 }, 'c.test': { ms: 10 } }, calls) as never,
  });
  assert.equal(els.length, 1);
  assert.ok(Date.now() - t0 < 400);
  assert.deepEqual(calls, ['a.test', 'b.test'], 'o terceiro nem precisou ser chamado');
});

test('servidor ocupado (XML) passa na hora para o próximo, sem esperar o intervalo', async () => {
  const calls: string[] = [];
  const t0 = Date.now();
  const els = await fetchOverpass('q', {
    endpoints: EPS,
    staggerMs: 1000,
    totalMs: 3000,
    fetchFn: fakeFetch({ 'a.test': { ms: 5, text: '<?xml version="1.0"?><osm/>' }, 'b.test': { ms: 5, text: ok1 }, 'c.test': { ms: 5 } }, calls) as never,
  });
  assert.equal(els.length, 1);
  assert.ok(Date.now() - t0 < 300);
});

test('todos falham: o erro diz o que houve com cada servidor', async () => {
  await assert.rejects(
    fetchOverpass('q', {
      endpoints: EPS,
      staggerMs: 5,
      totalMs: 200,
      fetchFn: fakeFetch({ 'a.test': { ms: 5, status: 429 }, 'b.test': { ms: 5, error: 'Network request failed' }, 'c.test': { ms: 1000 } }, []) as never,
    }),
    /a\.test: HTTP 429 \| b\.test: Network request failed \| c\.test: não respondeu em 0 s/,
  );
});

const attraction = (osmId: string, name: string, kind: string, km: number, wikiTitle: string | null = null) =>
  ({ osmId, name, kind, lat: -27.6, lng: -48.5, distanceKm: km, wikiLang: wikiTitle ? 'pt' : null, wikiTitle, wikidata: null, thumb: null, summary: null }) as never;

test('reserva da Wikipédia: só os tipos da categoria, com artigo primeiro e link da fonte', () => {
  const items = fromAttractions('praias', [
    attraction('wd/Q1', 'Praia Mole', 'praia', 12),
    attraction('wd/Q2', 'Praia da Joaquina', 'praia', 13, 'Praia da Joaquina'),
    attraction('wd/Q3', 'Catedral', 'historia', 1, 'Catedral'),
  ]);
  assert.deepEqual(items.map((i) => i.name), ['Praia da Joaquina', 'Praia Mole']);
  assert.equal(items[0].label, 'Praia');
  assert.deepEqual(sourceOf(items[0]), { url: 'https://pt.wikipedia.org/wiki/Praia_da_Joaquina', label: 'Wikipédia' });
  assert.deepEqual(sourceOf(items[1]), { url: 'https://www.wikidata.org/wiki/Q1', label: 'Wikidata' });
  assert.deepEqual(sourceOf({ id: 'osm/way/3', website: null }), { url: 'https://www.openstreetmap.org/way/3', label: 'OpenStreetMap' });
  assert.deepEqual(fromAttractions('comer', [attraction('wd/Q4', 'X', 'atracao', 1)]), []);
});

test('descobrir usa o servidor quando o direto falha, e a Wikipédia por último', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('Network request failed');
  }) as never;
  try {
    const viaServer = await discover('praias', LAT, LNG, {
      server: async () => JSON.parse(ok1).elements,
      attractions: async () => assert.fail('não devia chegar na Wikipédia'),
    });
    assert.deepEqual(viaServer.map((i) => [i.name, i.id]), [['Praia Mole', 'osm/node/1']]);

    const viaWiki = await discover('praias', LAT, LNG, {
      server: async () => {
        throw new Error('Busca indisponível');
      },
      attractions: async () => [attraction('wd/Q9', 'Praia do Campeche', 'praia', 16)],
    });
    assert.deepEqual(viaWiki.map((i) => i.name), ['Praia do Campeche']);

    await assert.rejects(discover('comer', LAT, LNG, { server: async () => Promise.reject(new Error('fora do ar')) }), /servidor: fora do ar/);
  } finally {
    globalThis.fetch = realFetch;
  }
});
