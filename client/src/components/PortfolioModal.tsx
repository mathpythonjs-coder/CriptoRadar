import { LineChart, Plus, Trash2, Wallet, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';
import type { PortfolioState } from '../hooks/usePortfolio';
import { convert, formatPrice } from '../lib/format';
import type { CoinView, Currency } from '../types';
import { CoinIcon } from './CoinIcon';

interface PortfolioModalProps {
  portfolio: PortfolioState;
  coins: CoinView[];
  currency: Currency;
  usdBrl: number | null;
  onSetInvestedBrl: (v: number) => void;
  onUpsertHolding: (symbol: string, amount: number) => void;
  onRemoveHolding: (symbol: string) => void;
  onSelectCoin: (symbol: string) => void;
  onClose: () => void;
}

const ALLOC_COLORS = ['#F0B90B', '#38BDF8', '#0ECB81', '#A855F7', '#F97316', '#EC4899'];

export function PortfolioModal({
  portfolio,
  coins,
  currency,
  usdBrl,
  onSetInvestedBrl,
  onUpsertHolding,
  onRemoveHolding,
  onSelectCoin,
  onClose,
}: PortfolioModalProps) {
  const [symbol, setSymbol] = useState(coins[0]?.symbol ?? 'BTCUSDT');
  const [amountInput, setAmountInput] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [investedInput, setInvestedInput] = useState(() => {
    const val =
      currency === 'BRL'
        ? portfolio.investedBrl
        : usdBrl && usdBrl > 0
          ? Number((portfolio.investedBrl / usdBrl).toFixed(2))
          : 0;
    return val > 0 ? String(val).replace('.', ',') : '';
  });

  useModalFocus(dialogRef, onClose);

  useEffect(() => {
    const val =
      currency === 'BRL'
        ? portfolio.investedBrl
        : usdBrl && usdBrl > 0
          ? Number((portfolio.investedBrl / usdBrl).toFixed(2))
          : 0;
    setInvestedInput(val > 0 ? String(val).replace('.', ',') : '');
  }, [currency, portfolio.investedBrl, usdBrl]);

  const rows = useMemo(() => {
    const bySymbol = new Map(coins.map((c) => [c.symbol, c]));
    const items = portfolio.holdings
      .map((h) => {
        const coin = bySymbol.get(h.symbol);
        const priceUsd = coin?.ticker?.price ?? coin?.priceUsdRef ?? 0;
        const valueUsd = h.amount * priceUsd;
        const valueDisplay = convert(valueUsd, currency, usdBrl) ?? 0;
        const valueBrl = usdBrl ? valueUsd * usdBrl : 0;
        return { ...h, coin, valueUsd, valueDisplay, valueBrl };
      })
      .sort((a, b) => b.valueUsd - a.valueUsd);

    const totalUsd = items.reduce((s, r) => s + r.valueUsd, 0);
    const totalDisplay = convert(totalUsd, currency, usdBrl) ?? 0;
    const totalBrl = usdBrl ? totalUsd * usdBrl : 0;
    return { items, totalUsd, totalDisplay, totalBrl };
  }, [portfolio.holdings, coins, currency, usdBrl]);

  const fmtTotal = (v: number) =>
    v === 0 ? (currency === 'BRL' ? 'R$ 0,00' : 'US$ 0.00') : formatPrice(v, currency);
  const investedDisplay =
    currency === 'BRL' ? portfolio.investedBrl : usdBrl && usdBrl > 0 ? portfolio.investedBrl / usdBrl : 0;
  const pnlDisplay = rows.totalDisplay - investedDisplay;
  const pnlPct = investedDisplay > 0 ? (pnlDisplay / investedDisplay) * 100 : null;

  const handleInvestedChange = (raw: string) => {
    setInvestedInput(raw);
    const n = Number(raw.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) {
      onSetInvestedBrl(0);
      return;
    }
    const brlValue = currency === 'BRL' ? n : usdBrl && usdBrl > 0 ? n * usdBrl : 0;
    onSetInvestedBrl(brlValue);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amountInput.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) {
      setAmountError('Informe uma quantidade maior que zero.');
      return;
    }
    setAmountError(null);
    onUpsertHolding(symbol, amount);
    setAmountInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Minha Carteira"
    >
      <div ref={dialogRef} className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-card shadow-2xl sm:rounded-2xl">
        <header className="flex items-center gap-2.5 border-b border-line/70 px-4 py-3 sm:px-5">
          <Wallet size={18} className="text-accent" />
          <div className="flex-1">
            <h2 className="text-sm font-semibold">Minha Carteira</h2>
            <p className="text-[11px] text-muted">Saldo ao vivo · salvo apenas neste navegador</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-muted hover:bg-card-hover hover:text-text"
          >
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Resumo unificado com divisórias finas */}
          <div className="grid grid-cols-1 divide-y divide-line/60 rounded-xl border border-line/80 bg-bg/40 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <p className="text-[11px] text-muted">Valor atual</p>
              <p className="mt-1 text-lg font-bold text-text tabular">
                {fmtTotal(rows.totalDisplay)}
              </p>
            </div>

            <div className="p-3.5">
              <label className="block text-[11px] text-muted">
                Total investido ({currency === 'BRL' ? 'R$ do bolso' : 'US$ do bolso'})
                <span className="mt-1 flex items-center rounded-md border border-line bg-card px-2.5 py-1 focus-within:border-accent">
                  <span className="mr-2 text-xs text-muted">{currency === 'BRL' ? 'R$' : 'US$'}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={investedInput}
                    onChange={(e) => handleInvestedChange(e.target.value)}
                    placeholder={currency === 'BRL' ? 'Ex.: 35,00' : 'Ex.: 6.20'}
                    className="w-full bg-transparent text-sm font-semibold text-text outline-none placeholder:text-muted/60"
                  />
                </span>
              </label>
            </div>

            <div className="p-3.5">
              <p className="text-[11px] text-muted">Resultado no papel</p>
              {portfolio.investedBrl > 0 ? (
                <p className={`mt-1 text-lg font-bold tabular ${pnlDisplay >= 0 ? 'text-up' : 'text-down'}`}>
                  {pnlDisplay >= 0 ? '+' : ''}
                  {formatPrice(pnlDisplay, currency)}
                  {pnlPct != null && (
                    <span className="ml-1.5 text-xs font-semibold">
                      ({pnlPct >= 0 ? '+' : ''}
                      {pnlPct.toFixed(1).replace('.', ',')}%)
                    </span>
                  )}
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted">Informe quanto investiu</p>
              )}
            </div>
          </div>

          {/* Barra de alocação */}
          {rows.items.length > 0 && rows.totalUsd > 0 && (
            <div className="border-b border-line/60 pb-3.5">
              <p className="mb-2 text-[11px] font-medium text-muted">Distribuição da carteira</p>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-line">
                {rows.items.map((r, i) => {
                  const pct = (r.valueUsd / rows.totalUsd) * 100;
                  return (
                    <div
                      key={r.symbol}
                      style={{ width: `${pct}%`, backgroundColor: ALLOC_COLORS[i % ALLOC_COLORS.length] }}
                      title={`${r.coin?.base ?? r.symbol}: ${pct.toFixed(1)}%`}
                    />
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
                {rows.items.map((r, i) => {
                  const pct = (r.valueUsd / rows.totalUsd) * 100;
                  return (
                    <span key={r.symbol} className="flex items-center gap-1.5 text-muted">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: ALLOC_COLORS[i % ALLOC_COLORS.length] }}
                      />
                      <strong className="text-text">{r.coin?.base ?? r.symbol}</strong> {pct.toFixed(1).replace('.', ',')}%
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lista de ativos */}
          {rows.items.length > 0 ? (
            <div className="divide-y divide-line/60 overflow-hidden rounded-xl border border-line">
              {rows.items.map((r) => (
                <div key={r.symbol} className="flex flex-wrap items-center justify-between gap-3 bg-bg/30 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    {r.coin && <CoinIcon image={r.coin.image} base={r.coin.base} size={28} />}
                    <div>
                      <p className="text-sm font-semibold text-text">
                        {r.coin?.name ?? r.symbol}{' '}
                        <span className="text-xs font-normal text-muted">{r.coin?.base}</span>
                      </p>
                      <p className="tabular text-[11px] text-muted">Qtd: {r.amount}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="tabular text-sm font-bold text-text">{formatPrice(r.valueDisplay, currency)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectCoin(r.symbol);
                      }}
                      title="Abrir gráfico"
                      className="rounded-lg border border-line px-2 py-1 text-[11px] text-muted hover:border-accent/50 hover:text-accent"
                    >
                      <LineChart size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveHolding(r.symbol)}
                      title="Remover da carteira"
                      className="rounded-lg p-1.5 text-muted hover:bg-down/10 hover:text-down"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-line p-5 text-center text-xs text-muted">
              Nenhuma moeda cadastrada ainda. Use o formulário abaixo para adicionar suas quantidades (ex.: 0,00006817 BTC).
            </div>
          )}

          {/* Formulário adicionar/atualizar */}
          <form onSubmit={handleAdd} className="space-y-2 rounded-xl border border-line bg-bg/40 p-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[130px] flex-1 text-[11px] text-muted">
                Moeda
                <select
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-medium text-text outline-none focus:border-accent"
                >
                  {coins.map((c) => (
                    <option key={c.symbol} value={c.symbol}>
                      {c.base} — {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="min-w-[150px] flex-1 text-[11px] text-muted">
                Quantidade que você tem
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    if (amountError) setAmountError(null);
                  }}
                  placeholder="Ex.: 0,00006817"
                  className="mt-1 w-full rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs text-text outline-none focus:border-accent placeholder:text-muted/60"
                />
              </label>

              <button
                type="submit"
                className="flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-bg transition-opacity hover:opacity-90"
              >
                <Plus size={14} /> Salvar moeda
              </button>
            </div>
            {amountError && <p className="text-xs text-down">{amountError}</p>}
          </form>
        </div>
      </div>
    </div>
  );
}
