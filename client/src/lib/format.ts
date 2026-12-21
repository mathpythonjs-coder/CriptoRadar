import type { Currency } from '../types';

const LOCALE = 'pt-BR';
const formatters = new Map<string, Intl.NumberFormat>();

function nf(key: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, options);
    formatters.set(key, f);
  }
  return f;
}

/** Quantas casas decimais fazem sentido para o preço (SHIB precisa de 8, BTC de 2) */
export function priceDecimals(value: number): number {
  const abs = Math.abs(value);
  if (abs >= 1) return 2;
  if (abs >= 0.01) return 4;
  if (abs >= 0.0001) return 6;
  return 8;
}

export function convert(usd: number | null | undefined, currency: Currency, usdBrl: number | null): number | null {
  if (usd == null || !Number.isFinite(usd)) return null;
  if (currency === 'USD') return usd;
  return usdBrl ? usd * usdBrl : null;
}

/**
 * Moeda que dá para exibir agora: se o usuário escolheu R$ mas a cotação USD/BRL
 * ainda não chegou, mostra em US$ (já disponível) em vez de deixar "—".
 */
export function effectiveCurrency(currency: Currency, usdBrl: number | null): Currency {
  return currency === 'BRL' && !usdBrl ? 'USD' : currency;
}

/** Número com casas decimais proporcionais ao preço (SHIB vira 0,00001234 e não 0,0000) */
export function formatPlainPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const d = priceDecimals(value);
  return value.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function formatPrice(value: number | null | undefined, currency: Currency): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const d = priceDecimals(value);
  return nf(`price-${currency}-${d}`, {
    style: 'currency',
    currency,
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(value);
}

export function formatCompactMoney(value: number | null | undefined, currency: Currency): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return nf(`compact-${currency}`, {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return nf('compact-num', { notation: 'compact', maximumFractionDigits: 2 }).format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${nf('pct', { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' }).format(value)}%`;
}

export function formatPercentAbs(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${nf('pct-abs', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(value))}%`;
}

export function trendClass(value: number | null | undefined): string {
  if (value == null || value === 0) return 'text-muted';
  return value > 0 ? 'text-up' : 'text-down';
}

const relative = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return '';
  const diffSeconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  if (abs < 60) return 'agora';
  if (abs < 3600) return relative.format(Math.round(diffSeconds / 60), 'minute');
  if (abs < 86400) return relative.format(Math.round(diffSeconds / 3600), 'hour');
  return relative.format(Math.round(diffSeconds / 86400), 'day');
}

export function formatClock(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
}
