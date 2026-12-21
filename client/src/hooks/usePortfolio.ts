import { useCallback, useEffect, useState } from 'react';

export interface PortfolioHolding {
  symbol: string;
  amount: number;
}

export interface PortfolioState {
  investedBrl: number;
  holdings: PortfolioHolding[];
}

const STORAGE_KEY = 'criptoradar:portfolio:v1';

const DEFAULT_STATE: PortfolioState = {
  investedBrl: 0,
  holdings: [],
};

function loadPortfolio(): PortfolioState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PortfolioState>;
    const investedBrl = typeof parsed.investedBrl === 'number' && parsed.investedBrl >= 0 ? parsed.investedBrl : 0;
    const holdings = Array.isArray(parsed.holdings)
      ? parsed.holdings.filter(
          (h): h is PortfolioHolding =>
            !!h && typeof h.symbol === 'string' && typeof h.amount === 'number' && Number.isFinite(h.amount) && h.amount > 0,
        )
      : [];
    return { investedBrl, holdings };
  } catch {
    return DEFAULT_STATE;
  }
}

export function usePortfolio() {
  const [portfolio, setPortfolio] = useState<PortfolioState>(loadPortfolio);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(portfolio));
    } catch {
      // ignore storage errors
    }
  }, [portfolio]);

  const setInvestedBrl = useCallback((value: number) => {
    const clean = Number.isFinite(value) && value >= 0 ? value : 0;
    setPortfolio((prev) => ({ ...prev, investedBrl: clean }));
  }, []);

  const upsertHolding = useCallback((symbol: string, amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0) {
      setPortfolio((prev) => ({
        ...prev,
        holdings: prev.holdings.filter((h) => h.symbol !== symbol),
      }));
      return;
    }
    setPortfolio((prev) => {
      const exists = prev.holdings.some((h) => h.symbol === symbol);
      const holdings = exists
        ? prev.holdings.map((h) => (h.symbol === symbol ? { symbol, amount } : h))
        : [...prev.holdings, { symbol, amount }];
      return { ...prev, holdings };
    });
  }, []);

  const removeHolding = useCallback((symbol: string) => {
    setPortfolio((prev) => ({
      ...prev,
      holdings: prev.holdings.filter((h) => h.symbol !== symbol),
    }));
  }, []);

  return { portfolio, setInvestedBrl, upsertHolding, removeHolding };
}
