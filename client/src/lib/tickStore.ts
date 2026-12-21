import type { Ticker } from '../types';

export interface TickSnapshot {
  tickers: Record<string, Ticker>;
  usdBrl: number | null;
  /** Latência estimada (ms) do negócio na Binance até chegar aqui */
  latencyMs: number | null;
  /** Horário local (ms) da última atualização recebida */
  lastUpdate: number | null;
}

/** Intervalo mínimo entre desenhos: ~12 FPS. Rápido para o olho, leve para o React. */
const FRAME_MS = 80;

/**
 * Buffer de ticks FORA do React.
 * - Cada mensagem do WebSocket só grava num Map (custo quase zero, sem setState).
 * - Um loop com requestAnimationFrame publica um snapshot novo no máximo a cada 80 ms.
 * - Pares que não mudaram mantêm a mesma referência, então React.memo pula essas linhas.
 * - Em aba escondida o rAF pausa sozinho; ao voltar, desenha o estado mais recente na hora.
 */
class TickStore {
  private live = new Map<string, Ticker>();
  private usdBrl: number | null = null;
  private latency: number | null = null;
  private lastUpdate: number | null = null;
  private dirty = false;
  private rafId = 0;
  private lastFlush = 0;
  private listeners = new Set<() => void>();
  private snapshot: TickSnapshot = { tickers: {}, usdBrl: null, latencyMs: null, lastUpdate: null };

  ingest(tickers: Ticker[]): void {
    if (tickers.length === 0) return;
    for (const t of tickers) this.live.set(t.symbol, t);
    this.lastUpdate = Date.now();
    this.markDirty();
  }

  reset(tickers: Ticker[]): void {
    this.live.clear();
    this.ingest(tickers);
    this.markDirty();
  }

  setUsdBrl(value: number | null): void {
    if (!value || value === this.usdBrl) return;
    this.usdBrl = value;
    this.lastUpdate = Date.now();
    this.markDirty();
  }

  setLatency(ms: number | null): void {
    if (ms == null || !Number.isFinite(ms) || ms < 0) return;
    this.latency = this.latency == null ? ms : this.latency * 0.85 + ms * 0.15;
  }

  /** Último ticker bruto (sem esperar o próximo frame) */
  getLive(symbol: string): Ticker | undefined {
    return this.live.get(symbol);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): TickSnapshot => this.snapshot;

  private markDirty(): void {
    this.dirty = true;
    if (!this.rafId) this.rafId = requestAnimationFrame(this.frame);
  }

  private frame = (now: number): void => {
    this.rafId = 0;
    if (!this.dirty) return;
    if (now - this.lastFlush < FRAME_MS) {
      this.rafId = requestAnimationFrame(this.frame);
      return;
    }
    this.lastFlush = now;
    this.dirty = false;
    this.flush();
  };

  private flush(): void {
    const tickers: Record<string, Ticker> = {};
    for (const [symbol, ticker] of this.live) tickers[symbol] = ticker;
    this.snapshot = {
      tickers,
      usdBrl: this.usdBrl,
      latencyMs: this.latency == null ? null : Math.round(this.latency),
      lastUpdate: this.lastUpdate,
    };
    this.listeners.forEach((l) => l());
  }
}

export const tickStore = new TickStore();
