import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { MarketRow } from '../types';

const REFRESH_MS = 60_000;

/** Dados da CoinGecko (market cap, 1h, 7d, sparkline). O servidor já faz cache de 60s. */
export function useMarkets() {
  const [markets, setMarkets] = useState<MarketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const data = await api.markets();
        if (!active) return;
        setMarkets(data);
        setError(null);
      } catch (err) {
        if (active) setError((err as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return { markets, loading, error };
}
