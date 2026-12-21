import { formatPercentAbs, trendClass } from '../lib/format';

/** Variação com seta: ▲ 2,35% (verde) ou ▼ 1,10% (vermelho) */
export function ChangeBadge({ value, className = '' }: { value: number | null | undefined; className?: string }) {
  const arrow = value == null || value === 0 ? '' : value > 0 ? '▲' : '▼';
  return (
    <span className={`tabular inline-flex items-center gap-1 font-medium ${trendClass(value)} ${className}`}>
      {arrow && <span className="text-[9px]">{arrow}</span>}
      {formatPercentAbs(value)}
    </span>
  );
}
