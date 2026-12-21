import { LineChart, Star } from 'lucide-react';
import { memo } from 'react';
import { convert, formatCompactMoney } from '../lib/format';
import type { GlossaryKey } from '../lib/glossary';
import type { CoinSentiment, CoinSignal, CoinView, Currency, SignalTone, TimeWindow } from '../types';
import { ChangeBadge } from './ChangeBadge';
import { CoinIcon } from './CoinIcon';
import { PriceCell } from './PriceCell';
import { Sparkline } from './Sparkline';
import { Term } from './Term';

interface CryptoTableProps {
  rows: CoinView[];
  currency: Currency;
  usdBrl: number | null;
  timeWindow: TimeWindow;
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
  favorite: boolean;
  onToggleFavorite: (symbol: string) => void;
  onSelect: (symbol: string) => void;
}

const th = 'px-3 py-3 text-xs font-medium text-muted whitespace-nowrap';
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

function SentimentBadge({ signal }: { signal?: CoinSignal }) {
  if (!signal) return <span className="text-xs text-muted">—</span>;
  const s = SENTIMENT[signal.sentiment];
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.className}`} title={signal.reasons.join(' · ')}>
      {s.label}
    </span>
  );
}

function SignalCell({ signal }: { signal?: CoinSignal }) {
  if (!signal) return <span className="text-xs text-muted">—</span>;
  return (
    <span className={`whitespace-nowrap text-xs font-medium ${TONE[signal.tone]}`} title={`EMA20 ${signal.ema20?.toFixed(4) ?? '—'} · EMA50 ${signal.ema50?.toFixed(4) ?? '—'}`}>
      {signal.label}
    </span>
  );
}

const CryptoRow = memo(
  function CryptoRow({ coin, index, currency, usdBrl, highlight, favorite, onToggleFavorite, onSelect }: RowProps) {
    const t = coin.ticker;
    return (
      <tr onClick={() => onSelect(coin.symbol)} className="group cursor-pointer border-b border-line/60 text-right transition-colors hover:bg-card-hover/50">
        <td className="px-3 py-3 text-center">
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
        <td className="px-2 py-3 text-left text-xs text-muted">{coin.rank ?? index + 1}</td>
        <td className="px-3 py-3 text-left">
          <div className="flex items-center gap-3">
            <CoinIcon image={coin.image} base={coin.base} />
            <div className="leading-tight">
              <p className="font-semibold">{coin.name}</p>
              <p className="text-xs text-muted">{coin.base}</p>
            </div>
          </div>
        </td>
        <td className="px-3 py-2">{t ? <PriceCell usd={t.price} usdBrl={usdBrl} currency={currency} /> : <span className="text-muted">—</span>}</td>
        <td className={`px-3 py-3 ${highlight === '1h' ? hl : ''}`}>
          <ChangeBadge value={coin.change1h} />
        </td>
        <td className={`px-3 py-3 ${highlight === '4h' ? hl : ''}`}>
          <ChangeBadge value={coin.change4h} />
        </td>
        <td className={`px-3 py-3 ${highlight === '24h' ? hl : ''}`}>
          <ChangeBadge value={t?.changePercent} />
        </td>
        <td className="px-3 py-3">
          <ChangeBadge value={coin.change7d} />
        </td>
        <td className="tabular px-3 py-3">
          {formatCompactMoney(convert(t?.quoteVolume, currency, usdBrl), currency)}
          {coin.signal?.volumeRatio != null && coin.signal.volumeRatio >= 1.5 && (
            <span className="ml-1 rounded bg-accent/15 px-1 text-[10px] font-semibold text-accent" title="Volume 24h acima de 1,5× a média">
              {coin.signal.volumeRatio.toFixed(1).replace('.', ',')}×
            </span>
          )}
        </td>
        <td className="tabular px-3 py-3">{formatCompactMoney(convert(coin.liveMarketCap, currency, usdBrl), currency)}</td>
        <td className="px-3 py-3 text-center">
          <SentimentBadge signal={coin.signal} />
        </td>
        <td className="px-3 py-3 text-left">
          <SignalCell signal={coin.signal} />
        </td>
        <td className="px-3 py-2">
          <div className="flex justify-end">
            <Sparkline data={coin.sparkline} width={90} />
          </div>
        </td>
        <td className="px-3 py-2 pr-4">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(coin.symbol);
            }}
            className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-semibold text-muted transition-colors group-hover:border-accent/50 group-hover:text-accent"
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
    a.favorite === b.favorite,
);

function Header({ term, label, active }: { term: GlossaryKey; label: string; active?: boolean }) {
  return (
    <th className={`${th} ${active ? `${hl} text-accent` : ''}`}>
      <Term term={term}>{label}</Term>
    </th>
  );
}

export function CryptoTable({ rows, currency, usdBrl, timeWindow, favorites, onToggleFavorite, onSelect, loading, emptyMessage }: CryptoTableProps) {
  const COLS = 14;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1240px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-right">
            <th className={`${th} w-10 text-center`} aria-label="Favorita" />
            <th className={`${th} w-8 px-2 text-left`}>#</th>
            <th className={`${th} text-left`}>Moeda</th>
            <Header term="price" label="Preço" />
            <Header term="change1h" label="1h %" active={timeWindow === '1h'} />
            <Header term="change4h" label="4h %" active={timeWindow === '4h'} />
            <Header term="change24h" label="24h %" active={timeWindow === '24h'} />
            <Header term="change7d" label="7d %" />
            <Header term="volume24h" label="Volume 24h" />
            <Header term="marketCap" label="Market Cap" />
            <th className={`${th} text-center`}>
              <Term term="sentiment">Sentimento</Term>
            </th>
            <th className={`${th} text-left`}>
              <Term term="technical">Sinal Técnico</Term>
            </th>
            <th className={th}>
              <Term term="sparkline">7 dias</Term>
            </th>
            <th className={`${th} pr-4`} aria-label="Ações" />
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
