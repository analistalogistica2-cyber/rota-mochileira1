import { useEffect, useState } from 'react';

import { destinationIdeas, hostelPrice } from '@/lib/destination';
import type { Trip } from '@/lib/types';
import { getData, useData } from '@/store/data';
import { useStatus } from '@/store/status';

const FRESH_MS = 7 * 86_400_000;

/**
 * Ideias de lugares e diária média de hostel do destino da viagem.
 * Usa o que está salvo no celular e atualiza com internet a cada 7 dias (ou se o destino mudou).
 * `withIdeas` = também busca os lugares para conhecer (mais pesado); sem ele, só a diária.
 */
export function useDestinationInfo(trip: Pick<Trip, 'id' | 'destination_lat' | 'destination_lng'> | undefined, withIdeas = false) {
  const info = useData((s) => (trip ? s.destinationInfo[trip.id] : undefined));
  const online = useStatus((s) => s.online);
  // hora de quando a tela abriu: decide se o que está salvo ainda vale
  const [openedAt] = useState(() => Date.now());
  const [done, setDone] = useState<{ key: string; error: string | null } | null>(null);

  const lat = trip?.destination_lat ?? null;
  const lng = trip?.destination_lng ?? null;
  const key = trip && lat != null && lng != null ? `${trip.id}:${lat}:${lng}:${withIdeas}` : null;
  const sameSpot = info != null && lat != null && lng != null && Math.abs(info.lat - lat) < 1e-4 && Math.abs(info.lng - lng) < 1e-4;
  const stale = !sameSpot || openedAt - Date.parse(info.at) > FRESH_MS || (withIdeas && info.ideas == null);
  const shouldFetch = key != null && online && stale && done?.key !== key;

  useEffect(() => {
    if (!shouldFetch || !trip || lat == null || lng == null || key == null) return;
    let cancelled = false;
    const job = withIdeas
      ? destinationIdeas(lat, lng)
      : hostelPrice(lat, lng).then((price) => ({ price, ideas: sameSpot ? (info?.ideas ?? null) : null, warning: null }));
    job
      .then((r) => {
        if (cancelled) return;
        getData().setDestinationInfo(trip.id, { at: new Date().toISOString(), lat, lng, price: r.price, ideas: r.ideas });
        setDone({ key, error: r.warning });
      })
      .catch((e) => !cancelled && setDone({ key, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldFetch, key]);

  return {
    price: sameSpot ? (info?.price ?? null) : null,
    ideas: sameSpot ? (info?.ideas ?? null) : null,
    loading: shouldFetch,
    error: done?.key === key ? done.error : null,
  };
}
