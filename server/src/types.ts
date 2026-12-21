import type { KlineInterval } from './config.js';

export type StreamStatus = 'connecting' | 'connected' | 'disconnected';

export interface Ticker {
  symbol: string;
  price: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePercent: number;
  /** Volume na moeda base (ex.: quantidade de BTC) */
  volume: number;
  /** Volume em USDT */
  quoteVolume: number;
  /** 1h % real: janela móvel dos últimos 60 minutos */
  change1h: number | null;
  /** Horário (Binance) do evento que gerou o preço atual */
  eventTime: number;
  /** Horário (Binance) do último negócio executado */
  tradeTime: number;
}

export interface Candle {
  /** Abertura do candle em segundos (UTC) */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closed: boolean;
}

export interface MarketRow {
  symbol: string;
  base: string;
  name: string;
  coingeckoId: string;
  image: string | null;
  rank: number | null;
  order: number;
  marketCap: number | null;
  /** Preço da CoinGecko no momento em que o market cap foi calculado */
  priceUsdRef: number | null;
  circulatingSupply: number | null;
  change1h: number | null;
  change7d: number | null;
  sparkline: number[];
}

export interface NewsItem {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
  summary: string;
  image: string | null;
}

export interface NewsSourceStatus {
  source: string;
  ok: boolean;
  count: number;
  error?: string;
}

export interface NewsResponse {
  updatedAt: string;
  items: NewsItem[];
  sources: NewsSourceStatus[];
}

export type ServerMessage =
  | { type: 'snapshot'; tickers: Ticker[]; usdBrl: number | null; binance: StreamStatus; serverTime: number; binanceLatency: number | null }
  | { type: 'tickers'; tickers: Ticker[]; usdBrl: number | null; serverTime: number; binanceLatency: number | null }
  | { type: 'kline'; symbol: string; interval: KlineInterval; candle: Candle; eventTime: number }
  | { type: 'pong'; t: number; serverTime: number }
  | { type: 'status'; binance: StreamStatus }
  | { type: 'error'; message: string };
