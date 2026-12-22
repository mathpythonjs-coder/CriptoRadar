// Núcleo de dados do CriptoRadar.
// O MESMO arquivo roda no servidor Node (/server) e nas funções serverless da Vercel (/api).
// Sem imports: só usa fetch e process.env.

// ======================= Moedas =======================

export interface CoinDef {
  symbol: string;
  base: string;
  name: string;
  coingeckoId: string;
  aliases: string[];
}

export const COINS: CoinDef[] = [
  { symbol: 'BTCUSDT', base: 'BTC', name: 'Bitcoin', coingeckoId: 'bitcoin', aliases: ['bitcoin', 'btc'] },
  { symbol: 'ETHUSDT', base: 'ETH', name: 'Ethereum', coingeckoId: 'ethereum', aliases: ['ethereum', 'ether', 'eth'] },
  { symbol: 'BNBUSDT', base: 'BNB', name: 'BNB', coingeckoId: 'binancecoin', aliases: ['bnb'] },
  { symbol: 'SOLUSDT', base: 'SOL', name: 'Solana', coingeckoId: 'solana', aliases: ['solana', 'sol'] },
  { symbol: 'XRPUSDT', base: 'XRP', name: 'XRP', coingeckoId: 'ripple', aliases: ['xrp', 'ripple'] },
  { symbol: 'ADAUSDT', base: 'ADA', name: 'Cardano', coingeckoId: 'cardano', aliases: ['cardano', 'ada'] },
  { symbol: 'DOGEUSDT', base: 'DOGE', name: 'Dogecoin', coingeckoId: 'dogecoin', aliases: ['dogecoin', 'doge'] },
  { symbol: 'TRXUSDT', base: 'TRX', name: 'TRON', coingeckoId: 'tron', aliases: ['tron', 'trx'] },
  { symbol: 'AVAXUSDT', base: 'AVAX', name: 'Avalanche', coingeckoId: 'avalanche-2', aliases: ['avalanche', 'avax'] },
  { symbol: 'LINKUSDT', base: 'LINK', name: 'Chainlink', coingeckoId: 'chainlink', aliases: ['chainlink', 'link'] },
  { symbol: 'DOTUSDT', base: 'DOT', name: 'Polkadot', coingeckoId: 'polkadot', aliases: ['polkadot', 'dot'] },
  { symbol: 'LTCUSDT', base: 'LTC', name: 'Litecoin', coingeckoId: 'litecoin', aliases: ['litecoin', 'ltc'] },
  { symbol: 'SHIBUSDT', base: 'SHIB', name: 'Shiba Inu', coingeckoId: 'shiba-inu', aliases: ['shiba', 'shib'] },
  { symbol: 'NEARUSDT', base: 'NEAR', name: 'NEAR Protocol', coingeckoId: 'near', aliases: ['near protocol', 'near'] },
  { symbol: 'UNIUSDT', base: 'UNI', name: 'Uniswap', coingeckoId: 'uniswap', aliases: ['uniswap', 'uni'] },
];

// ======================= Infra: cache + HTTP =======================

const env = (key: string): string => (typeof process !== 'undefined' ? (process.env[key] ?? '') : '');

interface CacheEntry {
  value: unknown;
  expires: number;
}
const store = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

/** Cache em memória com TTL, uma busca por vez por chave e dado antigo em caso de erro */
async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const request = loader()
    .then((value) => {
      store.set(key, { value, expires: Date.now() + ttlMs });
      return value;
    })
    .catch((err: unknown) => {
      if (hit) {
        // Falhou: segura o dado antigo por mais 1/4 do TTL antes de tentar de novo
        store.set(key, { value: hit.value, expires: Date.now() + ttlMs / 4 });
        return hit.value as T;
      }
      throw err;
    })
    .finally(() => inflight.delete(key));

  inflight.set(key, request);
  return request;
}

async function getJson<T>(url: string, headers: Record<string, string> = {}, timeoutMs = 9000): Promise<T> {
  const res = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': 'CriptoRadar/1.0', ...headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url.split('?')[0]}`);
  return (await res.json()) as T;
}

const SPOT_BASES = [env('BINANCE_REST_BASE') || 'https://api.binance.com', 'https://data-api.binance.vision'];
const FUTURES_BASE = env('BINANCE_FUTURES_BASE') || 'https://fapi.binance.com';

/** API spot da Binance com endpoint reserva (data-api.binance.vision) */
async function spot<T>(path: string): Promise<T> {
  let lastError: unknown;
  for (const base of SPOT_BASES) {
    try {
      return await getJson<T>(`${base}${path}`);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Binance indisponível');
}

function coingeckoHeaders(): Record<string, string> {
  const key = env('COINGECKO_API_KEY');
  return key ? { 'x-cg-demo-api-key': key } : {};
}

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

// ======================= Mercado (CoinGecko) =======================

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

interface CgMarket {
  id: string;
  name: string;
  image: string;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  circulating_supply: number | null;
  max_supply?: number | null;
  ath?: number | null;
  ath_change_percentage?: number | null;
  total_volume: number | null;
  price_change_percentage_1h_in_currency?: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  sparkline_in_7d?: { price: number[] };
}

function downsample(values: number[], target = 56): number[] {
  if (values.length <= target) return values;
  const step = values.length / target;
  const out: number[] = [];
  for (let i = 0; i < target; i++) out.push(values[Math.floor(i * step)]);
  out.push(values[values.length - 1]);
  return out;
}

async function loadCgMarkets(): Promise<Map<string, CgMarket>> {
  try {
    const list = await cached('cg:markets', 60_000, async () => {
      const params = new URLSearchParams({
        vs_currency: 'usd',
        ids: COINS.map((c) => c.coingeckoId).join(','),
        price_change_percentage: '1h,24h,7d',
        sparkline: 'true',
        per_page: '250',
        page: '1',
      });
      return getJson<CgMarket[]>(`https://api.coingecko.com/api/v3/coins/markets?${params}`, coingeckoHeaders());
    });
    return new Map(list.map((m) => [m.id, m]));
  } catch {
    return new Map();
  }
}

export async function getMarkets(): Promise<MarketRow[]> {
  const byId = await loadCgMarkets();
  return COINS.map((coin, index) => {
    const m = byId.get(coin.coingeckoId);
    return {
      symbol: coin.symbol,
      base: coin.base,
      name: m?.name ?? coin.name,
      coingeckoId: coin.coingeckoId,
      image: m?.image ?? null,
      rank: m?.market_cap_rank ?? null,
      order: index,
      marketCap: m?.market_cap ?? null,
      priceUsdRef: m?.current_price ?? null,
      circulatingSupply: m?.circulating_supply ?? null,
      maxSupply: m?.max_supply ?? null,
      athUsd: m?.ath ?? null,
      athChangePct: m?.ath_change_percentage ?? null,
      change1h: m?.price_change_percentage_1h_in_currency ?? null,
      change7d: m?.price_change_percentage_7d_in_currency ?? null,
      sparkline: downsample(m?.sparkline_in_7d?.price ?? []),
    };
  });
}

// ======================= Notícias (RSS) + sentimento =======================

export type NewsSentiment = 'positivo' | 'neutro' | 'alerta';

export interface NewsItem {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
  summary: string;
  image: string | null;
  score: number;
  sentiment: NewsSentiment;
  coins: string[];
  contentParagraphs?: string[];
}

export interface NewsResponse {
  updatedAt: string;
  items: NewsItem[];
  sources: { source: string; ok: boolean; count: number; error?: string }[];
}

const FEEDS = [
  { source: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
  { source: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
  { source: 'Decrypt', url: 'https://decrypt.co/feed' },
  { source: 'Livecoins', url: 'https://livecoins.com.br/feed/' },
  { source: 'Portal do Bitcoin', url: 'https://portaldobitcoin.uol.com.br/feed/' },
];

const POSITIVE_WORDS = [
  'alta', 'sobe', 'subiu', 'dispara', 'disparou', 'recorde', 'maxima', 'aprova', 'aprovacao', 'aprovado', 'ganho',
  'ganhos', 'rali', 'valoriza', 'valorizacao', 'otimismo', 'entrada', 'entradas', 'adocao', 'parceria', 'avanca',
  'bull', 'bullish', 'surge', 'surges', 'soar', 'soars', 'rally', 'rallies', 'record', 'high', 'approval', 'approves',
  'approved', 'gain', 'gains', 'jump', 'jumps', 'inflow', 'inflows', 'adoption', 'partnership', 'breakout', 'rebound',
  'recovers', 'upgrade', 'launch', 'launches',
];

const NEGATIVE_WORDS = [
  'queda', 'cai', 'caiu', 'despenca', 'despencou', 'hack', 'hacker', 'ataque', 'golpe', 'fraude', 'liquidacao',
  'liquidacoes', 'perda', 'perdas', 'processo', 'proibe', 'proibicao', 'medo', 'saida', 'saidas', 'crise', 'risco',
  'bear', 'bearish', 'crash', 'crashes', 'plunge', 'plunges', 'drop', 'drops', 'fall', 'falls', 'slump', 'exploit',
  'lawsuit', 'sues', 'ban', 'bans', 'outflow', 'outflows', 'fraud', 'scam', 'liquidation', 'liquidations', 'selloff',
  'sell-off', 'fear', 'warning', 'collapse', 'decline', 'declines', 'probe', 'investigation',
];

const POSITIVE_SET = new Set(POSITIVE_WORDS);
const NEGATIVE_SET = new Set(NEGATIVE_WORDS);

/** Pontua um texto: +1 por palavra positiva, -1 por negativa (léxico PT + EN) */
export function scoreText(text: string): number {
  const words = normalize(text).split(/[^a-z0-9-]+/);
  let score = 0;
  for (const w of words) {
    if (POSITIVE_SET.has(w)) score += 1;
    else if (NEGATIVE_SET.has(w)) score -= 1;
  }
  return score;
}

const toSentiment = (score: number): NewsSentiment => (score > 0 ? 'positivo' : score < 0 ? 'alerta' : 'neutro');

function mentionedCoins(text: string): string[] {
  const t = ` ${normalize(text).replace(/[^a-z0-9 ]+/g, ' ')} `;
  return COINS.filter((c) => c.aliases.some((a) => t.includes(` ${a} `))).map((c) => c.symbol);
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

const stripTags = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

function xmlTag(xml: string, name: string): string | undefined {
  const match = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return match ? decode(match[1]).trim() : undefined;
}

function xmlAttr(xml: string, name: string, attribute: string): string | undefined {
  const match = xml.match(new RegExp(`<${name}\\s[^>]*${attribute}=["']([^"']+)["']`, 'i'));
  return match ? decode(match[1]) : undefined;
}

/** Remove rodapés padrão de feeds WordPress/RSS antes de truncar o resumo */
export function cleanSummary(text: string): string {
  return text
    .replace(/\s*(O post|The post|O artigo)\b[\s\S]*?\b(apareceu primeiro|appeared first|foi publicado|aparece)[\s\S]*$/i, '')
    .replace(/\s*(Fonte|Source|Via|Leia mais|Read more|Continue reading|Continue lendo)\s*:?[\s\S]*$/i, '')
    .replace(/\s*(\[(…|\.\.\.|&hellip;)\]|…|\.\.\.)\s*$/, '')
    .trim();
}

const isHttp = (v?: string): v is string => !!v && /^https?:\/\//i.test(v.trim());

function parseFeed(xml: string, source: string): NewsItem[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  const items: NewsItem[] = [];
  for (const block of blocks) {
    const title = stripTags(decode(xmlTag(block, 'title') ?? ''));
    const link = (xmlTag(block, 'link') ?? '').trim();
    if (!title || !isHttp(link)) continue;
    const rawDate = xmlTag(block, 'pubDate') ?? xmlTag(block, 'dc:date');
    const date = rawDate ? new Date(rawDate) : null;
    const publishedAt = date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
    const enclosureType = xmlAttr(block, 'enclosure', 'type') ?? 'image';
    const image =
      [
        enclosureType.startsWith('image') ? xmlAttr(block, 'enclosure', 'url') : undefined,
        xmlAttr(block, 'media:content', 'url'),
        xmlAttr(block, 'media:thumbnail', 'url'),
      ].find(isHttp) ?? null;
    const rawDesc = xmlTag(block, 'description') ?? '';
    const summary = cleanSummary(stripTags(decode(rawDesc))).slice(0, 220);
    const rawEncoded = xmlTag(block, 'content:encoded') ?? '';
    const contentSource = rawEncoded || rawDesc;
    const encodedDecoded = decode(contentSource);
    const encodedParas = [...encodedDecoded.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => cleanSummary(stripTags(m[1])).replace(/\s+([.,;:!?])/g, '$1').trim())
      .filter((p) => p.length >= 30 && !BOILERPLATE_RE.test(p))
      .slice(0, 28);
    const score = scoreText(`${title} ${summary}`);
    const coins = mentionedCoins(`${title} ${summary}`);
    const isCryptoRelevant =
      coins.length > 0 ||
      /\b(cripto|crypto|bitcoin|btc|ethereum|ether|eth|solana|sol|blockchain|token|defi|nft|stablecoin|usdt|usdc|binance|coinbase|exchange|etf|sec|fed|juros|dolar|web3|miner|staking|altcoin|halving|carteira|wallet)\b/i.test(
        normalize(`${title} ${summary}`),
      );
    if (!isCryptoRelevant) continue;
    items.push({
      id: link,
      title,
      link,
      source,
      publishedAt,
      summary,
      image,
      score,
      sentiment: toSentiment(score),
      coins,
      ...(encodedParas.length >= 2 ? { contentParagraphs: encodedParas } : {}),
    });
  }
  return items;
}

async function loadFeed(feed: { source: string; url: string }): Promise<NewsItem[]> {
  const res = await fetch(feed.url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; CriptoRadar/1.0; leitor RSS)',
      Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseFeed(await res.text(), feed.source);
}

export function getNews(): Promise<NewsResponse> {
  return cached('news', 5 * 60_000, async () => {
    const results = await Promise.allSettled(FEEDS.map(loadFeed));
    const sources: NewsResponse['sources'] = [];
    const all: NewsItem[] = [];
    results.forEach((r, i) => {
      const source = FEEDS[i].source;
      if (r.status === 'fulfilled') {
        all.push(...r.value);
        sources.push({ source, ok: true, count: r.value.length });
      } else {
        sources.push({ source, ok: false, count: 0, error: (r.reason as Error)?.message ?? 'erro' });
      }
    });
    if (all.length === 0) throw new Error('Nenhum feed de notícias respondeu');
    const unique = new Map<string, NewsItem>();
    for (const item of all) if (!unique.has(item.link)) unique.set(item.link, item);
    const items = [...unique.values()]
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
      .slice(0, 80);
    return { updatedAt: new Date().toISOString(), items, sources };
  });
}

async function newsOrEmpty(): Promise<NewsItem[]> {
  try {
    return (await getNews()).items;
  } catch {
    return [];
  }
}

// ======================= Medo & Ganância =======================

export interface FearGreed {
  value: number;
  label: string;
  updatedAt: string;
}

function fearGreedLabel(v: number): string {
  if (v < 25) return 'Medo extremo';
  if (v < 45) return 'Medo';
  if (v <= 55) return 'Neutro';
  if (v < 75) return 'Ganância';
  return 'Ganância extrema';
}

export function getFearGreed(): Promise<FearGreed> {
  return cached('fng', 60 * 60_000, async () => {
    const res = await getJson<{ data: { value: string; timestamp: string }[] }>('https://api.alternative.me/fng/?limit=1');
    const d = res.data[0];
    const value = Number(d.value);
    return { value, label: fearGreedLabel(value), updatedAt: new Date(Number(d.timestamp) * 1000).toISOString() };
  });
}

// ======================= Mercado global (CoinGecko) =======================

export interface GlobalMarket {
  marketCapUsd: number;
  marketCapChange24h: number;
  volumeUsd: number;
  btcDominance: number;
  ethDominance: number;
}

export function getGlobal(): Promise<GlobalMarket> {
  return cached('cg:global', 5 * 60_000, async () => {
    const { data } = await getJson<{
      data: {
        total_market_cap: Record<string, number>;
        total_volume: Record<string, number>;
        market_cap_percentage: Record<string, number>;
        market_cap_change_percentage_24h_usd: number;
      };
    }>('https://api.coingecko.com/api/v3/global', coingeckoHeaders());
    return {
      marketCapUsd: data.total_market_cap.usd,
      marketCapChange24h: round(data.market_cap_change_percentage_24h_usd),
      volumeUsd: data.total_volume.usd,
      btcDominance: round(data.market_cap_percentage.btc ?? 0),
      ethDominance: round(data.market_cap_percentage.eth ?? 0),
    };
  });
}

// ======================= Futuros (Binance Futures) =======================

export interface FuturesPoint {
  time: number;
  longPct: number;
  shortPct: number;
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
  history: FuturesPoint[];
}

export function getFutures(symbol = 'BTCUSDT'): Promise<FuturesData> {
  return cached(`futures:${symbol}`, 30_000, async () => {
    const [oi, ticker, ratio] = await Promise.all([
      getJson<{ openInterest: string }>(`${FUTURES_BASE}/fapi/v1/openInterest?symbol=${symbol}`),
      getJson<{ lastPrice: string; quoteVolume: string; priceChangePercent: string }>(
        `${FUTURES_BASE}/fapi/v1/ticker/24hr?symbol=${symbol}`,
      ),
      getJson<{ longAccount: string; shortAccount: string; longShortRatio: string; timestamp: number }[]>(
        `${FUTURES_BASE}/futures/data/globalLongShortAccountRatio?symbol=${symbol}&period=5m&limit=24`,
      ),
    ]);
    const lastPrice = Number(ticker.lastPrice);
    const openInterest = Number(oi.openInterest);
    const history = ratio.map((r) => ({
      time: r.timestamp,
      longPct: round(Number(r.longAccount) * 100, 1),
      shortPct: round(Number(r.shortAccount) * 100, 1),
    }));
    const last = ratio[ratio.length - 1];
    return {
      symbol,
      openInterest,
      openInterestUsd: openInterest * lastPrice,
      volume24hUsd: Number(ticker.quoteVolume),
      lastPrice,
      priceChange24h: round(Number(ticker.priceChangePercent)),
      longShortRatio: last ? round(Number(last.longShortRatio)) : 1,
      longPct: last ? round(Number(last.longAccount) * 100, 1) : 50,
      shortPct: last ? round(Number(last.shortAccount) * 100, 1) : 50,
      history,
    };
  });
}

// ======================= Sinais técnicos (RSI, EMA) + sentimento =======================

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
  /** Preço de 4 horas atrás (fechamento do candle de 1h), para calcular 4h % com o preço ao vivo */
  ref4h: number | null;
  /** Volume das últimas 24h ÷ média de 24h dos dias anteriores (1,5+ = volume anormal) */
  volumeRatio: number | null;
  /** Volatilidade diária estimada (% desvio padrão dos retornos de 1h nas últimas 24h) */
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

/** RSI de Wilder (14 períodos) */
export function rsi(closes: number[], period = 14): number | null {
  if (closes.length <= period) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gain += diff;
    else loss -= diff;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
  }
  if (avgLoss === 0) return 100;
  return 100 - 100 / (1 + avgGain / avgLoss);
}

export function ema(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  let e = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < values.length; i++) e = values[i] * k + e * (1 - k);
  return e;
}

type RawKline = [number, string, string, string, string, string, number, string, ...unknown[]];

async function coinSignal(coin: CoinDef, news: NewsItem[]): Promise<CoinSignal> {
  const klines = await spot<RawKline[]>(`/api/v3/klines?symbol=${coin.symbol}&interval=1h&limit=100`);
  const closes = klines.map((k) => Number(k[4]));
  const quoteVolumes = klines.map((k) => Number(k[7]));
  const last = closes[closes.length - 1];

  const r = rsi(closes);
  const e20 = ema(closes, 20);
  const e50 = ema(closes, 50);

  let trend: CoinSignal['trend'] = 'lateral';
  if (e20 && e50 && last > e20 && e20 > e50) trend = 'alta';
  else if (e20 && e50 && last < e20 && e20 < e50) trend = 'baixa';

  const ref4h = closes.length >= 5 ? closes[closes.length - 5] : null;

  let volumeRatio: number | null = null;
  if (quoteVolumes.length >= 48) {
    const recent = quoteVolumes.slice(-24).reduce((a, b) => a + b, 0);
    const older = quoteVolumes.slice(0, -24);
    const avgDay = (older.reduce((a, b) => a + b, 0) / older.length) * 24;
    volumeRatio = avgDay > 0 ? round(recent / avgDay) : null;
  }

  let volatility24h: number | null = null;
  if (closes.length >= 25) {
    const rets: number[] = [];
    for (let i = closes.length - 24; i < closes.length; i++) rets.push(Math.log(closes[i] / closes[i - 1]));
    const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
    const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length;
    volatility24h = round(Math.sqrt(variance) * Math.sqrt(24) * 100);
  }

  const related = news.filter((n) => n.coins.includes(coin.symbol)).slice(0, 10);
  const newsScore = related.length ? round(related.reduce((a, n) => a + Math.sign(n.score), 0) / related.length) : 0;

  const rr = r == null ? null : Math.round(r);
  let label = 'Estável';
  let tone: SignalTone = 'neutral';
  if (rr != null && rr <= 30) {
    label = `RSI ${rr} • Sobrevenda`;
    tone = 'oversold';
  } else if (rr != null && rr >= 70) {
    label = `RSI ${rr} • Sobrecompra`;
    tone = 'overbought';
  } else if (trend === 'alta') {
    label = `RSI ${rr ?? '—'} • Alta`;
    tone = 'up';
  } else if (trend === 'baixa') {
    label = `RSI ${rr ?? '—'} • Baixa`;
    tone = 'down';
  } else if (rr != null) {
    label = `RSI ${rr} • Estável`;
  }

  const reasons: string[] = [];
  let score = 0;
  if (trend === 'alta') {
    score += 1;
    reasons.push('preço acima das médias EMA20 e EMA50 (1h)');
  } else if (trend === 'baixa') {
    score -= 1;
    reasons.push('preço abaixo das médias EMA20 e EMA50 (1h)');
  }
  if (newsScore >= 0.3) {
    score += 1;
    reasons.push(`notícias recentes mais positivas (${related.length})`);
  } else if (newsScore <= -0.3) {
    score -= 1;
    reasons.push(`notícias recentes mais negativas (${related.length})`);
  }

  let sentiment: CoinSentiment = score >= 1 ? 'otimista' : score <= -1 ? 'cuidado' : 'neutro';
  if (rr != null && rr >= 75) {
    sentiment = 'cuidado';
    reasons.push(`RSI ${rr}: subiu rápido demais, risco de correção`);
  }
  if (volatility24h != null && volatility24h >= 8) {
    sentiment = 'cuidado';
    reasons.push(`volatilidade alta (${volatility24h.toFixed(1).replace('.', ',')}% ao dia)`);
  }
  if (rr != null && rr <= 30) reasons.push(`RSI ${rr}: caiu rápido, pode estar esticado para baixo`);
  if (reasons.length === 0) reasons.push('sem tendência clara e notícias neutras');

  return {
    symbol: coin.symbol,
    lastClose: last,
    rsi: r == null ? null : round(r, 1),
    ema20: e20,
    ema50: e50,
    trend,
    label,
    tone,
    ref4h,
    volumeRatio,
    volatility24h,
    newsScore,
    newsCount: related.length,
    sentiment,
    reasons,
  };
}

export function getSignals(): Promise<SignalsResponse> {
  return cached('signals', 5 * 60_000, async () => {
    const news = await newsOrEmpty();
    const results = await Promise.allSettled(COINS.map((c) => coinSignal(c, news)));
    const signals = results
      .filter((r): r is PromiseFulfilledResult<CoinSignal> => r.status === 'fulfilled')
      .map((r) => r.value);
    if (signals.length === 0) throw new Error('Não foi possível calcular os sinais técnicos');
    return { updatedAt: new Date().toISOString(), signals };
  });
}

// ======================= Visão geral do painel =======================

export interface AltSeason {
  index: number;
  outperformers: number;
  total: number;
  label: string;
}

export interface Overview {
  updatedAt: string;
  fearGreed: FearGreed | null;
  global: GlobalMarket | null;
  altSeason: AltSeason | null;
  futures: FuturesData | null;
  pulse: { title: string; source: string; link: string; publishedAt: string | null; sentiment: NewsSentiment } | null;
}

/** Quantas das altcoins do painel renderam mais que o BTC em 7 dias (0–100) */
export async function getAltSeason(): Promise<AltSeason | null> {
  const byId = await loadCgMarkets();
  const btc = byId.get('bitcoin')?.price_change_percentage_7d_in_currency;
  if (btc == null) return null;
  const alts = COINS.filter((c) => c.symbol !== 'BTCUSDT')
    .map((c) => byId.get(c.coingeckoId)?.price_change_percentage_7d_in_currency)
    .filter((v): v is number => v != null);
  if (alts.length === 0) return null;
  const outperformers = alts.filter((v) => v > btc).length;
  const index = Math.round((outperformers / alts.length) * 100);
  const label = index >= 75 ? 'Temporada de altcoins' : index <= 25 ? 'Temporada do Bitcoin' : 'Equilibrado';
  return { index, outperformers, total: alts.length, label };
}

const valueOrNull = <T>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

export async function getOverview(): Promise<Overview> {
  const [fng, global, alt, futures, news] = await Promise.allSettled([
    getFearGreed(),
    getGlobal(),
    getAltSeason(),
    getFutures('BTCUSDT'),
    newsOrEmpty(),
  ]);
  const latest = valueOrNull(news)?.[0];
  return {
    updatedAt: new Date().toISOString(),
    fearGreed: valueOrNull(fng),
    global: valueOrNull(global),
    altSeason: valueOrNull(alt),
    futures: valueOrNull(futures),
    pulse: latest
      ? {
          title: latest.title,
          source: latest.source,
          link: latest.link,
          publishedAt: latest.publishedAt,
          sentiment: latest.sentiment,
        }
      : null,
  };
}

// ======================= Agente Analista (regras sobre dados reais) =======================

export interface AgentReply {
  answer: string;
  suggestions: string[];
  generatedAt: string;
}

const DISCLAIMER = '_Conteúdo educativo com dados ao vivo. Não é recomendação de compra ou venda._';

const SUGGESTIONS = [
  'As altcoins estão superando o BTC?',
  'Quais moedas têm maior risco agora?',
  'Como está o sentimento do mercado?',
  'Quem domina os futuros: comprados ou vendidos?',
  'Alguma moeda em sobrevenda?',
  'Quais são as notícias mais importantes?',
];

const usd = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs >= 1e12) return `US$ ${(v / 1e12).toFixed(2).replace('.', ',')} tri`;
  if (abs >= 1e9) return `US$ ${(v / 1e9).toFixed(2).replace('.', ',')} bi`;
  if (abs >= 1e6) return `US$ ${(v / 1e6).toFixed(2).replace('.', ',')} mi`;
  const d = abs >= 1 ? 2 : abs >= 0.01 ? 4 : 8;
  return `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
};

const pct = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(2).replace('.', ',')}%`;

const num = (v: number | null | undefined, d = 2) => (v == null ? '—' : v.toFixed(d).replace('.', ','));

const sentimentPt: Record<CoinSentiment, string> = { otimista: 'Otimista', neutro: 'Neutro', cuidado: 'Cuidado' };

async function safe<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch {
    return null;
  }
}

function findCoin(q: string): CoinDef | undefined {
  const t = ` ${q.replace(/[^a-z0-9 ]+/g, ' ')} `;
  // Evita confundir palavras comuns ("link", "near", "dot", "uni", "sol") quando não parecem ticker
  const ambiguous = new Set(['link', 'near', 'dot', 'uni', 'sol', 'ether']);
  return COINS.find((c) =>
    c.aliases.some((a) => t.includes(` ${a} `) && (!ambiguous.has(a) || /(moeda|cripto|token|preco|\$)/.test(q) || q.trim() === a)),
  );
}

async function marketReport(): Promise<string> {
  const o = await getOverview();
  const lines = ['**Termômetro do mercado agora**'];
  if (o.fearGreed) lines.push(`• Medo & Ganância: **${o.fearGreed.value}/100 (${o.fearGreed.label})**`);
  if (o.global) {
    lines.push(`• Market cap global: **${usd(o.global.marketCapUsd)}** (${pct(o.global.marketCapChange24h)} em 24h)`);
    lines.push(`• Dominância do BTC: **${o.global.btcDominance.toString().replace('.', ',')}%**`);
  }
  if (o.futures) {
    const lead = o.futures.longPct >= o.futures.shortPct ? 'comprados (long)' : 'vendidos (short)';
    lines.push(`• Futuros BTC: **${o.futures.longPct}% long × ${o.futures.shortPct}% short** — maioria ${lead}`);
  }
  if (o.altSeason) lines.push(`• Altcoins × BTC (7d): ${o.altSeason.outperformers} de ${o.altSeason.total} renderam mais que o BTC`);
  if (o.fearGreed) {
    const v = o.fearGreed.value;
    lines.push('');
    lines.push(
      v < 25
        ? 'Leitura: o mercado está com **muito medo**. Historicamente são momentos de preços pressionados e muita volatilidade.'
        : v > 75
          ? 'Leitura: **euforia**. Quando todo mundo está otimista, quedas bruscas ficam mais prováveis.'
          : 'Leitura: humor intermediário, sem extremos.',
    );
  }
  return lines.join('\n');
}

async function altReport(): Promise<string> {
  const byId = await loadCgMarkets();
  const btc = byId.get('bitcoin');
  if (!btc?.price_change_percentage_7d_in_currency) return 'Não consegui os dados de 7 dias agora. Tente de novo em instantes.';
  const btc7 = btc.price_change_percentage_7d_in_currency;
  const btc24 = btc.price_change_percentage_24h_in_currency ?? 0;
  const rows = COINS.filter((c) => c.symbol !== 'BTCUSDT')
    .map((c) => ({ c, m: byId.get(c.coingeckoId) }))
    .filter((x) => x.m?.price_change_percentage_7d_in_currency != null)
    .map((x) => ({ base: x.c.base, d7: x.m!.price_change_percentage_7d_in_currency!, d24: x.m!.price_change_percentage_24h_in_currency ?? 0 }));
  const better7 = rows.filter((r) => r.d7 > btc7).sort((a, b) => b.d7 - a.d7);
  const better24 = rows.filter((r) => r.d24 > btc24);
  const lines = [
    `**Altcoins × Bitcoin**`,
    `• BTC: ${pct(btc24)} em 24h, ${pct(btc7)} em 7 dias`,
    `• Em 7 dias, **${better7.length} de ${rows.length}** altcoins do painel renderam mais que o BTC`,
    `• Em 24h, **${better24.length} de ${rows.length}** estão na frente do BTC`,
  ];
  if (better7.length) lines.push(`• Destaques (7d): ${better7.slice(0, 4).map((r) => `${r.base} ${pct(r.d7)}`).join(', ')}`);
  lines.push('');
  lines.push(
    better7.length / rows.length >= 0.75
      ? 'Resposta curta: **sim**, a maioria das altcoins está superando o BTC.'
      : better7.length / rows.length <= 0.25
        ? 'Resposta curta: **não**, o BTC está segurando melhor que a maioria das altcoins.'
        : 'Resposta curta: **dividido** — algumas altcoins superam o BTC, outras não.',
  );
  return lines.join('\n');
}

async function riskReport(): Promise<string> {
  const s = await getSignals();
  const ranked = [...s.signals].sort((a, b) => (b.volatility24h ?? 0) - (a.volatility24h ?? 0));
  const caution = s.signals.filter((x) => x.sentiment === 'cuidado');
  const lines = ['**Onde está o maior risco agora**', '', 'Mais voláteis (oscilação típica por dia):'];
  for (const x of ranked.slice(0, 5)) {
    const base = COINS.find((c) => c.symbol === x.symbol)?.base ?? x.symbol;
    lines.push(`• **${base}** — ${num(x.volatility24h)}% ao dia · ${x.label}`);
  }
  if (caution.length) {
    lines.push('');
    lines.push('Marcadas como **Cuidado** pelo painel:');
    for (const x of caution.slice(0, 5)) {
      const base = COINS.find((c) => c.symbol === x.symbol)?.base ?? x.symbol;
      lines.push(`• **${base}**: ${x.reasons.join('; ')}`);
    }
  }
  lines.push('');
  lines.push('Volatilidade alta significa que o preço pode subir ou cair muito em pouco tempo.');
  return lines.join('\n');
}

async function rsiReport(): Promise<string> {
  const s = await getSignals();
  const oversold = s.signals.filter((x) => x.rsi != null && x.rsi <= 35).sort((a, b) => a.rsi! - b.rsi!);
  const overbought = s.signals.filter((x) => x.rsi != null && x.rsi >= 65).sort((a, b) => b.rsi! - a.rsi!);
  const name = (sym: string) => COINS.find((c) => c.symbol === sym)?.base ?? sym;
  const lines = ['**RSI (força relativa, gráfico de 1h)**'];
  lines.push(
    oversold.length
      ? `• Perto de sobrevenda (RSI ≤ 35): ${oversold.map((x) => `**${name(x.symbol)}** ${x.rsi}`).join(', ')}`
      : '• Nenhuma moeda do painel está perto de sobrevenda agora.',
  );
  lines.push(
    overbought.length
      ? `• Perto de sobrecompra (RSI ≥ 65): ${overbought.map((x) => `**${name(x.symbol)}** ${x.rsi}`).join(', ')}`
      : '• Nenhuma moeda do painel está perto de sobrecompra agora.',
  );
  lines.push('');
  lines.push('RSI abaixo de 30 indica que caiu rápido; acima de 70, que subiu rápido. Não garante reversão — em tendências fortes o RSI pode ficar no extremo por bastante tempo.');
  return lines.join('\n');
}

async function futuresReport(): Promise<string> {
  const f = await safe(getFutures('BTCUSDT'));
  if (!f) return 'Os dados da Binance Futures não responderam agora. Tente de novo em instantes.';
  const first = f.history[0];
  const trend = first ? f.longPct - first.longPct : 0;
  return [
    '**Futuros de BTC (Binance)**',
    `• Contas compradas (long): **${f.longPct}%** · vendidas (short): **${f.shortPct}%** (razão ${f.longShortRatio.toString().replace('.', ',')})`,
    `• Nas últimas 2 horas, a fatia long ${trend > 0.5 ? 'aumentou' : trend < -0.5 ? 'diminuiu' : 'ficou estável'} (${trend > 0 ? '+' : ''}${trend.toFixed(1).replace('.', ',')} p.p.)`,
    `• Open interest: **${f.openInterest.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} BTC** (${usd(f.openInterestUsd)})`,
    `• Volume 24h dos futuros: **${usd(f.volume24hUsd)}**`,
    '',
    f.longPct >= 60
      ? 'Leitura: muita gente comprada. Se o preço cair, liquidações de long podem acelerar a queda.'
      : f.shortPct >= 55
        ? 'Leitura: muitos vendidos. Uma alta pode forçar recompras (short squeeze).'
        : 'Leitura: posicionamento relativamente equilibrado.',
  ].join('\n');
}

async function newsReport(): Promise<string> {
  const items = (await newsOrEmpty()).slice(0, 6);
  if (!items.length) return 'Os feeds de notícias não responderam agora.';
  const icon: Record<NewsSentiment, string> = { positivo: '🟢', neutro: '⚪', alerta: '🔴' };
  return ['**Manchetes mais recentes**', ...items.map((n) => `• ${icon[n.sentiment]} ${n.title} — _${n.source}_`)].join('\n');
}

async function coinReport(coin: CoinDef): Promise<string> {
  const [signals, markets, news] = await Promise.all([safe(getSignals()), loadCgMarkets(), newsOrEmpty()]);
  const s = signals?.signals.find((x) => x.symbol === coin.symbol);
  const m = markets.get(coin.coingeckoId);
  const lines = [`**${coin.name} (${coin.base})**`];
  if (s) lines.push(`• Último preço (1h): **${usd(s.lastClose)}**`);
  if (m) lines.push(`• Variação: 1h ${pct(m.price_change_percentage_1h_in_currency)} · 24h ${pct(m.price_change_percentage_24h_in_currency)} · 7d ${pct(m.price_change_percentage_7d_in_currency)}`);
  if (s) {
    lines.push(`• Sinal técnico: **${s.label}** (EMA20 ${usd(s.ema20)} · EMA50 ${usd(s.ema50)})`);
    lines.push(`• Volatilidade: ${num(s.volatility24h)}% ao dia · Volume vs. média: ${s.volumeRatio != null ? `${num(s.volumeRatio)}×` : '—'}`);
    lines.push(`• Sentimento do painel: **${sentimentPt[s.sentiment]}** — ${s.reasons.join('; ')}`);
  }
  const related = news.filter((n) => n.coins.includes(coin.symbol)).slice(0, 3);
  if (related.length) {
    lines.push('');
    lines.push('Notícias relacionadas:');
    for (const n of related) lines.push(`• ${n.title} — _${n.source}_`);
  }
  if (!s && !m) lines.push('Não consegui dados dessa moeda agora. Tente de novo em instantes.');
  return lines.join('\n');
}

// ======================= Modo Leitura de Notícias =======================

const ALLOWED_NEWS_DOMAINS = [
  'coindesk.com',
  'cointelegraph.com',
  'cointelegraph.com.br',
  'decrypt.co',
  'livecoins.com.br',
  'portaldobitcoin.uol.com.br',
  'uol.com.br',
];

function isAllowedNewsUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.port !== '') return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host === 'localhost') return null;
    const ok = ALLOWED_NEWS_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
    return ok ? u : null;
  } catch {
    return null;
  }
}

function sourceFromHost(host: string): string {
  const h = host.toLowerCase().replace(/^www\./, '');
  if (h.includes('coindesk')) return 'CoinDesk';
  if (h.includes('cointelegraph')) return 'Cointelegraph';
  if (h.includes('decrypt')) return 'Decrypt';
  if (h.includes('livecoins')) return 'Livecoins';
  if (h.includes('portaldobitcoin')) return 'Portal do Bitcoin';
  return h;
}

function extractMeta(html: string, key: string): string | null {
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, 'i');
  const m = html.match(re1) ?? html.match(re2);
  return m ? decode(m[1]).trim() : null;
}

const BOILERPLATE_RE =
  /^(leia mais|read more|continue reading|continue lendo|assine|inscreva-se|cadastre-se|sigam?-nos|publicidade|advertisement|cookie|aceitar|compartilhe|share this|related|veja também|magazine\s*:)/i;

export interface NewsArticleResult {
  title: string;
  source: string;
  publishedAt: string | null;
  imageUrl: string | null;
  contentParagraphs: string[];
  excerpt: string;
  originalUrl: string;
  readModeAvailable: boolean;
}

export async function getNewsArticle(rawUrl: string): Promise<NewsArticleResult> {
  const parsed = isAllowedNewsUrl(rawUrl);
  if (!parsed) {
    throw new Error('URL de notícia não permitida.');
  }
  const cleanUrl = parsed.toString();
  const fallbackSource = sourceFromHost(parsed.hostname);

  return cached(`article:${cleanUrl}`, 20 * 60_000, async () => {
    try {
      const res = await fetch(cleanUrl, {
        signal: AbortSignal.timeout(7000),
        headers: {
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8',
        },
      });
      if (!res.ok || !isAllowedNewsUrl(res.url || cleanUrl)) {
        return {
          title: '',
          source: fallbackSource,
          publishedAt: null,
          imageUrl: null,
          contentParagraphs: [],
          excerpt: '',
          originalUrl: cleanUrl,
          readModeAvailable: false,
        };
      }
      const html = await res.text();
      const title =
        extractMeta(html, 'og:title') ??
        extractMeta(html, 'twitter:title') ??
        decode((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '').replace(/<[^>]+>/g, '')).trim();
      const imageUrl = extractMeta(html, 'og:image') ?? extractMeta(html, 'twitter:image');
      const publishedAt =
        extractMeta(html, 'article:published_time') ??
        (html.match(/<time[^>]+datetime=["']([^"']+)["']/i)?.[1] ?? null);
      const excerpt = cleanSummary(extractMeta(html, 'og:description') ?? extractMeta(html, 'description') ?? '');

      // 1) Tenta extrair via JSON-LD (articleBody) — comum em CoinDesk/Cointelegraph/Decrypt
      const jsonLdParagraphs: string[] = [];
      for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
        try {
          const parsedJson = JSON.parse(m[1].trim());
          const nodes = Array.isArray(parsedJson) ? parsedJson : [parsedJson, ...(parsedJson['@graph'] ?? [])];
          for (const node of nodes) {
            if (node && typeof node.articleBody === 'string' && node.articleBody.trim().length > 120) {
              const parts = decode(node.articleBody)
                .split(/\r?\n+/)
                .map((p) => p.replace(/\s+/g, ' ').trim())
                .filter((p) => p.length >= 30 && !BOILERPLATE_RE.test(p));
              if (parts.length > jsonLdParagraphs.length) {
                jsonLdParagraphs.splice(0, jsonLdParagraphs.length, ...parts.slice(0, 28));
              }
            }
          }
        } catch {
          // ignora JSON-LD malformado
        }
      }

      // 2) Isola <article> ou <main> quando existir para evitar menus/rodapés
      const extractFrom = (fragment: string) => {
        const cleaned = fragment.replace(/<(script|style|noscript|nav|header|footer|aside|form|svg)\b[\s\S]*?<\/\1>/gi, ' ');
        return [...cleaned.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
          .map((m) =>
            decode(m[1].replace(/<[^>]+>/g, ' '))
              .replace(/\s+/g, ' ')
              .replace(/\s+([.,;:!?])/g, '$1')
              .replace(/\(\s+/g, '(')
              .replace(/\s+\)/g, ')')
              .trim(),
          )
          .filter((p) => p.length >= 30 && !BOILERPLATE_RE.test(p))
          .slice(0, 28);
      };

      const primaryContainer =
        html.match(/<article\b[\s\S]*?<\/article>/i)?.[0] ??
        html.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ??
        html;

      let contentParagraphs = extractFrom(primaryContainer);
      if (contentParagraphs.length < 2 && primaryContainer !== html) {
        contentParagraphs = extractFrom(html);
      }
      if (jsonLdParagraphs.length > contentParagraphs.length) {
        contentParagraphs = jsonLdParagraphs;
      }

      return {
        title,
        source: fallbackSource,
        publishedAt,
        imageUrl,
        contentParagraphs,
        excerpt,
        originalUrl: cleanUrl,
        readModeAvailable: contentParagraphs.length >= 2,
      };
    } catch {
      return {
        title: '',
        source: fallbackSource,
        publishedAt: null,
        imageUrl: null,
        contentParagraphs: [],
        excerpt: '',
        originalUrl: cleanUrl,
        readModeAvailable: false,
      };
    }
  });
}

// ======================= Agente com IA + Termômetro de Aporte =======================

export interface AgentContextPayload {
  currency?: 'BRL' | 'USD';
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

function fmtMoney(v: number | null | undefined, cur: 'BRL' | 'USD'): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const dec = v >= 1000 ? 0 : v >= 1 ? 2 : v >= 0.01 ? 4 : 8;
  const prefix = cur === 'BRL' ? 'R$ ' : 'US$ ';
  return prefix + v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

async function buildThermometerFallback(ctx: AgentContextPayload): Promise<string> {
  const c = ctx.coin;
  if (!c) return marketReport();

  const cur = ctx.currency ?? 'BRL';
  const fx = ctx.usdBrl ?? null;
  const priceDisplay = cur === 'BRL' ? c.priceBrl ?? (c.priceUsd && fx ? c.priceUsd * fx : null) : c.priceUsd;

  const ema20Display = c.ema20 != null ? (cur === 'BRL' && fx ? c.ema20 * fx : c.ema20) : null;
  const ema50Display = c.ema50 != null ? (cur === 'BRL' && fx ? c.ema50 * fx : c.ema50) : null;
  const low7dDisplay = c.low7d != null ? (cur === 'BRL' && fx ? c.low7d * fx : c.low7d) : null;
  const high7dDisplay = c.high7d != null ? (cur === 'BRL' && fx ? c.high7d * fx : c.high7d) : null;

  let score = 0;
  const reasons: string[] = [];

  // Pilar 1: Régua 7d + EMAs
  if (c.range7dPct != null) {
    if (c.range7dPct <= 35) {
      score += 1;
      reasons.push(`preço na parte baixa dos últimos 7 dias (${Math.round(c.range7dPct)}% da faixa)`);
    } else if (c.range7dPct >= 75) {
      score -= 1;
      reasons.push(`preço perto do teto dos últimos 7 dias (${Math.round(c.range7dPct)}% da faixa)`);
    } else {
      reasons.push(`preço no meio da faixa dos últimos 7 dias (${Math.round(c.range7dPct)}%)`);
    }
  }
  if (c.priceUsd != null && c.ema50 != null) {
    if (c.priceUsd < c.ema50) {
      score += 1;
      reasons.push('abaixo da EMA50 (desconto de curto prazo)');
    } else if (c.priceUsd > c.ema50 * 1.03) {
      score -= 1;
      reasons.push('bem acima da EMA50 (movimento mais esticado)');
    }
  }

  // Pilar 2: RSI
  if (c.rsi != null) {
    if (c.rsi < 38) {
      score += 1;
      reasons.push(`RSI em ${Math.round(c.rsi)} (pressionado/descontado)`);
    } else if (c.rsi > 68) {
      score -= 2;
      reasons.push(`RSI em ${Math.round(c.rsi)} (esticado/sobrecomprado)`);
    } else {
      reasons.push(`RSI em ${Math.round(c.rsi)} (neutro)`);
    }
  }

  // Pilar 3: Fear & Greed
  const fg = ctx.macro?.fearGreedValue ?? null;
  if (fg != null) {
    if (fg <= 24) {
      score += 1;
      reasons.push(`Medo & Ganância em ${fg}/100 (Medo Extremo, historicamente favorável para DCA)`);
    } else if (fg >= 61) {
      score -= 1;
      reasons.push(`Medo & Ganância em ${fg}/100 (Ganância, exige cautela)`);
    }
  }

  // Pilar 4: Notícias graves
  const newsList = ctx.news ?? [];
  const severeNews = newsList.find((n) =>
    /\b(hack|exploit|ataque|golpe|fraude|falha|colapso|bloqueio)\b/i.test(`${n.title} ${n.summary}`),
  );

  let zone = '🟡 **Zona Neutra (Aporte Parcial / Aguardar Confirmação)**';
  if (severeNews) {
    zone = '🔴 **Zona Esticada / Cautela (Alerta em Notícia)**';
  } else if (score >= 2) {
    zone = '🟢 **Zona Favorável para Aporte Gradual**';
  } else if (score <= -1) {
    zone = '🔴 **Zona Esticada / Cautela**';
  }

  const lines: string[] = [`**Análise de Aporte — ${c.name} (${c.base})**`, ''];
  lines.push('**1) Leitura do gráfico agora**');
  lines.push(`• Preço atual: **${fmtMoney(priceDisplay, cur)}** (24h: ${pct(c.change24h)} · 7d: ${pct(c.change7d)})`);
  if (low7dDisplay != null && high7dDisplay != null) {
    lines.push(`• Régua dos últimos 7 dias: mínima ${fmtMoney(low7dDisplay, cur)} — máxima ${fmtMoney(high7dDisplay, cur)}`);
  }
  lines.push(`• Indicadores: RSI ${c.rsi != null ? Math.round(c.rsi) : '—'} · EMA20 ${fmtMoney(ema20Display, cur)} · EMA50 ${fmtMoney(ema50Display, cur)}`);
  if (c.userLastBuyPrice != null && c.userLastBuyPrice > 0 && priceDisplay != null) {
    const diff = ((priceDisplay - c.userLastBuyPrice) / c.userLastBuyPrice) * 100;
    const status = diff <= -1 ? 'abaixo' : diff >= 1 ? 'acima' : 'próximo';
    lines.push(`• Sua última compra (${fmtMoney(c.userLastBuyPrice, cur)}): preço atual está **${status}** (${pct(diff)}).`);
  }

  lines.push('');
  lines.push('**2) O que as notícias explicam**');
  if (newsList.length > 0) {
    for (const n of newsList.slice(0, 3)) {
      lines.push(`• ${n.title} — _${n.source}_`);
    }
    if (severeNews) {
      lines.push(`• ⚠️ Atenção: notícia com termo de risco ("${severeNews.title}"). Vale aguardar antes de aportar.`);
    }
  } else {
    lines.push('• Sem manchetes específicas recentes para esta moeda; o movimento acompanha o humor geral do mercado.');
  }

  lines.push('');
  lines.push('**3) Termômetro de aporte**');
  lines.push(`• ${zone}`);
  if (reasons.length) lines.push(`• Motivos: ${reasons.join('; ')}.`);

  if (!zone.startsWith('🟢') && priceDisplay != null) {
    const limitLow = low7dDisplay != null ? Math.max(low7dDisplay, priceDisplay * 0.95) : priceDisplay * 0.96;
    const limitHigh = ema50Display != null && ema50Display < priceDisplay ? ema50Display : priceDisplay * 0.975;
    const minL = Math.min(limitLow, limitHigh);
    const maxL = Math.max(limitLow, limitHigh);
    lines.push(`• **Faixa educativa de Ordem Limite:** entre **${fmtMoney(minL, cur)}** e **${fmtMoney(maxL, cur)}** (para tentar pegar um recuo sem comprar no topo).`);
  }

  return lines.join('\n');
}

async function callGeminiAgent(question: string, ctx?: AgentContextPayload): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const systemPrompt = [
    'Você é o Agente Analista do CriptoRadar, um tutor de criptomoedas em português do Brasil para iniciantes.',
    'Use EXCLUSIVAMENTE os números e notícias reais fornecidos no contexto JSON. Nunca invente preços, porcentagens ou manchetes.',
    'Explique de forma clara, didática e objetiva, usando **negrito** e bullets "• ".',
    'Quando o usuário pedir análise de momento de aporte ou análise de uma moeda com dados de gráfico, siga os 4 pilares:',
    '1) Posição no gráfico (régua dos últimos 7 dias: mínima/máxima + distância para EMA20 e EMA50).',
    '2) Força do movimento (RSI: <38 descontado, 38-62 neutro, >68 esticado).',
    '3) Humor do mercado (Fear & Greed: 0-24 Medo Extremo favorece DCA, 25-60 neutro, 61-100 Ganância exige cautela).',
    '4) Filtro de notícias + referência de preço do usuário (diferenciar volatilidade normal de problema grave específico como hack/falha/bloqueio; comparar com userLastBuyPrice se informado).',
    'Estruture análises de aporte exatamente em:',
    '1) **Leitura do gráfico agora**',
    '2) **O que as notícias explicam**',
    '3) **Termômetro de aporte** — classificando como 🟢 **Zona Favorável para Aporte Gradual**, 🟡 **Zona Neutra (Aporte Parcial / Aguardar Confirmação)** ou 🔴 **Zona Esticada / Cautela**.',
    'Se estiver 🟡 Neutro ou 🔴 Esticado, sugira uma faixa educativa de Ordem Limite baseada na mínima recente, EMAs ou preço de referência do usuário.',
    'Se o contexto trouxer um artigo específico (article), resuma em 3 bullets curtos como aquela notícia pode impactar o mercado.',
    'Lembre sempre de forma breve que é análise educativa e não recomendação financeira.',
  ].join('\n');

  const userPayload = JSON.stringify({ question, context: ctx ?? {} });

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      signal: AbortSignal.timeout(12_000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPayload }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 700 },
      }),
    },
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
  return text || null;
}

export async function answerAgent(question: string, context?: AgentContextPayload): Promise<AgentReply> {
  const trimmedQ = question.slice(0, 500);
  const q = normalize(trimmedQ);
  const cacheKey = `agent:${q}:${context?.coin?.symbol ?? ''}:${context?.currency ?? ''}:${context?.coin?.userLastBuyPrice ?? ''}:${context?.article?.title ?? ''}`;

  const body = await cached(cacheKey, 60_000, async () => {
    try {
      const aiText = await callGeminiAgent(trimmedQ, context);
      if (aiText) return aiText;
    } catch {
      // Fallback automático para o motor local
    }

    try {
      if (context?.article) {
        const fullText = `${context.article.title} ${context.article.summary ?? ''}`;
        const coinsFound = mentionedCoins(fullText).map((s) => s.replace('USDT', ''));
        const score = scoreText(fullText);
        const sent = toSentiment(score);
        const sentLabel =
          sent === 'positivo' ? '🟢 Positivo' : sent === 'alerta' ? '🔴 Alerta / Pressão' : '⚪ Neutro';
        const normFull = normalize(fullText);
        const drivers: string[] = [];
        if (/\b(fed|juros|rates?|inflac|cpi|pce|dolar|dollar|treasury|macro|ecb)\b/i.test(normFull)) {
          drivers.push('cenário macroeconômico e juros (afeta o apetite por risco no mercado inteiro)');
        }
        if (/\b(treasury|tesouraria|supply|oferta|acumul|holds?|reserves?|reserva|paper loss)\b/i.test(normFull)) {
          drivers.push('acúmulo institucional / movimentação de oferta no mercado');
        }
        if (/\b(etf|etfs|institucional|blackrock|inflow|outflow)\b/i.test(normFull)) {
          drivers.push('fluxo de capital institucional / ETFs');
        }
        if (/\b(hack|ataque|attack|exploit|cyber|roubo|fraude|scam|breach)\b/i.test(normFull)) {
          drivers.push('segurança / risco cibernético (vale redobrar atenção se envolver um protocolo específico)');
        }
        if (/\b(sec|regula|regulacao|lei|ban|proib|processo|lawsuit|prisao|arrest)\b/i.test(normFull)) {
          drivers.push('regulação ou questão jurídica');
        }
        if (/\b(opcoes|options|futuros|futures|liquidac|leverage|alavanc)\b/i.test(normFull)) {
          drivers.push('derivativos e alavancagem (costuma gerar volatilidade de curto prazo)');
        }
        const driverText =
          drivers.length > 0 ? drivers.join('; ') : 'movimentação pontual do noticiário cripto';
        const assetsText =
          coinsFound.length > 0 ? coinsFound.join(', ') : 'Mercado geral (BTC como termômetro)';
        const advice =
          sent === 'alerta'
            ? 'Em notícias de pressão ou risco, evite agir no impulso: acompanhe se o movimento é só volatilidade de curto prazo ou se altera os fundamentos da moeda.'
            : sent === 'positivo'
              ? 'Notícia com tom favorável ajuda o sentimento, mas evite comprar no pico de euforia — observe sempre o RSI e a faixa de 7 dias.'
              : 'Notícia informativa sem sinal extremo; mantenha seu plano gradual de aportes sem pressa.';

        return [
          `**Impacto da notícia — ${context.article.source}**`,
          `• **Manchete:** ${context.article.title}`,
          `• **Leitura rápida:** ${sentLabel} · **Ativos citados:** ${assetsText}`,
          `• **Tema principal:** ${driverText}.`,
          `• **Como ler para os aportes:** ${advice}`,
        ].join('\n');
      }
      if (context?.coin && /aporte|momento|comprar|entrada|termometro|analis/.test(q)) {
        return await buildThermometerFallback(context);
      }
      const coin = findCoin(q);
      if (/altcoin|alt season|altseason|temporada|superando|alts?\b.*btc|btc.*alts?\b/.test(q)) return await altReport();
      if (coin && !/mercado|geral|todas|moedas/.test(q)) return await coinReport(coin);
      if (/risco|arrisc|perig|volat|cuidado/.test(q)) return await riskReport();
      if (/sobrevend|sobrecompr|oportunidade|barat|desconto|rsi|esticad/.test(q)) return await rsiReport();
      if (/futur|long|short|alavanc|liquida|open interest|comprados|vendidos/.test(q)) return await futuresReport();
      if (/noticia|manchete|aconteceu|news|novidade/.test(q)) return await newsReport();
      if (/medo|ganancia|sentimento|humor|mercado|geral|resumo|hoje|agora/.test(q)) return await marketReport();
      if (context?.coin) return await buildThermometerFallback(context);
      return `Ainda não sei responder exatamente isso, mas aqui vai o panorama atual:\n\n${await marketReport()}`;
    } catch {
      return 'Não consegui consultar os dados agora. Tente de novo em alguns segundos.';
    }
  });

  return {
    answer: body.includes('não é recomendação financeira') ? body : `${body}\n\n${DISCLAIMER}`,
    suggestions: SUGGESTIONS,
    generatedAt: new Date().toISOString(),
  };
}

export const AGENT_SUGGESTIONS = SUGGESTIONS;
