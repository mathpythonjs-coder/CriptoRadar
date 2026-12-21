import type { AgentContextPayload, AgentReply, Candle, Interval, MarketRow, NewsArticle, NewsResponse, Overview, SignalsResponse } from '../types';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Erro ${res.status} ao carregar ${path}`);
  }
  return (await res.json()) as T;
}

export const api = {
  markets: () => getJson<MarketRow[]>('/markets'),
  klines: (symbol: string, interval: Interval) =>
    import.meta.env.VITE_DIRECT_BINANCE === '1'
      ? klinesFromBinance(symbol, interval)
      : getJson<Candle[]>(`/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}`),
  news: () => getJson<NewsResponse>('/news'),
  newsArticle: (url: string) => getJson<NewsArticle>(`/news/article?url=${encodeURIComponent(url)}`),
  overview: () => getJson<Overview>('/overview'),
  signals: () => getJson<SignalsResponse>('/signals'),
  agent: async (question: string, context?: AgentContextPayload): Promise<AgentReply> => {
    const res = await fetch(`${API_BASE}/agent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question, context }),
    });
    const body = (await res.json().catch(() => null)) as (AgentReply & { error?: string }) | null;
    if (!res.ok || !body) throw new Error(body?.error ?? `Erro ${res.status} ao falar com o agente`);
    return body;
  },
};

/** Modo Vercel: busca o histórico direto da Binance (a API pública permite CORS). */
const BINANCE_REST = ['https://api.binance.com', 'https://data-api.binance.vision'];

type RawKline = [number, string, string, string, string, string, number, ...unknown[]];

async function klinesFromBinance(symbol: string, interval: Interval): Promise<Candle[]> {
  let lastError: unknown;
  for (const base of BINANCE_REST) {
    try {
      const res = await fetch(`${base}/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=500`);
      if (!res.ok) throw new Error(`Binance respondeu ${res.status}`);
      const raw = (await res.json()) as RawKline[];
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
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Falha ao carregar candles');
}
