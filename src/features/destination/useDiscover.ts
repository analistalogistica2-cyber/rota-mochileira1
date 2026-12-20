import { useEffect, useState } from 'react';

import { type DiscoverCategory, discover } from '@/lib/discover';
import type { Trip } from '@/lib/types';
import { getData, useData } from '@/store/data';

import { discoverSources } from './discoverSources';
import { useStatus } from '@/store/status';

const FRESH_MS = 14 * 86_400_000;

/**
 * Lugares de uma categoria no destino da viagem (OpenStreetMap; reservas em `discoverSources`).
 * Usa o que está salvo e atualiza com internet a cada 14 dias ou quando o destino muda.
 * `attempt` muda a cada "tentar de novo".
 */
export function useDiscover(trip: Pick<Trip, 'id' | 'destination_lat' | 'destination_lng'> | undefined, category: DiscoverCategory | null, attempt = 0) {
  const cacheKey = trip && category ? `${trip.id}:${category}` : null;
  const cached = useData((s) => (cacheKey ? s.discoverCache[cacheKey] : undefined));
  const online = useStatus((s) => s.online);
  const [openedAt] = useState(() => Date.now());
  const [done, setDone] = useState<{ key: string; error: string | null } | null>(null);

  const lat = trip?.destination_lat ?? null;
  const lng = trip?.destination_lng ?? null;
  const reqKey = cacheKey && lat != null && lng != null ? `${cacheKey}:${lat}:${lng}:${attempt}` : null;
  const sameSpot = cached != null && lat != null && lng != null && Math.abs(cached.lat - lat) < 1e-4 && Math.abs(cached.lng - lng) < 1e-4;
  const stale = !sameSpot || openedAt - Date.parse(cached.at) > FRESH_MS || attempt > 0;
  const shouldFetch = reqKey != null && online && stale && done?.key !== reqKey;

  useEffect(() => {
    if (!shouldFetch || !cacheKey || !category || lat == null || lng == null || reqKey == null) return;
    let cancelled = false;
    discover(category, lat, lng, discoverSources())
      .then((items) => {
        if (cancelled) return;
        getData().setDiscover(cacheKey, { at: new Date().toISOString(), lat, lng, items });
        setDone({ key: reqKey, error: null });
      })
      .catch((e) => !cancelled && setDone({ key: reqKey, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldFetch, reqKey]);

  return {
    items: sameSpot ? cached.items : null,
    savedAt: sameSpot ? cached.at : null,
    loading: shouldFetch,
    error: done?.key === reqKey ? done.error : null,
  };
}
