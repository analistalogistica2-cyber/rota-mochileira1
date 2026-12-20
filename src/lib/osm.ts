/**
 * Funções puras para ler dados do OpenStreetMap (hostels e pousadas).
 * Exige atribuição "© OpenStreetMap" na tela.
 */

export type NearbyKind = 'hostel' | 'pousada';

export type NearbyPlace = {
  osmId: string;
  kind: NearbyKind;
  name: string;
  lat: number;
  lng: number;
  city: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  instagram: string | null;
  distanceKm: number;
};


export type OsmElement = {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function buildQuery(lat: number, lng: number, radiusM: number, includePousadas: boolean) {
  const around = `(around:${Math.round(radiusM)},${lat.toFixed(5)},${lng.toFixed(5)})`;
  return `[out:json][timeout:25];
(
  nwr["tourism"="hostel"]${around};
  ${includePousadas ? `nwr["tourism"="guest_house"]${around};` : ''}
);
out center 150;`;
}

export function parseElements(elements: OsmElement[], lat: number, lng: number): NearbyPlace[] {
  const out: NearbyPlace[] = [];
  for (const el of elements) {
    const t = el.tags ?? {};
    const pLat = el.lat ?? el.center?.lat;
    const pLng = el.lon ?? el.center?.lon;
    if (pLat == null || pLng == null) continue;
    const name = t.name ?? t['name:pt'] ?? t.brand;
    if (!name) continue;
    const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ');
    const instagram = t['contact:instagram'] ?? null;
    out.push({
      osmId: `${el.type}/${el.id}`,
      kind: t.tourism === 'hostel' ? 'hostel' : 'pousada',
      name,
      lat: pLat,
      lng: pLng,
      city: t['addr:city'] ?? null,
      address: street || null,
      phone: t.phone ?? t['contact:phone'] ?? t['contact:whatsapp'] ?? t.mobile ?? null,
      website: t.website ?? t['contact:website'] ?? t.url ?? null,
      instagram: instagram ? (instagram.startsWith('http') ? instagram : `@${instagram.replace(/^@/, '')}`) : null,
      distanceKm: distanceKm(lat, lng, pLat, pLng),
    });
  }
  // hostels primeiro, depois mais perto
  return out.sort((a, b) => (a.kind === b.kind ? a.distanceKm - b.distanceKm : a.kind === 'hostel' ? -1 : 1));
}

/** Raio de busca a partir do zoom do mapa: entre 1 e 15 km. */
export function radiusFromDelta(latitudeDelta: number) {
  return Math.min(15, Math.max(1, (latitudeDelta * 111) / 2));
}

/** Melhor contato para guardar no catálogo do app. */
export function bestContact(p: NearbyPlace): string | null {
  return p.instagram ?? p.website ?? p.phone ?? null;
}
