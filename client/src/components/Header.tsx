import { Activity, GraduationCap } from 'lucide-react';
import type { SocketStatus } from '../lib/socket';
import type { Currency, StreamStatus } from '../types';
import { Skeleton } from './Skeleton';
import { Term } from './Term';

interface HeaderProps {
  currency: Currency;
  onCurrencyChange: (c: Currency) => void;
  learnMode: boolean;
  onLearnModeChange: (v: boolean) => void;
  usdBrl: number | null;
  socketStatus: SocketStatus;
  binanceStatus: StreamStatus;
  latencyMs: number | null;
  lastUpdate: number | null;
}

function connectionLabel(socket: SocketStatus, binance: StreamStatus) {
  if (socket !== 'open') return { text: socket === 'connecting' ? 'Conectando...' : 'Reconectando ao servidor...', color: 'bg-accent' };
  if (binance !== 'connected') return { text: 'Reconectando à Binance...', color: 'bg-accent' };
  return { text: 'Ao vivo', color: 'bg-up' };
}

export function Header({
  currency,
  onCurrencyChange,
  learnMode,
  onLearnModeChange,
  usdBrl,
  socketStatus,
  binanceStatus,
  latencyMs,
  lastUpdate,
}: HeaderProps) {
  const status = connectionLabel(socketStatus, binanceStatus);
  const live = status.color === 'bg-up';

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center gap-x-5 gap-y-2.5 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-base font-bold tracking-tight">
            Cripto<span className="text-accent">Radar</span>
          </span>
          <Activity size={16} className="text-accent" aria-hidden="true" />
        </div>

        <div className="flex items-center gap-2 text-xs text-muted" aria-live="polite">
          <span className="relative flex h-2 w-2">
            {live && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-up opacity-60" />}
            <span className={`relative inline-flex h-2 w-2 rounded-full ${status.color}`} />
          </span>
          <span className={live ? 'font-medium text-up' : ''}>{status.text}</span>
          {live && (
            <span className="tabular text-[11px] text-muted" title="Latência estimada do negócio na Binance até a sua tela · horário da última atualização">
              {latencyMs != null && (
                <>
                  · <span className={latencyMs < 150 ? 'text-text/80' : latencyMs < 500 ? 'text-accent' : 'text-down'}>{latencyMs}ms</span>{' '}
                </>
              )}
              {lastUpdate != null && (
                <>· {new Date(lastUpdate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</>
              )}
            </span>
          )}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          <div className="text-[11px] text-muted sm:text-xs">
            <Term term="usdBrl">
              <span>
                USD/BRL{' '}
                <span className="tabular font-semibold text-text">
                  {usdBrl ? usdBrl.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) : <Skeleton className="w-10" />}
                </span>
              </span>
            </Term>
          </div>

          <div className="flex rounded-lg border border-line/70 bg-card p-0.5 text-xs font-semibold" role="group" aria-label="Moeda de exibição">
            {(['USD', 'BRL'] as Currency[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onCurrencyChange(c)}
                aria-pressed={currency === c}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  currency === c ? 'bg-card-hover text-accent' : 'text-muted hover:text-text'
                }`}
              >
                {c === 'USD' ? 'US$ USD' : 'R$ BRL'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onLearnModeChange(!learnMode)}
            aria-pressed={learnMode}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              learnMode ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line bg-card text-muted hover:text-text'
            }`}
          >
            <GraduationCap size={15} />
            Aprenda Investindo
          </button>
        </div>
      </div>
    </header>
  );
}
