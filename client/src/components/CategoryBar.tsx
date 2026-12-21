import { BellRing, Flame, LayoutList, Search, Star, TrendingDown, TrendingUp, Wallet, Waves, type LucideIcon } from 'lucide-react';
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
    <nav className="border-b border-line bg-bg">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center gap-3 px-4 py-2">
        <div className="-mx-1 flex min-w-0 basis-full gap-1 overflow-x-auto px-1 [scrollbar-width:none] lg:flex-1 lg:basis-auto lg:flex-wrap lg:overflow-visible" role="tablist" aria-label="Categorias">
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
                className={`relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  active ? 'bg-card text-text' : 'text-muted hover:bg-card/60 hover:text-text'
                }`}
              >
                <Icon size={15} className={active ? (color ?? 'text-text') : ''} />
                {label}
                <span className="rounded bg-bg/70 px-1.5 text-[10px] font-medium text-muted">{counts[id]}</span>
                {active && <span className="absolute inset-x-3 -bottom-2 h-0.5 rounded-full bg-accent" />}
              </button>
            );
          })}
        </div>

        <label className="flex flex-1 items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-sm focus-within:border-accent/60 lg:flex-none">
          <Search size={15} className="text-muted" />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar moeda ou ticker..."
            aria-label="Buscar moeda ou ticker"
            className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted lg:w-40 xl:w-48"
          />
        </label>

        <button
          type="button"
          onClick={onOpenPortfolio}
          className="flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-sm font-semibold text-text transition-colors hover:border-accent/50 hover:text-accent"
        >
          <Wallet size={15} className="text-accent" />
          Minha Carteira
          {portfolioLabel && (
            <span className="tabular rounded bg-accent/15 px-1.5 py-0.5 text-[11px] text-accent">{portfolioLabel}</span>
          )}
        </button>

        <button
          type="button"
          onClick={onQuickAlert}
          className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-bg transition-opacity hover:opacity-90"
        >
          <BellRing size={15} />
          Alerta Rápido
          {activeAlerts > 0 && <span className="rounded-full bg-bg/20 px-1.5 text-[11px]">{activeAlerts}</span>}
        </button>
      </div>
    </nav>
  );
}
