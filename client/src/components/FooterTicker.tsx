import type { ReactNode } from 'react';
import type { SocketStatus } from '../lib/socket';
import { convert, formatCompactMoney } from '../lib/format';
import type { Currency, Overview, StreamStatus } from '../types';
import { colorForFearGreed } from './FearGreedGauge';
import { Skeleton } from './Skeleton';

interface FooterTickerProps {
  overview: Overview | null;
  currency: Currency;
  usdBrl: number | null;
  latencyMs: number | null;
  socketStatus: SocketStatus;
  binanceStatus: StreamStatus;
}

/** "secondary" some no celular para nada ficar cortado no meio */
function Item({ label, short, children, secondary = false }: { label: string; short?: string; children: ReactNode; secondary?: boolean }) {
  return (
    <span className={`shrink-0 items-center gap-1.5 whitespace-nowrap ${secondary ? 'hidden md:flex' : 'flex'}`}>
      <span className="text-muted">
        <span className={short ? 'hidden sm:inline' : ''}>{label}:</span>
        {short && <span className="sm:hidden">{short}:</span>}
      </span>
      <span className="tabular font-semibold text-text">{children}</span>
    </span>
  );
}

/** Barra fina fixa no rodapé com o resumo global do mercado, na moeda escolhida */
export function FooterTicker({ overview, currency, usdBrl, latencyMs, socketStatus, binanceStatus }: FooterTickerProps) {
  const g = overview?.global;
  const fg = overview?.fearGreed;
  const live = socketStatus === 'open' && binanceStatus === 'connected';
  const loading = !overview;

  return (
    <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex h-8 max-w-[1920px] items-center gap-3 overflow-hidden px-3 text-[11px] sm:gap-5 sm:px-4">
        <Item label="Market Cap" short="MCap">
          {g ? formatCompactMoney(convert(g.marketCapUsd, currency, usdBrl), currency) : loading ? <Skeleton className="w-14" /> : '—'}{' '}
          {g && (
            <span className={g.marketCapChange24h >= 0 ? 'text-up' : 'text-down'}>
              {g.marketCapChange24h >= 0 ? '▲' : '▼'} {Math.abs(g.marketCapChange24h).toFixed(2).replace('.', ',')}%
            </span>
          )}
        </Item>
        <Item label="Volume 24h" secondary>
          {g ? formatCompactMoney(convert(g.volumeUsd, currency, usdBrl), currency) : loading ? <Skeleton className="w-12" /> : '—'}
        </Item>
        <Item label="Dominância BTC" secondary>
          {g ? `${g.btcDominance.toFixed(1).replace('.', ',')}%` : loading ? <Skeleton className="w-10" /> : '—'}
        </Item>
        <Item label="Medo & Ganância" short="M&G">
          {fg ? (
            <span style={{ color: colorForFearGreed(fg.value) }}>
              {fg.value}
              <span className="hidden sm:inline">/100 · {fg.label}</span>
            </span>
          ) : loading ? (
            <Skeleton className="w-10" />
          ) : (
            '—'
          )}
        </Item>
        <Item label="USD/BRL" short="US$">
          {usdBrl ? usdBrl.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) : <Skeleton className="w-10" />}
        </Item>
        <span className="ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <span className="hidden text-muted sm:inline">WS:</span>
          <span className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-up' : 'bg-accent'}`} />
          <span className={`font-semibold ${live ? 'text-up' : 'text-accent'}`}>{live ? 'Ao vivo' : 'Conectando'}</span>
          {live && latencyMs != null && <span className="tabular hidden text-muted sm:inline">• {latencyMs} ms</span>}
        </span>
      </div>
    </footer>
  );
}
