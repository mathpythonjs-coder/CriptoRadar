import { GraduationCap, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { ActionBar } from './components/ActionBar';
import { AgentModal, type AgentTab } from './components/AgentModal';
import { AlertToasts } from './components/AlertToasts';
import { CategoryBar } from './components/CategoryBar';
import { ChartModal } from './components/ChartModal';
import { CryptoTable } from './components/CryptoTable';
import { FooterTicker } from './components/FooterTicker';
import { Header } from './components/Header';
import { MarketStatusCards } from './components/MarketStatusCards';
import { NewsModal } from './components/NewsModal';
import { NewsPanel } from './components/NewsPanel';
import { PortfolioModal } from './components/PortfolioModal';
import { useAlerts } from './hooks/useAlerts';
import { useFavorites } from './hooks/useFavorites';
import { useLiveTickers } from './hooks/useLiveTickers';
import { useMarkets } from './hooks/useMarkets';
import { useNews } from './hooks/useNews';
import { usePolling } from './hooks/usePolling';
import { usePortfolio } from './hooks/usePortfolio';
import { buildAgentContext } from './lib/agentContext';
import { api } from './lib/api';
import { LearnProvider } from './lib/learn';
import { convert, effectiveCurrency, formatPrice } from './lib/format';
import type { AgentContextPayload, Category, CoinSignal, CoinView, Currency, NewsItem, QuickFilter, SortKey, SortState, TimeWindow } from './types';

const OVERVIEW_EVERY_MS = 30_000;
const SIGNALS_EVERY_MS = 60_000;

const EMPTY_MESSAGES: Record<Category, string> = {
  top: 'Nenhuma moeda encontrada.',
  trending: 'Nenhuma moeda com momento positivo agora.',
  watchlist: 'Você ainda não tem favoritas. Clique na ☆ de uma moeda para adicionar.',
  gainers: 'Nenhuma moeda subindo nesta janela de tempo.',
  losers: 'Nenhuma moeda caindo nesta janela de tempo.',
  volatile: 'Aguardando dados de máxima e mínima.',
};

type Metric = '1h' | '4h' | '24h';

function metricValue(c: CoinView, m: Metric): number | null {
  if (m === '1h') return c.change1h;
  if (m === '4h') return c.change4h;
  return c.ticker?.changePercent ?? null;
}

const desc = (a: number | null, b: number | null) => (b ?? -Infinity) - (a ?? -Infinity);

function sortValue(c: CoinView, key: SortKey): number | null {
  switch (key) {
    case 'price':
      return c.ticker?.price ?? null;
    case '1h':
    case '4h':
    case '24h':
      return metricValue(c, key);
    case '7d':
      return c.change7d;
    case 'volume':
      return c.ticker?.quoteVolume ?? null;
    case 'mcap':
      return c.liveMarketCap;
  }
}

/** Mesmo critério para a aba "Maiores Altas/Quedas" e para o filtro rápido "Em Alta/Em Queda" */
const isUp = (c: CoinView, m: Metric) => (metricValue(c, m) ?? 0) > 0;
const isDown = (c: CoinView, m: Metric) => (metricValue(c, m) ?? 0) < 0;
const byRank = (a: CoinView, b: CoinView) => (a.rank ?? 9999) - (b.rank ?? 9999) || a.order - b.order;

export default function App() {
  const { tickers, usdBrl, latencyMs, lastUpdate, binanceStatus, socketStatus } = useLiveTickers();
  const { markets, loading, error } = useMarkets();
  const { favorites, toggleFavorite } = useFavorites();
  const overview = usePolling(api.overview, OVERVIEW_EVERY_MS);
  const signals = usePolling(api.signals, SIGNALS_EVERY_MS);
  const news = useNews();
  const { alerts, fired, addAlert, removeAlert, dismissFired } = useAlerts(tickers);
  const { portfolio, setInvestedBrl, upsertHolding, removeHolding } = usePortfolio();

  const [currency, setCurrencyState] = useState<Currency>(() => {
    try {
      const saved = localStorage.getItem('criptoradar:currency');
      return saved === 'USD' || saved === 'BRL' ? saved : 'BRL';
    } catch {
      return 'BRL';
    }
  });
  const setCurrency = useCallback((c: Currency) => {
    setCurrencyState(c);
    try {
      localStorage.setItem('criptoradar:currency', c);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [learnMode, setLearnMode] = useState(true);
  const [showLearnBanner, setShowLearnBanner] = useState(true);
  const [category, setCategory] = useState<Category>('top');
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('all');
  const [quickFilter, setQuickFilter] = useState<QuickFilter | null>(null);
  const [sort, setSort] = useState<SortState | null>(null);
  const [search, setSearch] = useState('');
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<NewsItem | null>(null);
  const [showPortfolio, setShowPortfolio] = useState(false);
  const [agent, setAgent] = useState<{ tab: AgentTab; question: string | null; context?: AgentContextPayload; key: number } | null>(null);

  const signalMap = useMemo(() => {
    const map = new Map<string, CoinSignal>();
    for (const s of signals.data?.signals ?? []) map.set(s.symbol, s);
    return map;
  }, [signals.data]);

  // CoinGecko (market cap, 7d, sparkline) + Binance ao vivo (preço, 1h real, 24h) + sinais do servidor
  const coins: CoinView[] = useMemo(() => {
    return markets
      .map((m) => {
        const ticker = tickers[m.symbol];
        const signal = signalMap.get(m.symbol);
        const price = ticker?.price;
        const liveMarketCap = m.marketCap && m.priceUsdRef && price ? (m.marketCap * price) / m.priceUsdRef : m.marketCap;
        const change1h = ticker?.change1h ?? m.change1h;
        const change4h = signal?.ref4h && price ? ((price - signal.ref4h) / signal.ref4h) * 100 : null;
        const amplitude = ticker && ticker.low > 0 ? ((ticker.high - ticker.low) / ticker.low) * 100 : null;
        const volumeBoost = Math.min(3, Math.max(0.5, signal?.volumeRatio ?? 1));
        const momentum = ticker ? (ticker.changePercent + 2 * (change1h ?? 0)) * volumeBoost : null;
        return { ...m, ticker, signal, liveMarketCap, change1h, change4h, amplitude, momentum };
      })
      .sort(byRank);
  }, [markets, tickers, signalMap]);

  const metric: Metric = timeWindow === 'all' ? '24h' : timeWindow;

  const categoryRows = useCallback(
    (cat: Category): CoinView[] => {
      switch (cat) {
        case 'top':
          return coins;
        case 'trending':
          return coins.filter((c) => (c.momentum ?? 0) > 0).sort((a, b) => desc(a.momentum, b.momentum));
        case 'watchlist':
          return coins.filter((c) => favorites.has(c.symbol));
        case 'gainers':
          return coins.filter((c) => isUp(c, metric)).sort((a, b) => desc(metricValue(a, metric), metricValue(b, metric)));
        case 'losers':
          return coins.filter((c) => isDown(c, metric)).sort((a, b) => desc(metricValue(b, metric), metricValue(a, metric)));
        case 'volatile':
          return coins.filter((c) => c.amplitude != null).sort((a, b) => desc(a.amplitude, b.amplitude));
      }
    },
    [coins, favorites, metric],
  );

  // Cabeçalho clicado: 1º clique = maior→menor, 2º = menor→maior. Colunas 1h/4h/24h sincronizam com os botões de tempo.
  const handleSort = useCallback((key: SortKey) => {
    setSort((prev) => (prev?.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }));
    setTimeWindow(key === '1h' || key === '4h' || key === '24h' ? key : 'all');
  }, []);

  const handleTimeWindow = useCallback((w: TimeWindow) => {
    setTimeWindow(w);
    setSort(w === 'all' ? null : { key: w, dir: 'desc' });
  }, []);

  const counts = useMemo(
    () =>
      Object.fromEntries((['top', 'trending', 'watchlist', 'gainers', 'losers', 'volatile'] as Category[]).map((c) => [c, categoryRows(c).length])) as Record<
        Category,
        number
      >,
    [categoryRows],
  );

  const visibleRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = categoryRows(category).filter((c) => {
      if (term && !c.name.toLowerCase().includes(term) && !c.base.toLowerCase().includes(term)) return false;
      if (quickFilter === 'top10') return (c.rank ?? 999) <= 10 || coins.indexOf(c) < 10;
      if (quickFilter === 'abnormal') return (c.signal?.volumeRatio ?? 0) >= 1.5;
      if (quickFilter === 'up') return isUp(c, metric);
      if (quickFilter === 'down') return isDown(c, metric);
      return true;
    });
    if (!sort) return filtered;
    const dir = sort.dir === 'desc' ? 1 : -1;
    return [...filtered].sort((a, b) => dir * desc(sortValue(a, sort.key), sortValue(b, sort.key)));
  }, [categoryRows, category, search, quickFilter, metric, coins, sort]);

  // Card "Em Destaque": sempre as 5 de maior momento, mesmo em dia de queda (o selo mostra a força)
  const trending = useMemo(() => coins.filter((c) => c.momentum != null).sort((a, b) => desc(a.momentum, b.momentum)), [coins]);

  const selectedCoin = selectedSymbol ? coins.find((c) => c.symbol === selectedSymbol) : undefined;
  const closeModal = useCallback(() => setSelectedSymbol(null), []);
  const openAgent = useCallback(
    (question: string | null, tab: AgentTab = 'chat', context?: AgentContextPayload) =>
      setAgent({ tab, question, context, key: Date.now() }),
    [],
  );
  const closeAgent = useCallback(() => setAgent(null), []);
  const activeAlerts = alerts.filter((a) => a.triggeredAt == null).length;
  // Enquanto a cotação USD/BRL não chega, mostra em US$ (já disponível) em vez de "—"
  const displayCurrency = effectiveCurrency(currency, usdBrl);
  const portfolioLabel = useMemo(() => {
    if (portfolio.holdings.length === 0) return null;
    if (currency === 'BRL' && usdBrl == null) return null;
    const bySym = new Map(coins.map((c) => [c.symbol, c]));
    const totalUsd = portfolio.holdings.reduce((s, h) => {
      const c = bySym.get(h.symbol);
      const p = c?.ticker?.price ?? c?.priceUsdRef ?? 0;
      return s + h.amount * p;
    }, 0);
    const val = convert(totalUsd, displayCurrency, usdBrl);
    return val != null && val > 0 ? formatPrice(val, displayCurrency) : null;
  }, [portfolio.holdings, coins, currency, displayCurrency, usdBrl]);

  return (
    <LearnProvider enabled={learnMode}>
      <div className="min-h-screen bg-bg pb-10 text-text">
        <Header
          currency={currency}
          onCurrencyChange={setCurrency}
          learnMode={learnMode}
          onLearnModeChange={setLearnMode}
          usdBrl={usdBrl}
          socketStatus={socketStatus}
          binanceStatus={binanceStatus}
          latencyMs={latencyMs}
          lastUpdate={lastUpdate}
        />

        <CategoryBar
          category={category}
          onCategoryChange={setCategory}
          search={search}
          onSearchChange={setSearch}
          counts={counts}
          onQuickAlert={() => openAgent(null, 'alerts')}
          activeAlerts={activeAlerts}
          onOpenPortfolio={() => setShowPortfolio(true)}
          portfolioLabel={portfolioLabel}
        />

        <main className="mx-auto grid max-w-[1920px] grid-cols-1 gap-5 px-3 py-4 sm:px-4 min-[1400px]:grid-cols-[minmax(0,1fr)_340px]">
          <section className="min-w-0 space-y-4">
            {learnMode && showLearnBanner && (
              <div className="flex items-center gap-2.5 rounded-lg border border-line bg-card/70 px-3 py-2 text-xs">
                <GraduationCap size={16} className="shrink-0 text-accent" />
                <p className="flex-1 text-muted">
                  <span className="font-semibold text-text">Modo Aprenda Investindo ativo:</span> passe o mouse nos termos com{' '}
                  <span className="text-accent">ⓘ</span> ou clique em qualquer moeda para abrir o gráfico.
                </p>
                <button type="button" onClick={() => setShowLearnBanner(false)} aria-label="Fechar aviso" className="rounded p-1 text-muted hover:text-text">
                  <X size={14} />
                </button>
              </div>
            )}

            <MarketStatusCards
              overview={overview.data}
              overviewLoading={overview.loading}
              trending={trending}
              currency={displayCurrency}
              usdBrl={usdBrl}
              onSelect={setSelectedSymbol}
              onAsk={(q) => openAgent(q)}
            />

            <div className="overflow-hidden rounded-xl border border-line bg-card">
              <ActionBar
                timeWindow={timeWindow}
                onTimeWindowChange={handleTimeWindow}
                quickFilter={quickFilter}
                onQuickFilterChange={setQuickFilter}
                onAsk={(q) => openAgent(q)}
              />
              {error && coins.length === 0 && <p className="p-4 text-sm text-down">Erro ao carregar o mercado: {error}.</p>}
              <CryptoTable
                rows={visibleRows}
                currency={displayCurrency}
                usdBrl={usdBrl}
                timeWindow={timeWindow}
                sort={sort}
                onSort={handleSort}
                signalsLoading={signals.loading}
                favorites={favorites}
                onToggleFavorite={toggleFavorite}
                onSelect={setSelectedSymbol}
                loading={loading}
                emptyMessage={search || quickFilter ? 'Nenhuma moeda bate com a busca e os filtros.' : EMPTY_MESSAGES[category]}
              />
            </div>

            <p className="text-center text-xs text-muted">
              Preços ao vivo: Binance (cada negócio) · 1h %: janela móvel de 60 min · 4h %, RSI e médias: candles de 1h (atualiza a cada 5 min) · Market cap e 7d:
              CoinGecko · Medo &amp; Ganância: alternative.me · Futuros: Binance Futures. Conteúdo informativo, não é recomendação de investimento.
            </p>
          </section>

          <aside className="min-w-0 min-[1400px]:sticky min-[1400px]:top-[88px] min-[1400px]:h-[calc(100vh-130px)]">
            <NewsPanel onSelectArticle={setSelectedArticle} />
          </aside>
        </main>

        <FooterTicker
          overview={overview.data}
          currency={displayCurrency}
          usdBrl={usdBrl}
          latencyMs={latencyMs}
          socketStatus={socketStatus}
          binanceStatus={binanceStatus}
        />

        <AlertToasts fired={fired} currency={displayCurrency} usdBrl={usdBrl} onDismiss={dismissFired} />

        {selectedCoin && (
          <ChartModal
            key={selectedCoin.symbol}
            coin={selectedCoin}
            currency={displayCurrency}
            usdBrl={usdBrl}
            fearGreedValue={overview.data?.fearGreed?.value ?? null}
            onAnalyzeAporte={(c) =>
              openAgent(
                `Analise o momento de aporte para ${c.name} (${c.base})`,
                'chat',
                buildAgentContext({
                  currency: displayCurrency,
                  usdBrl,
                  coin: c,
                  overview: overview.data,
                  newsItems: news.data?.items,
                }),
              )
            }
            onClose={closeModal}
          />
        )}

        {selectedArticle && (
          <NewsModal
            item={selectedArticle}
            onExplainWithAgent={(item, richText) =>
              openAgent(
                `Explique o impacto no mercado desta notícia: ${item.title}`,
                'chat',
                buildAgentContext({
                  currency: displayCurrency,
                  usdBrl,
                  overview: overview.data,
                  newsItems: news.data?.items,
                  article: richText ? { ...item, summary: richText } : item,
                }),
              )
            }
            onClose={() => setSelectedArticle(null)}
          />
        )}

        {showPortfolio && (
          <PortfolioModal
            portfolio={portfolio}
            coins={coins}
            currency={displayCurrency}
            usdBrl={usdBrl}
            onSetInvestedBrl={setInvestedBrl}
            onUpsertHolding={upsertHolding}
            onRemoveHolding={removeHolding}
            onSelectCoin={setSelectedSymbol}
            onClose={() => setShowPortfolio(false)}
          />
        )}

        {agent && (
          <AgentModal
            key={agent.key}
            initialTab={agent.tab}
            initialQuestion={agent.question}
            initialContext={
              agent.context ??
              buildAgentContext({
                currency: displayCurrency,
                usdBrl,
                overview: overview.data,
                newsItems: news.data?.items,
              })
            }
            coins={coins}
            alerts={alerts}
            currency={displayCurrency}
            usdBrl={usdBrl}
            onAddAlert={addAlert}
            onRemoveAlert={removeAlert}
            onClose={closeAgent}
          />
        )}
      </div>
    </LearnProvider>
  );
}
