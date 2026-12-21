import { Activity, ArrowDownRight, ArrowUpRight, Crown, MessageCircleQuestion, Sparkles } from 'lucide-react';
import type { QuickFilter, TimeWindow } from '../types';
import { Term } from './Term';

interface ActionBarProps {
  timeWindow: TimeWindow;
  onTimeWindowChange: (w: TimeWindow) => void;
  quickFilter: QuickFilter | null;
  onQuickFilterChange: (f: QuickFilter | null) => void;
  onAsk: (question: string) => void;
}

const WINDOWS: { id: TimeWindow; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: '1h', label: '1h' },
  { id: '4h', label: '4h' },
  { id: '24h', label: '24h' },
];

const FILTERS: { id: QuickFilter; label: string; icon: typeof Crown; className: string }[] = [
  { id: 'top10', label: 'Top Moedas', icon: Crown, className: 'text-accent' },
  { id: 'abnormal', label: 'Volume Anormal', icon: Activity, className: 'text-accent' },
  { id: 'up', label: 'Em Alta', icon: ArrowUpRight, className: 'text-up' },
  { id: 'down', label: 'Em Queda', icon: ArrowDownRight, className: 'text-down' },
];

export const INSIGHT_QUESTIONS = [
  'As altcoins estão superando o BTC?',
  'Quais moedas têm maior risco agora?',
  'Quem domina os futuros: comprados ou vendidos?',
  'Alguma moeda em sobrevenda?',
  'Como está o sentimento do mercado?',
  'Quais são as notícias mais importantes?',
];

export function ActionBar({ timeWindow, onTimeWindowChange, quickFilter, onQuickFilterChange, onAsk }: ActionBarProps) {
  return (
    <div className="space-y-3 border-b border-line p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg bg-bg p-1" role="group" aria-label="Janela de tempo">
          {WINDOWS.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => onTimeWindowChange(w.id)}
              aria-pressed={timeWindow === w.id}
              title={w.id === 'all' ? 'Ordem padrão da aba' : `Ordenar e destacar a variação de ${w.label}`}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                timeWindow === w.id ? 'bg-card-hover text-accent' : 'text-muted hover:text-text'
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtros rápidos">
          {FILTERS.map(({ id, label, icon: Icon, className }) => {
            const active = quickFilter === id;
            const content = (
              <>
                <Icon size={14} className={className} />
                {label}
              </>
            );
            return (
              <button
                key={id}
                type="button"
                onClick={() => onQuickFilterChange(active ? null : id)}
                aria-pressed={active}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active ? 'border-accent/60 bg-accent/10 text-text' : 'border-line text-muted hover:border-line hover:bg-card-hover hover:text-text'
                }`}
              >
                {id === 'abnormal' ? <Term term="volumeAnomaly">{content}</Term> : content}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible lg:pb-0">
        <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-muted">
          <Sparkles size={13} className="text-accent" /> Pergunte ao agente:
        </span>
        {INSIGHT_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => onAsk(q)}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-bg/60 px-3 py-1.5 text-xs text-text transition-colors hover:border-accent/60 hover:text-accent"
          >
            <MessageCircleQuestion size={13} className="text-muted" />
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
