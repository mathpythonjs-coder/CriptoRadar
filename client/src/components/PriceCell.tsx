import { usePriceFlash } from '../hooks/usePriceFlash';
import { convert, formatPrice } from '../lib/format';
import type { Currency } from '../types';

interface PriceCellProps {
  usd: number | null | undefined;
  usdBrl: number | null;
  currency: Currency;
  /** Mostra a outra moeda em tamanho menor embaixo (exibição dupla) */
  showSecondary?: boolean;
  size?: 'sm' | 'lg';
}

export function PriceCell({ usd, usdBrl, currency, showSecondary = true, size = 'sm' }: PriceCellProps) {
  const flash = usePriceFlash(usd);
  const other: Currency = currency === 'USD' ? 'BRL' : 'USD';
  const primary = convert(usd, currency, usdBrl);
  const secondary = convert(usd, other, usdBrl);
  const flashClass = flash.direction === 'up' ? 'flash-up' : flash.direction === 'down' ? 'flash-down' : '';

  return (
    <div className="flex flex-col items-end">
      <span
        key={flash.key}
        className={`tabular rounded px-1.5 py-0.5 font-semibold ${size === 'lg' ? 'text-2xl' : 'text-sm'} ${flashClass}`}
      >
        {formatPrice(primary, currency)}
      </span>
      {showSecondary && (
        <span className="tabular px-1.5 text-[11px] text-muted">{formatPrice(secondary, other)}</span>
      )}
    </div>
  );
}
