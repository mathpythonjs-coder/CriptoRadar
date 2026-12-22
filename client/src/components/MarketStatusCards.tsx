import { Activity, ChevronRight, Flame, Gauge, Newspaper, Scale } from 'lucide-react';
import type { ReactNode } from 'react';
import { convert, formatCompactMoney, formatPercentAbs, formatPrice, formatRelativeTime } from '../lib/format';
import type { CoinView, Currency, NewsSentiment, Overview } from '../types';
import { ChangeBadge } from './ChangeBadge';
import { CoinIcon } from './CoinIcon';
import { FearGreedGauge } from './FearGreedGauge';
import { Skeleton } from './Skeleton';
import { Term } from './Term';

interface MarketStatusCardsProps {
  overview: Overview | null;
  overviewLoading: boolean;
  trending: CoinView[];
  currency: Currency;
  usdBrl: number | null;
  onSelect: (symbol: string) => void;
  onAsk: (question: string) => void;
}

function Card({ title, icon, children, action }: { title: ReactNode; icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="flex min-h-[225px] flex-col rounded-xl border border-line/80 bg-card p-4">
      <header className="mb-3 flex items-center gap-2 border-b border-line/50 pb-2.5">
        <span className="text-accent">{icon}</span>
        <h2 className="flex-1 text-xs font-semibold uppercase tracking-wide text-text/90">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

function CardSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-5 animate-pulse rounded bg-card-hover" />
      ))}
    </div>
  );
}

const SENTIMENT_STYLE: Record<NewsSentiment, { label: string; className: string }> = {
  positivo: { label: 'Positivo', className: 'bg-up/15 text-up' },
  neutro: { label: 'Neutro', className: 'bg-card-hover text-muted' },
  alerta: { label: 'Alerta', className: 'bg-down/15 text-down' },
};

function strength(momentum: number | null): { label: string; className: string } {
  if (momentum == null) return { label: '—', className: 'bg-card-hover text-muted' };
  if (momentum >= 6) return { label: 'Forte', className: 'bg-up/20 text-up' };
  if (momentum >= 2) return { label: 'Moderada', className: 'bg-accent/15 text-accent' };
  if (momentum > 0) return { label: 'Leve', className: 'bg-card-hover text-text' };
  return { label: 'Fraca', className: 'bg-down/15 text-down' };
}

export function MarketStatusCards({ overview, overviewLoading, trending, currency, usdBrl, onSelect, onAsk }: MarketStatusCardsProps) {
  const fg = overview?.fearGreed ?? null;
  const global = overview?.global ?? null;
  const alt = overview?.altSeason ?? null;
  const fut = overview?.futures ?? null;
  const pulse = overview?.pulse ?? null;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
      {/* 1. Status do mercado */}
      <Card title="Status do Mercado" icon={<Gauge size={16} />}>
        {overviewLoading && !overview ? (
          <CardSkeleton />
        ) : (
          <div className="flex flex-1 flex-col gap-3">
            <div className="flex flex-col items-center">
              <Term term="fearGreed" className="mb-1 text-[11px] text-muted">
                Medo &amp; Ganância
              </Term>
              <FearGreedGauge value={fg?.value ?? null} label={fg?.label ?? (overview ? 'Indisponível' : null)} size={140} />
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-line/60 pt-2.5 text-sm">
              <div>
                <p className="text-[10px] text-muted">Market Cap Global</p>
                <p className="tabular font-semibold leading-tight">{formatCompactMoney(convert(global?.marketCapUsd, currency, usdBrl), currency)}</p>
                <ChangeBadge value={global?.marketCapChange24h} className="text-[11px]" />
              </div>
              <div className="border-l border-line/60 pl-3">
                <Term term="dominance" className="text-[10px] text-muted">
                  Dominância BTC
                </Term>
                <p className="tabular font-semibold leading-tight">{global ? `${global.btcDominance.toFixed(1).replace('.', ',')}%` : '—'}</p>
                <p className="text-[11px] text-muted">ETH {global ? `${global.ethDominance.toFixed(1).replace('.', ',')}%` : '—'}</p>
              </div>
            </div>
            <div className="border-t border-line/60 pt-2.5">
              <div className="flex items-center justify-between">
                <Term term="altSeason" className="text-[11px] text-muted">
                  Altcoin Season
                </Term>
                <span className="tabular text-xs font-semibold">{alt ? `${alt.index}/100` : '—'}</span>
              </div>
              <div className="relative mt-1.5 h-1.5 rounded-full bg-line">
                {alt && (
                  <>
                    <div className="h-full rounded-full bg-accent/70" style={{ width: `${alt.index}%` }} />
                    <span
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-card bg-text"
                      style={{ left: `${alt.index}%` }}
                    />
                  </>
                )}
              </div>
              <p className="mt-1 text-[10px] text-muted">
                {alt ? `${alt.label} · ${alt.outperformers}/${alt.total} altcoins à frente do BTC em 7d` : 'Bitcoin ← → Altcoins'}
              </p>
            </div>
          </div>
        )}
      </Card>

      {/* 2. Em destaque */}
      <Card
        title={<Term term="momentum">Em Destaque</Term>}
        icon={<Flame size={16} />}
        action={<span className="text-[10px] text-muted">ao vivo</span>}
      >
        {trending.length === 0 ? (
          <ul className="space-y-2 px-2 pt-1" aria-label="Carregando destaques">
            {Array.from({ length: 5 }).map((_, i) => (
              <li key={i} className="flex items-center gap-2.5">
                <Skeleton className="h-5 w-5 rounded-full" />
                <Skeleton className="w-12" />
                <span className="flex-1" />
                <Skeleton className="w-16" />
                <Skeleton className="h-4 w-[68px] rounded-full" />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-0.5">
            {trending.slice(0, 5).map((coin, i) => {
              const s = strength(coin.momentum);
              return (
                <li key={coin.symbol}>
                  <button
                    type="button"
                    onClick={() => onSelect(coin.symbol)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-card-hover"
                  >
                    <span className="w-3 text-xs text-muted">{i + 1}</span>
                    <CoinIcon image={coin.image} base={coin.base} size={20} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{coin.base}</span>
                    <span className="tabular hidden text-xs text-muted sm:inline">
                      {formatPrice(convert(coin.ticker?.price, currency, usdBrl), currency)}
                    </span>
                    <ChangeBadge value={coin.change1h} className="w-16 justify-end text-xs" />
                    <span className={`w-[68px] rounded-full px-2 py-0.5 text-center text-[10px] font-semibold ${s.className}`}>{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-auto pt-2 text-[10px] text-muted">Variação de 1h · força = momento ponderado pelo volume</p>
      </Card>

      {/* 3. Futuros */}
      <Card title={<Term term="longShort">Futuros BTC · Long × Short</Term>} icon={<Scale size={16} />}>
        {overviewLoading && !overview ? (
          <CardSkeleton />
        ) : !fut ? (
          <p className="flex flex-1 items-center justify-center text-center text-xs text-muted">Binance Futures indisponível agora.</p>
        ) : (
          <div className="flex flex-1 flex-col gap-3">
            <div className="flex items-end justify-between text-sm">
              <div>
                <p className="text-[11px] text-muted">Comprados</p>
                <p className="tabular text-lg font-bold text-up">{fut.longPct.toFixed(1).replace('.', ',')}%</p>
              </div>
              <div className="text-center">
                <p className="text-[11px] text-muted">Razão</p>
                <p className="tabular font-semibold">{fut.longShortRatio.toFixed(2).replace('.', ',')}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-muted">Vendidos</p>
                <p className="tabular text-lg font-bold text-down">{fut.shortPct.toFixed(1).replace('.', ',')}%</p>
              </div>
            </div>
            <div className="flex h-14 items-stretch gap-[3px]" aria-label="Histórico long × short das últimas 2 horas">
              {fut.history.map((h) => (
                <div
                  key={h.time}
                  className="flex flex-1 flex-col overflow-hidden rounded-sm"
                  title={`${new Date(h.time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · long ${h.longPct}% · short ${h.shortPct}%`}
                >
                  <div className="bg-up/80" style={{ height: `${h.longPct}%` }} />
                  <div className="bg-down/80" style={{ height: `${h.shortPct}%` }} />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-line/60 pt-2.5 text-xs">
              <div>
                <Term term="openInterest" className="text-[10px] text-muted">
                  Open Interest
                </Term>
                <p className="tabular font-semibold">{formatCompactMoney(convert(fut.openInterestUsd, currency, usdBrl), currency)}</p>
              </div>
              <div className="border-l border-line/60 pl-3">
                <p className="text-[10px] text-muted">Volume 24h</p>
                <p className="tabular font-semibold">{formatCompactMoney(convert(fut.volume24hUsd, currency, usdBrl), currency)}</p>
              </div>
            </div>
          </div>
        )}
        <p className="mt-2 text-[10px] text-muted">Binance Futures · últimas 2h em barras de 5 min · atualiza a cada 30s</p>
      </Card>

      {/* 4. Pulso */}
      <Card title="Pulso do Agente" icon={<Activity size={16} />}>
        {overviewLoading && !overview ? (
          <CardSkeleton />
        ) : (
          <div className="flex flex-1 flex-col gap-3">
            {pulse ? (
              <a href={pulse.link} target="_blank" rel="noopener noreferrer" className="group block border-b border-line/60 pb-2.5 transition-colors">
                <div className="mb-1 flex items-center gap-2 text-[11px]">
                  <Newspaper size={12} className="text-accent" />
                  <span className="font-semibold text-accent">{pulse.source}</span>
                  <span className="text-muted">· {formatRelativeTime(pulse.publishedAt)}</span>
                  <span className={`ml-auto rounded px-1.5 py-0.5 text-[10px] font-semibold ${SENTIMENT_STYLE[pulse.sentiment].className}`}>
                    {SENTIMENT_STYLE[pulse.sentiment].label}
                  </span>
                </div>
                <p className="line-clamp-3 text-sm font-medium leading-snug group-hover:text-accent">{pulse.title}</p>
              </a>
            ) : (
              <p className="text-xs text-muted">Sem manchetes no momento.</p>
            )}
            <div className="space-y-1.5 text-xs text-muted">
              {fg && (
                <p>
                  Humor: <span className="font-semibold text-text">{fg.label}</span> ({fg.value}/100)
                </p>
              )}
              {fut && (
                <p>
                  Futuros: maioria <span className={fut.longPct >= fut.shortPct ? 'font-semibold text-up' : 'font-semibold text-down'}>{fut.longPct >= fut.shortPct ? 'comprada' : 'vendida'}</span>{' '}
                  ({formatPercentAbs(Math.max(fut.longPct, fut.shortPct))})
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onAsk('Como está o sentimento do mercado?')}
              className="mt-auto flex items-center justify-center gap-1 rounded-lg border border-line py-2 text-xs font-semibold text-text transition-colors hover:border-accent/60 hover:text-accent"
            >
              Pedir análise ao agente <ChevronRight size={14} />
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}
