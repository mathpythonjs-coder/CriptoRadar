import { BINANCE_REST_BASE, KLINE_LIMIT, TTL, type KlineInterval } from '../config.js';
import { TTLCache } from '../lib/cache.js';
import { fetchJson } from '../lib/http.js';
import type { Candle } from '../types.js';

/** [openTime, open, high, low, close, volume, closeTime, ...] */
type RawKline = [number, string, string, string, string, string, number, ...unknown[]];

const cache = new TTLCache();

export function getKlines(symbol: string, interval: KlineInterval): Promise<Candle[]> {
  return cache.getOrSet(`klines:${symbol}:${interval}`, TTL.klines, async () => {
    const params = new URLSearchParams({ symbol, interval, limit: String(KLINE_LIMIT) });
    const raw = await fetchJson<RawKline[]>(`${BINANCE_REST_BASE}/api/v3/klines?${params}`);
    const now = Date.now();
    return raw.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5]),
      closed: k[6] < now,
    }));
  });
}
