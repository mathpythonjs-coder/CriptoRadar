import dotenv from 'dotenv';

dotenv.config({ quiet: true });

export interface CoinConfig {
  /** Par negociado na Binance (ex.: BTCUSDT) */
  symbol: string;
  /** Sigla da moeda (ex.: BTC) */
  base: string;
  /** Nome amigável (usado se a CoinGecko estiver fora do ar) */
  name: string;
  /** ID da moeda na CoinGecko */
  coingeckoId: string;
}

export const PORT = Number(process.env.PORT ?? 4000);
export const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173';
export const BINANCE_WS_BASE = process.env.BINANCE_WS_BASE || 'wss://stream.binance.com:9443';
export const BINANCE_REST_BASE = process.env.BINANCE_REST_BASE || 'https://api.binance.com';
export const COINGECKO_API_KEY = process.env.COINGECKO_API_KEY ?? '';

export const COINS: CoinConfig[] = [
  { symbol: 'BTCUSDT', base: 'BTC', name: 'Bitcoin', coingeckoId: 'bitcoin' },
  { symbol: 'ETHUSDT', base: 'ETH', name: 'Ethereum', coingeckoId: 'ethereum' },
  { symbol: 'BNBUSDT', base: 'BNB', name: 'BNB', coingeckoId: 'binancecoin' },
  { symbol: 'SOLUSDT', base: 'SOL', name: 'Solana', coingeckoId: 'solana' },
  { symbol: 'XRPUSDT', base: 'XRP', name: 'XRP', coingeckoId: 'ripple' },
  { symbol: 'ADAUSDT', base: 'ADA', name: 'Cardano', coingeckoId: 'cardano' },
  { symbol: 'DOGEUSDT', base: 'DOGE', name: 'Dogecoin', coingeckoId: 'dogecoin' },
  { symbol: 'TRXUSDT', base: 'TRX', name: 'TRON', coingeckoId: 'tron' },
  { symbol: 'AVAXUSDT', base: 'AVAX', name: 'Avalanche', coingeckoId: 'avalanche-2' },
  { symbol: 'LINKUSDT', base: 'LINK', name: 'Chainlink', coingeckoId: 'chainlink' },
  { symbol: 'DOTUSDT', base: 'DOT', name: 'Polkadot', coingeckoId: 'polkadot' },
  { symbol: 'LTCUSDT', base: 'LTC', name: 'Litecoin', coingeckoId: 'litecoin' },
  { symbol: 'SHIBUSDT', base: 'SHIB', name: 'Shiba Inu', coingeckoId: 'shiba-inu' },
  { symbol: 'NEARUSDT', base: 'NEAR', name: 'NEAR Protocol', coingeckoId: 'near' },
  { symbol: 'UNIUSDT', base: 'UNI', name: 'Uniswap', coingeckoId: 'uniswap' },
];

/** Par usado como cotação do dólar em reais (USDT ≈ US$ 1) */
export const FX_SYMBOL = 'USDTBRL';

export const KLINE_INTERVALS = ['1m', '5m', '15m', '1h', '4h', '1d'] as const;
export type KlineInterval = (typeof KLINE_INTERVALS)[number];

export const ALLOWED_SYMBOLS = new Set(COINS.map((c) => c.symbol));

export function isKlineInterval(value: unknown): value is KlineInterval {
  return typeof value === 'string' && (KLINE_INTERVALS as readonly string[]).includes(value);
}

/** Tempos de cache em milissegundos */
export const TTL = {
  markets: 60_000,
  news: 5 * 60_000,
  klines: 5_000,
};

export const KLINE_LIMIT = 500;
