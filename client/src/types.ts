export type Currency = 'USD' | 'BRL';
export type Interval = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';
export type StreamStatus = 'connecting' | 'connected' | 'disconnected';
export type Filter = 'all' | 'up' | 'down' | 'favorites';

export const INTERVALS: Interval[] = ['1m', '5m', '15m', '1h', '4h', '1d'];

export interface Ticker {
  symbol: string;
  price: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePercent: number;
  volume: number;
  quoteVolume: number;
  /** 1h % real (janela móvel de 60 min), calculado a partir dos negócios */
  change1h: number | null;
  eventTime: number;
  /** Horário (Binance) do último negócio executado */
  tradeTime: number;
}

export interface Candle {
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
  priceUsdRef: number | null;
  circulatingSupply: number | null;
  maxSupply?: number | null;
  athUsd?: number | null;
  athChangePct?: number | null;
  change1h: number | null;
  change7d: number | null;
  sparkline: number[];
}

/** Linha da tabela: dados da CoinGecko + preço ao vivo da Binance */
export interface CoinView extends MarketRow {
  ticker?: Ticker;
  liveMarketCap: number | null;
  signal?: CoinSignal;
  /** 4h % com o preço ao vivo sobre o fechamento de 4 horas atrás */
  change4h: number | null;
  /** Amplitude 24h: (máxima - mínima) / mínima */
  amplitude: number | null;
  /** Momento = (24h % + 2 × 1h %) × força do volume */
  momentum: number | null;
}

export type Category = 'top' | 'trending' | 'watchlist' | 'gainers' | 'losers' | 'volatile';
export type TimeWindow = 'all' | '1h' | '4h' | '24h';
export type QuickFilter = 'top10' | 'abnormal' | 'up' | 'down';

export type CoinSentiment = 'otimista' | 'neutro' | 'cuidado';
export type SignalTone = 'oversold' | 'overbought' | 'up' | 'down' | 'neutral';

export interface CoinSignal {
  symbol: string;
  lastClose: number;
  rsi: number | null;
  ema20: number | null;
  ema50: number | null;
  trend: 'alta' | 'baixa' | 'lateral';
  label: string;
  tone: SignalTone;
  ref4h: number | null;
  volumeRatio: number | null;
  volatility24h: number | null;
  newsScore: number;
  newsCount: number;
  sentiment: CoinSentiment;
  reasons: string[];
}

export interface SignalsResponse {
  updatedAt: string;
  signals: CoinSignal[];
}

export interface FearGreed {
  value: number;
  label: string;
  updatedAt: string;
}

export interface GlobalMarket {
  marketCapUsd: number;
  marketCapChange24h: number;
  volumeUsd: number;
  btcDominance: number;
  ethDominance: number;
}

export interface FuturesData {
  symbol: string;
  openInterest: number;
  openInterestUsd: number;
  volume24hUsd: number;
  lastPrice: number;
  priceChange24h: number;
  longShortRatio: number;
  longPct: number;
  shortPct: number;
  history: { time: number; longPct: number; shortPct: number }[];
}

export interface Overview {
  updatedAt: string;
  fearGreed: FearGreed | null;
  global: GlobalMarket | null;
  altSeason: { index: number; outperformers: number; total: number; label: string } | null;
  futures: FuturesData | null;
  pulse: { title: string; source: string; link: string; publishedAt: string | null; sentiment: NewsSentiment } | null;
}

export interface AgentReply {
  answer: string;
  suggestions: string[];
  generatedAt: string;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  base: string;
  condition: 'above' | 'below';
  /** Preço-alvo em USD */
  price: number;
  createdAt: number;
  triggeredAt: number | null;
}

export type NewsSentiment = 'positivo' | 'neutro' | 'alerta';

export interface NewsItem {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
  summary: string;
  image: string | null;
  score?: number;
  sentiment?: NewsSentiment;
  coins?: string[];
  contentParagraphs?: string[];
}

export interface NewsResponse {
  updatedAt: string;
  items: NewsItem[];
  sources: { source: string; ok: boolean; count: number; error?: string }[];
}

export type ServerMessage =
  | { type: 'snapshot'; tickers: Ticker[]; usdBrl: number | null; binance: StreamStatus; serverTime: number; binanceLatency: number | null }
  | { type: 'tickers'; tickers: Ticker[]; usdBrl: number | null; serverTime: number; binanceLatency: number | null }
  | { type: 'kline'; symbol: string; interval: Interval; candle: Candle; eventTime: number }
  | { type: 'pong'; t: number; serverTime: number }
  | { type: 'status'; binance: StreamStatus }
  | { type: 'error'; message: string };

export type ClientMessage =
  | { type: 'subscribe_kline'; symbol: string; interval: Interval }
  | { type: 'unsubscribe_kline'; symbol: string; interval: Interval }
  | { type: 'ping'; t: number };

export type SortKey = 'price' | '1h' | '4h' | '24h' | '7d' | 'volume' | 'mcap';
export interface SortState {
  key: SortKey;
  dir: 'asc' | 'desc';
}

export interface NewsArticle {
  title: string;
  source: string;
  publishedAt: string | null;
  imageUrl: string | null;
  contentParagraphs: string[];
  excerpt: string;
  originalUrl: string;
  readModeAvailable: boolean;
}

export interface AgentContextPayload {
  currency?: Currency;
  usdBrl?: number | null;
  coin?: {
    symbol: string;
    base: string;
    name: string;
    priceUsd: number | null;
    priceBrl: number | null;
    change1h: number | null;
    change4h: number | null;
    change24h: number | null;
    change7d: number | null;
    high24h: number | null;
    low24h: number | null;
    high7d?: number | null;
    low7d?: number | null;
    range7dPct?: number | null;
    rsi: number | null;
    ema20: number | null;
    ema50: number | null;
    userLastBuyPrice?: number | null;
  };
  macro?: {
    fearGreedValue?: number | null;
    fearGreedLabel?: string | null;
    longPct?: number | null;
    shortPct?: number | null;
    longShortRatio?: number | null;
    openInterestUsd?: number | null;
    marketCapUsd?: number | null;
    btcDominance?: number | null;
  };
  news?: { title: string; summary: string; source: string; sentiment?: string }[];
  article?: { title: string; source: string; summary: string };
}
