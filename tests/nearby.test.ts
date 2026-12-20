// Teste da leitura dos dados do OpenStreetMap: `node --experimental-strip-types tests/nearby.test.ts`
import assert from 'node:assert/strict';

import { buildQuery, parseElements, radiusFromDelta } from '../src/lib/osm.ts';

const q = buildQuery(-12.97, -38.5, 5000, true);
assert.ok(q.includes('nwr["tourism"="hostel"](around:5000,-12.97000,-38.50000)'));
assert.ok(q.includes('guest_house'));
assert.ok(!buildQuery(-12.97, -38.5, 5000, false).includes('guest_house'));
assert.ok(q.includes('out center'));

const items = parseElements(
  [
    { type: 'node', id: 1, lat: -12.98, lon: -38.51, tags: { tourism: 'guest_house', name: 'Pousada Sol' } },
    { type: 'way', id: 2, center: { lat: -12.971, lon: -38.501 }, tags: { tourism: 'hostel', name: 'Hostel Mar', 'contact:instagram': 'hostelmar', phone: '+55 71 99999-0000', 'addr:city': 'Salvador', 'addr:street': 'Rua A', 'addr:housenumber': '10' } },
    { type: 'node', id: 3, lat: -12.99, lon: -38.52, tags: { tourism: 'hostel', name: 'Hostel Longe' } },
    { type: 'node', id: 4, lat: -12.97, lon: -38.5, tags: { tourism: 'hostel' } }, // sem nome: ignora
    { type: 'relation', id: 5, tags: { tourism: 'hostel', name: 'Sem coordenada' } }, // ignora
  ],
  -12.97,
  -38.5,
);
assert.deepEqual(items.map((i) => i.name), ['Hostel Mar', 'Hostel Longe', 'Pousada Sol']);
assert.equal(items[0].osmId, 'way/2');
assert.equal(items[0].instagram, '@hostelmar');
assert.equal(items[0].address, 'Rua A, 10');
assert.ok(items[0].distanceKm < 0.2);
assert.equal(radiusFromDelta(0.08).toFixed(1), '4.4');
assert.equal(radiusFromDelta(10), 15);
assert.equal(radiusFromDelta(0.001), 1);
console.log('✔ busca de hostels ok');
