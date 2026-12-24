import { BellRing, Flame, LayoutList, Search, Star, TrendingDown, TrendingUp, Wallet, Waves, X, type LucideIcon } from 'lucide-react';
import type { Category } from '../types';

interface CategoryBarProps {
  category: Category;
  onCategoryChange: (c: Category) => void;
  search: string;
  onSearchChange: (s: string) => void;
  counts: Record<Category, number>;
  onQuickAlert: () => void;
  activeAlerts: number;
  onOpenPortfolio: () => void;
  portfolioLabel?: string | null;
}

const TABS: { id: Category; label: string; icon: LucideIcon; hint: string; color?: string }[] = [
  { id: 'top', label: 'Top', icon: LayoutList, hint: 'Ordenadas por market cap' },
  { id: 'trending', label: 'Em Alta', icon: Flame, hint: 'Maior momento (1h + 24h) ponderado pelo volume', color: 'text-accent' },
  { id: 'watchlist', label: 'Favoritas', icon: Star, hint: 'Suas moedas salvas neste navegador', color: 'text-accent' },
  { id: 'gainers', label: 'Maiores Altas', icon: TrendingUp, hint: 'Só as que estão subindo, da maior para a menor', color: 'text-up' },
  { id: 'losers', label: 'Maiores Quedas', icon: TrendingDown, hint: 'Só as que estão caindo, da maior queda para a menor', color: 'text-down' },
  { id: 'volatile', label: 'Mais Voláteis', icon: Waves, hint: 'Maior distância entre máxima e mínima das 24h' },
];

export function CategoryBar({
  category,
  onCategoryChange,
  search,
  onSearchChange,
  counts,
  onQuickAlert,
  activeAlerts,
  onOpenPortfolio,
  portfolioLabel,
}: CategoryBarProps) {
  return (
    <nav className="border-b border-line/80 bg-bg">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center gap-2 px-3 py-2 sm:px-4">
        <div className="-mx-1 flex min-w-0 basis-full gap-0.5 overflow-x-auto px-1 [scrollbar-width:none] xl:flex-1 xl:basis-auto xl:overflow-visible" role="tablist" aria-label="Categorias">
          {TABS.map(({ id, label, icon: Icon, hint, color }) => {
            const active = category === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                title={hint}
                onClick={() => onCategoryChange(id)}
                className={`relative flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors sm:text-[13px] ${
                  active ? 'text-text' : 'text-muted hover:text-text'
                }`}
              >
                <Icon size={13} className={active ? (color ?? 'text-text') : 'opacity-75'} />
                {label}
                <span className="tabular text-[11px] font-medium text-muted">{counts[id]}</span>
                {active && <span className="absolute inset-x-2 -bottom-2 h-0.5 rounded-full bg-accent" />}
              </button>
            );
          })}
        </div>

        <label className="flex basis-full items-center gap-2 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs focus-within:border-accent/60 sm:basis-auto sm:flex-1 xl:flex-none">
          <Search size={14} className="text-muted" />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar moeda ou ticker..."
            aria-label="Buscar moeda ou ticker"
            className="w-full min-w-0 bg-transparent text-xs outline-none placeholder:text-muted xl:w-28 2xl:w-40"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpar busca"
              className="rounded p-0.5 text-muted hover:text-text"
            >
              <X size={13} />
            </button>
          )}
        </label>

        <button
          type="button"
          onClick={onOpenPortfolio}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-text transition-colors hover:border-accent/50 hover:text-accent sm:flex-none"
        >
          <Wallet size={14} className="text-accent" />
          Minha Carteira
          {portfolioLabel && (
            <span className="tabular rounded bg-accent/15 px-1.5 py-0.5 text-[11px] text-accent">{portfolioLabel}</span>
          )}
        </button>

        <button
          type="button"
          onClick={onQuickAlert}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-bg transition-opacity hover:opacity-90 sm:flex-none"
        >
          <BellRing size={14} />
          Alerta Rápido
          {activeAlerts > 0 && <span className="rounded-full bg-bg/20 px-1.5 text-[11px]">{activeAlerts}</span>}
        </button>
      </div>
    </nav>
  );
}
