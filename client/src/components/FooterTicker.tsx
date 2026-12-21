import type { SocketStatus } from '../lib/socket';
import { formatCompactMoney } from '../lib/format';
import type { Overview, StreamStatus } from '../types';
import { colorForFearGreed } from './FearGreedGauge';

interface FooterTickerProps {
  overview: Overview | null;
  usdBrl: number | null;
  latencyMs: number | null;
  socketStatus: SocketStatus;
  binanceStatus: StreamStatus;
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <span className="text-muted">{label}:</span>
      <span className="tabular font-semibold text-text">{children}</span>
    </span>
  );
}

/** Barra fina fixa no rodapé com o resumo global do mercado */
export function FooterTicker({ overview, usdBrl, latencyMs, socketStatus, binanceStatus }: FooterTickerProps) {
  const g = overview?.global;
  const fg = overview?.fearGreed;
  const live = socketStatus === 'open' && binanceStatus === 'connected';

  return (
    <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex h-8 max-w-[1920px] items-center gap-5 overflow-x-auto px-4 text-[11px]">
        <Item label="Market Cap">
          {formatCompactMoney(g?.marketCapUsd, 'USD')}{' '}
          {g && (
            <span className={g.marketCapChange24h >= 0 ? 'text-up' : 'text-down'}>
              {g.marketCapChange24h >= 0 ? '▲' : '▼'} {Math.abs(g.marketCapChange24h).toFixed(2).replace('.', ',')}%
            </span>
          )}
        </Item>
        <Item label="Volume 24h">{formatCompactMoney(g?.volumeUsd, 'USD')}</Item>
        <Item label="Dominância BTC">{g ? `${g.btcDominance.toFixed(1).replace('.', ',')}%` : '—'}</Item>
        <Item label="Medo & Ganância">
          {fg ? (
            <span style={{ color: colorForFearGreed(fg.value) }}>
              {fg.value}/100 · {fg.label}
            </span>
          ) : (
            '—'
          )}
        </Item>
        <Item label="USD/BRL">{usdBrl ? usdBrl.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) : '—'}</Item>
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          <span className="text-muted">WS:</span>
          <span className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-up' : 'bg-accent'}`} />
          <span className={`font-semibold ${live ? 'text-up' : 'text-accent'}`}>{live ? 'Ao vivo' : 'Reconectando'}</span>
          {live && latencyMs != null && <span className="tabular text-muted">• {latencyMs} ms</span>}
        </span>
      </div>
    </footer>
  );
}
