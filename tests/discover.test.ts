// Descobrir por categoria: `npm test`
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildDiscoverQuery, parseDiscover } from '../src/lib/discover.ts';

// centro de Florianópolis
const LAT = -27.5954;
const LNG = -48.548;

test('busca de restaurantes pede só lugares com nome, no raio da categoria', () => {
  const q = buildDiscoverQuery('comer', LAT, LNG);
  assert.match(q, /\[out:json\]/);
  assert.match(q, /nwr\["amenity"~"\^\(restaurant\|cafe\|fast_food\|ice_cream\)\$"\]\["name"\]\(around:6000,-27\.59540,-48\.54800\);/);
  assert.match(q, /out tags center 250;$/);
});

test('busca de natureza junta cachoeira, mirante, morro, reserva e lagoa', () => {
  const q = buildDiscoverQuery('natureza', LAT, LNG);
  for (const f of ['"waterway"="waterfall"', '"tourism"="viewpoint"', '"natural"="peak"', '"leisure"="nature_reserve"', '"water"="lagoon"']) assert.ok(q.includes(f), f);
  assert.ok(q.includes('around:30000'));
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
