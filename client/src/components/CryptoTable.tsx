import { ArrowDown, ArrowUp, ChevronsUpDown, LineChart, Star } from 'lucide-react';
import { memo } from 'react';
import { convert, formatCompactMoney, formatPlainPrice } from '../lib/format';
import type { GlossaryKey } from '../lib/glossary';
import type { CoinSentiment, CoinSignal, CoinView, Currency, SignalTone, SortKey, SortState, TimeWindow } from '../types';
import { ChangeBadge } from './ChangeBadge';
import { CoinIcon } from './CoinIcon';
import { PriceCell } from './PriceCell';
import { Skeleton } from './Skeleton';
import { Sparkline } from './Sparkline';
import { Term } from './Term';

interface CryptoTableProps {
  rows: CoinView[];
  currency: Currency;
  usdBrl: number | null;
  timeWindow: TimeWindow;
  sort: SortState | null;
  onSort: (key: SortKey) => void;
  signalsLoading: boolean;
  favorites: Set<string>;
  onToggleFavorite: (symbol: string) => void;
  onSelect: (symbol: string) => void;
  loading: boolean;
  emptyMessage: string;
}

interface RowProps {
  coin: CoinView;
  index: number;
  currency: Currency;
  usdBrl: number | null;
  highlight: TimeWindow;
  signalsLoading: boolean;
  favorite: boolean;
  onToggleFavorite: (symbol: string) => void;
  onSelect: (symbol: string) => void;
}

// Espaçamento menor em notebooks (lg/xl) e mais folgado em telas grandes (2xl)
const cell = 'px-1.5 2xl:px-3';
const th = `${cell} py-3 text-[11px] font-medium text-muted whitespace-nowrap 2xl:text-xs`;
const hl = 'bg-accent/[0.06]';

const SENTIMENT: Record<CoinSentiment, { label: string; className: string }> = {
  otimista: { label: 'Otimista', className: 'bg-up/15 text-up' },
  neutro: { label: 'Neutro', className: 'bg-card-hover text-muted' },
  cuidado: { label: 'Cuidado', className: 'bg-down/15 text-down' },
};

const TONE: Record<SignalTone, string> = {
  oversold: 'text-up',
  overbought: 'text-down',
  up: 'text-up/90',
  down: 'text-down/90',
  neutral: 'text-muted',
};

function SentimentBadge({ signal, loading }: { signal?: CoinSignal; loading: boolean }) {
  if (!signal) return loading ? <Skeleton className="w-14" /> : <span className="text-xs text-muted">—</span>;
  const s = SENTIMENT[signal.sentiment];
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.className}`} title={signal.reasons.join(' · ')}>
      {s.label}
    </span>
  );
}

function SignalCell({ signal, loading }: { signal?: CoinSignal; loading: boolean }) {
  if (!signal) return loading ? <Skeleton className="w-20" /> : <span className="text-xs text-muted">—</span>;
  return (
    <span
      className={`whitespace-nowrap text-[11px] font-medium 2xl:text-xs ${TONE[signal.tone]}`}
      title={`EMA20 ${formatPlainPrice(signal.ema20)} · EMA50 ${formatPlainPrice(signal.ema50)}`}
    >
      {signal.label}
    </span>
  );
}

const CryptoRow = memo(
  function CryptoRow({ coin, index, currency, usdBrl, highlight, signalsLoading, favorite, onToggleFavorite, onSelect }: RowProps) {
    const t = coin.ticker;
    return (
      <tr
        tabIndex={0}
        onClick={() => onSelect(coin.symbol)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(coin.symbol);
          }
        }}
        className="group cursor-pointer border-b border-line/60 text-right text-[13px] transition-colors hover:bg-card-hover/50 focus-visible:bg-card-hover/60 focus-visible:outline-none 2xl:text-sm"
      >
        <td className="py-3 pl-2 pr-1 text-center">
          <button
            type="button"
            aria-label={favorite ? `Remover ${coin.base} das favoritas` : `Adicionar ${coin.base} às favoritas`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(coin.symbol);
            }}
            className="rounded p-1 hover:bg-card-hover"
          >
            <Star size={15} className={favorite ? 'fill-accent text-accent' : 'text-muted'} />
          </button>
        </td>
        <td className="px-1 py-3 text-left text-xs text-muted">{coin.rank ?? index + 1}</td>
        <td className={`${cell} py-3 text-left`}>
          <div className="flex items-center gap-2">
            <CoinIcon image={coin.image} base={coin.base} size={26} />
            <div className="min-w-0 leading-tight">
              <p className="max-w-[110px] truncate font-semibold 2xl:max-w-none" title={coin.name}>
                {coin.name}
              </p>
              <p className="text-xs text-muted">{coin.base}</p>
            </div>
          </div>
        </td>
        <td className={`${cell} py-2`}>
          {t ? <PriceCell usd={t.price} usdBrl={usdBrl} currency={currency} /> : <Skeleton className="w-20" />}
        </td>
        <td className={`${cell} py-3 ${highlight === '1h' ? hl : ''}`}>
          {coin.change1h == null && !t ? <Skeleton className="w-12" /> : <ChangeBadge value={coin.change1h} />}
        </td>
        <td className={`${cell} py-3 ${highlight === '4h' ? hl : ''}`}>
          {coin.change4h == null && (signalsLoading || !t) ? <Skeleton className="w-12" /> : <ChangeBadge value={coin.change4h} />}
        </td>
        <td className={`${cell} py-3 ${highlight === '24h' ? hl : ''}`}>
          {t ? <ChangeBadge value={t.changePercent} /> : <Skeleton className="w-12" />}
        </td>
        <td className={`${cell} py-3`}>
          <ChangeBadge value={coin.change7d} />
        </td>
        <td className={`${cell} tabular whitespace-nowrap py-3`}>
          {t ? formatCompactMoney(convert(t.quoteVolume, currency, usdBrl), currency) : <Skeleton className="w-14" />}
          {coin.signal?.volumeRatio != null && coin.signal.volumeRatio >= 1.5 && (
            <span className="ml-1 rounded bg-accent/15 px-1 text-[10px] font-semibold text-accent" title="Volume 24h acima de 1,5× a média">
              {coin.signal.volumeRatio.toFixed(1).replace('.', ',')}×
            </span>
          )}
        </td>
        <td className={`${cell} tabular whitespace-nowrap py-3`}>
          {coin.liveMarketCap != null ? formatCompactMoney(convert(coin.liveMarketCap, currency, usdBrl), currency) : <Skeleton className="w-14" />}
        </td>
        <td className={`${cell} py-3 text-center`}>
          <SentimentBadge signal={coin.signal} loading={signalsLoading} />
        </td>
        <td className={`${cell} py-3 text-left`}>
          <SignalCell signal={coin.signal} loading={signalsLoading} />
        </td>
        <td className={`${cell} py-2`}>
          <div className="flex justify-end">
            <Sparkline
              data={
                coin.sparkline.length > 1 && coin.ticker?.price
                  ? [...coin.sparkline.slice(0, -1), coin.ticker.price]
                  : coin.sparkline
              }
              width={72}
              height={30}
            />
          </div>
        </td>
        <td className="py-2 pl-1 pr-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(coin.symbol);
            }}
            title="Abrir gráfico de velas"
            className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-line px-2 py-1.5 text-[11px] font-semibold text-muted transition-colors group-hover:border-accent/50 group-hover:text-accent"
          >
            <LineChart size={13} /> Estudar
          </button>
        </td>
      </tr>
    );
  },
  (a, b) =>
    a.coin.ticker === b.coin.ticker &&
    a.coin.signal === b.coin.signal &&
    a.coin.symbol === b.coin.symbol &&
    a.coin.change1h === b.coin.change1h &&
    a.coin.change4h === b.coin.change4h &&
    a.coin.change7d === b.coin.change7d &&
    a.coin.sparkline === b.coin.sparkline &&
    a.coin.rank === b.coin.rank &&
    a.coin.image === b.coin.image &&
    a.coin.name === b.coin.name &&
    a.coin.liveMarketCap === b.coin.liveMarketCap &&
    a.index === b.index &&
    a.currency === b.currency &&
    a.usdBrl === b.usdBrl &&
    a.highlight === b.highlight &&
    a.signalsLoading === b.signalsLoading &&
    a.favorite === b.favorite,
);

interface SortHeaderProps {
  sortKey: SortKey;
  term: GlossaryKey;
  label: string;
  sort: SortState | null;
  onSort: (key: SortKey) => void;
  highlight?: boolean;
}

/** Cabeçalho clicável: 1º clique ordena do maior para o menor, 2º inverte */
function SortHeader({ sortKey, term, label, sort, onSort, highlight }: SortHeaderProps) {
  const active = sort?.key === sortKey;
  const Icon = !active ? ChevronsUpDown : sort.dir === 'desc' ? ArrowDown : ArrowUp;
  return (
    <th
      className={`${th} ${highlight || active ? `${hl} text-accent` : ''}`}
      aria-sort={active ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}
    >
      <div className="flex items-center justify-end gap-0.5">
        <button
          type="button"
          onClick={() => onSort(sortKey)}
          className={`flex items-center gap-0.5 rounded px-0.5 hover:text-text ${active ? 'text-accent' : ''}`}
          title={`Ordenar por ${label}`}
        >
          <Icon size={12} className={active ? '' : 'opacity-40'} />
          {label}
        </button>
        <Term term={term}>
          <span className="sr-only">O que é {label}</span>
        </Term>
      </div>
    </th>
  );
}

export function CryptoTable({
  rows,
  currency,
  usdBrl,
  timeWindow,
  sort,
  onSort,
  signalsLoading,
  favorites,
  onToggleFavorite,
  onSelect,
  loading,
  emptyMessage,
}: CryptoTableProps) {
  const COLS = 14;
  const headerProps = { sort, onSort };
  return (
    // Abaixo de 1024px a tabela rola na horizontal; a partir daí cabe inteira na tela
    <div className="relative overflow-x-auto lg:overflow-x-visible">
      <table className="w-full min-w-[1000px] border-collapse lg:min-w-0">
        <thead>
          <tr className="border-b border-line text-right">
            <th className={`${th} w-9 pl-2 text-center`} aria-label="Favorita" />
            <th className={`${th} w-6 px-1 text-left`}>#</th>
            <th className={`${th} text-left`}>Moeda</th>
            <SortHeader sortKey="price" term="price" label="Preço" {...headerProps} />
            <SortHeader sortKey="1h" term="change1h" label="1h %" highlight={timeWindow === '1h'} {...headerProps} />
            <SortHeader sortKey="4h" term="change4h" label="4h %" highlight={timeWindow === '4h'} {...headerProps} />
            <SortHeader sortKey="24h" term="change24h" label="24h %" highlight={timeWindow === '24h'} {...headerProps} />
            <SortHeader sortKey="7d" term="change7d" label="7d %" {...headerProps} />
            <SortHeader sortKey="volume" term="volume24h" label="Volume 24h" {...headerProps} />
            <SortHeader sortKey="mcap" term="marketCap" label="Market Cap" {...headerProps} />
            <th className={`${th} text-center`}>
              <Term term="sentiment">Sentimento</Term>
            </th>
            <th className={`${th} text-left`}>
              <Term term="technical">Sinal</Term>
            </th>
            <th className={th}>
              <Term term="sparkline">7 dias</Term>
            </th>
            <th className={`${th} pr-3`} aria-label="Ações" />
          </tr>
        </thead>

        <tbody>
          {loading &&
            rows.length === 0 &&
            Array.from({ length: 8 }).map((_, i) => (
              <tr key={i} className="border-b border-line/60">
                <td colSpan={COLS} className="px-3 py-4">
                  <div className="h-6 animate-pulse rounded bg-card-hover/60" />
                </td>
              </tr>
            ))}

          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan={COLS} className="py-12 text-center text-sm text-muted">
                {emptyMessage}
              </td>
            </tr>
          )}

          {rows.map((coin, index) => (
            <CryptoRow
              key={coin.symbol}
              coin={coin}
              index={index}
              currency={currency}
              usdBrl={usdBrl}
              highlight={timeWindow}
              signalsLoading={signalsLoading}
              favorite={favorites.has(coin.symbol)}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelect}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
