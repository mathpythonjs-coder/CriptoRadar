import type { AgentContextPayload, CoinView, Currency, NewsItem, Overview } from '../types';

export function getLastBuyPrice(symbol: string, currency: Currency): number | null {
  try {
    const raw = localStorage.getItem(`criptoradar:lastBuy:${symbol}:${currency}`);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function setLastBuyPrice(symbol: string, currency: Currency, value: number | null): void {
  try {
    const key = `criptoradar:lastBuy:${symbol}:${currency}`;
    if (value == null || !Number.isFinite(value) || value <= 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, String(value));
    }
  } catch {
    // ignore storage errors
  }
}

export function buildAgentContext(params: {
  currency: Currency;
  usdBrl: number | null;
  coin?: CoinView;
  overview?: Overview | null;
  newsItems?: NewsItem[];
  article?: NewsItem;
}): AgentContextPayload {
  const { currency, usdBrl, coin, overview, newsItems = [], article } = params;

  const macro: AgentContextPayload['macro'] = overview
    ? {
        fearGreedValue: overview.fearGreed?.value ?? null,
        fearGreedLabel: overview.fearGreed?.label ?? null,
        longPct: overview.futures?.longPct ?? null,
        shortPct: overview.futures?.shortPct ?? null,
        longShortRatio: overview.futures?.longShortRatio ?? null,
        openInterestUsd: overview.futures?.openInterestUsd ?? null,
        marketCapUsd: overview.global?.marketCapUsd ?? null,
        btcDominance: overview.global?.btcDominance ?? null,
      }
    : undefined;

  let coinCtx: AgentContextPayload['coin'];
  if (coin) {
    const priceUsd = coin.ticker?.price ?? coin.priceUsdRef ?? null;
    const priceBrl = priceUsd != null && usdBrl != null ? priceUsd * usdBrl : null;
    const points =
      coin.sparkline.length > 0 && priceUsd != null
        ? [...coin.sparkline.slice(0, -1), priceUsd]
        : coin.sparkline;
    const low7d = points.length > 0 ? Math.min(...points) : null;
    const high7d = points.length > 0 ? Math.max(...points) : null;
    const range7dPct =
      low7d != null && high7d != null && high7d > low7d && priceUsd != null
        ? Math.min(100, Math.max(0, ((priceUsd - low7d) / (high7d - low7d)) * 100))
        : null;

    coinCtx = {
      symbol: coin.symbol,
      base: coin.base,
      name: coin.name,
      priceUsd,
      priceBrl,
      change1h: coin.change1h,
      change4h: coin.change4h,
      change24h: coin.ticker?.changePercent ?? null,
      change7d: coin.change7d,
      high24h: coin.ticker?.high ?? null,
      low24h: coin.ticker?.low ?? null,
      high7d,
      low7d,
      range7dPct,
      rsi: coin.signal?.rsi ?? null,
      ema20: coin.signal?.ema20 ?? null,
      ema50: coin.signal?.ema50 ?? null,
      userLastBuyPrice: getLastBuyPrice(coin.symbol, currency),
    };
  }

  const relevantNews = (
    coin
      ? newsItems.filter((n) => n.coins?.includes(coin.symbol) || n.title.toLowerCase().includes(coin.base.toLowerCase()))
      : newsItems
  )
    .slice(0, 6)
    .map((n) => ({
      title: n.title,
      summary: n.summary,
      source: n.source,
      sentiment: n.sentiment,
    }));

  const fallbackNews =
    relevantNews.length > 0
      ? relevantNews
      : newsItems.slice(0, 5).map((n) => ({
          title: n.title,
          summary: n.summary,
          source: n.source,
          sentiment: n.sentiment,
        }));

  return {
    currency,
    usdBrl,
    coin: coinCtx,
    macro,
    news: fallbackNews,
    article: article ? { title: article.title, source: article.source, summary: article.summary } : undefined,
  };
}
