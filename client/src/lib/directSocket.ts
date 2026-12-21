import type { Candle, Interval, ServerMessage, Ticker } from '../types';
import { RollingHour } from './rollingHour';
import type { LiveSocket, SocketStatus } from './socket';

/**
 * Modo "direto" (deploy da Vercel, sem servidor WebSocket permanente):
 * o navegador assina @trade + @ticker na Binance e gera as MESMAS mensagens
 * que o servidor Node geraria. Cada negócio vira uma mensagem; o tickStore junta
 * tudo e desenha a ~12 FPS, então o React nunca recebe setState por tick.
 */

export const DIRECT_SYMBOLS = [
  'BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT', 'DOGEUSDT', 'TRXUSDT',
  'AVAXUSDT', 'LINKUSDT', 'DOTUSDT', 'LTCUSDT', 'SHIBUSDT', 'NEARUSDT', 'UNIUSDT',
];
const FX_SYMBOL = 'USDTBRL';
const ALL_SYMBOLS = [...DIRECT_SYMBOLS, FX_SYMBOL];

/** Se a principal falhar (bloqueio de rede/região), alterna para o endpoint só de dados */
const WS_BASES = ['wss://stream.binance.com:9443', 'wss://data-stream.binance.vision'];
const REST_BASES = ['https://api.binance.com', 'https://data-api.binance.vision'];

const STALE_AFTER_MS = 10_000; // com @trade chegam mensagens o tempo todo
const CONTROL_EVERY_MS = 250;
const MAX_BACKOFF_MS = 15_000;
const CLOCK_SYNC_EVERY_MS = 10 * 60_000;
const HOUR_RESEED_EVERY_MS = 15 * 60_000;

interface RawTrade { e: 'trade'; E: number; s: string; p: string; T: number }
interface RawTicker { e: '24hrTicker'; E: number; s: string; o: string; h: string; l: string; c: string; v: string; q: string }
interface RawKline { e: 'kline'; E: number; s: string; k: { t: number; i: string; o: string; c: string; h: string; l: string; v: string; x: boolean } }

interface SymbolState {
  ticker: Ticker;
  priceTime: number;
  hour: RollingHour;
}

async function restJson<T>(path: string): Promise<T> {
  let lastError: unknown;
  for (const base of REST_BASES) {
    try {
      const res = await fetch(`${base}${path}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Binance respondeu ${res.status}`);
      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Falha na API da Binance');
}

export class DirectBinanceSocket implements LiveSocket {
  status: SocketStatus = 'closed';
  rttMs: number | null = 0; // não há servidor no meio

  private ws: WebSocket | null = null;
  private messageListeners = new Set<(m: ServerMessage) => void>();
  private statusListeners = new Set<(s: SocketStatus) => void>();
  private klineRefs = new Map<string, number>();
  private state = new Map<string, SymbolState>();
  private controlQueue: { method: 'SUBSCRIBE' | 'UNSUBSCRIBE'; params: string[] }[] = [];
  private attempts = 0;
  private baseIndex = 0;
  private lastMessageAt = 0;
  private nextId = 1;
  private started = false;
  private seeding = false;
  private reconnectTimer: number | undefined;
  private clockOffsetMs = 0;
  private latencyEma: number | null = null;
  /** Só mede latência depois de comparar o relógio local com o da Binance */
  private clockSynced = false;

  constructor() {
    for (const s of ALL_SYMBOLS) {
      this.state.set(s, {
        ticker: {
          symbol: s, price: 0, open: 0, high: 0, low: 0, change: 0, changePercent: 0,
          change1h: null, volume: 0, quoteVolume: 0, eventTime: 0, tradeTime: 0,
        },
        priceTime: 0,
        hour: new RollingHour(),
      });
    }
  }

  connect(): void {
    if (this.started) return;
    this.started = true;
    this.open();
    this.syncClock();
    this.seed24h();
    this.seedHour();

    window.setInterval(() => this.flushControl(), CONTROL_EVERY_MS);
    window.setInterval(() => this.syncClock(), CLOCK_SYNC_EVERY_MS);
    window.setInterval(() => this.seedHour(), HOUR_RESEED_EVERY_MS);
    // Watchdog: o navegador responde sozinho os pings da Binance; se os dados pararem, reconecta
    window.setInterval(() => {
      if (this.ws && this.status === 'open' && Date.now() - this.lastMessageAt > STALE_AFTER_MS) this.ws.close();
    }, 3_000);

    const reconnectNow = () => {
      if (this.ws || document.visibilityState === 'hidden') return;
      window.clearTimeout(this.reconnectTimer);
      this.attempts = 0;
      this.open();
    };
    window.addEventListener('online', reconnectNow);
    document.addEventListener('visibilitychange', reconnectNow);
  }

  onMessage(listener: (m: ServerMessage) => void): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  onStatus(listener: (s: SocketStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  subscribeKline(symbol: string, interval: Interval): void {
    const stream = `${symbol.toLowerCase()}@kline_${interval}`;
    const count = this.klineRefs.get(stream) ?? 0;
    this.klineRefs.set(stream, count + 1);
    if (count === 0) this.controlQueue.push({ method: 'SUBSCRIBE', params: [stream] });
  }

  unsubscribeKline(symbol: string, interval: Interval): void {
    const stream = `${symbol.toLowerCase()}@kline_${interval}`;
    const count = this.klineRefs.get(stream);
    if (!count) return;
    if (count <= 1) {
      this.klineRefs.delete(stream);
      this.controlQueue.push({ method: 'UNSUBSCRIBE', params: [stream] });
    } else {
      this.klineRefs.set(stream, count - 1);
    }
  }

  private open(): void {
    this.setStatus('connecting');
    this.emit({ type: 'status', binance: 'connecting' });
    const streams = ALL_SYMBOLS.flatMap((s) => [`${s.toLowerCase()}@trade`, `${s.toLowerCase()}@ticker`]).join('/');
    const ws = new WebSocket(`${WS_BASES[this.baseIndex]}/stream?streams=${streams}`);
    this.ws = ws;

    ws.onopen = () => {
      this.attempts = 0;
      this.lastMessageAt = Date.now();
      this.setStatus('open');
      this.emit({ type: 'status', binance: 'connected' });
      this.controlQueue = [];
      const active = [...this.klineRefs.keys()];
      if (active.length) this.controlQueue.push({ method: 'SUBSCRIBE', params: active });
      this.seedHour();
    };

    ws.onmessage = (event) => {
      this.lastMessageAt = Date.now();
      let msg: { data?: RawTrade | RawTicker | RawKline };
      try {
        msg = JSON.parse(event.data as string);
      } catch {
        return;
      }
      const data = msg.data;
      if (!data) return;
      if (data.e === 'trade') this.handleTrade(data);
      else if (data.e === '24hrTicker') this.handleTicker(data);
      else if (data.e === 'kline') this.handleKline(data);
    };

    ws.onerror = () => ws.close();

    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.setStatus('closed');
      this.emit({ type: 'status', binance: 'disconnected' });
      if (this.attempts >= 1) this.baseIndex = (this.baseIndex + 1) % WS_BASES.length;
      const delay = Math.min(MAX_BACKOFF_MS, 500 * 2 ** this.attempts) + Math.random() * 300;
      this.attempts += 1;
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = window.setTimeout(() => this.open(), delay);
    };
  }

  private async syncClock(): Promise<void> {
    try {
      const t0 = Date.now();
      const { serverTime } = await restJson<{ serverTime: number }>('/api/v3/time');
      const t1 = Date.now();
      this.clockOffsetMs = serverTime - (t0 + t1) / 2;
      this.clockSynced = true;
    } catch {
      // sem sincronia, a latência fica aproximada pelo relógio local
    }
  }

  /** Carga inicial via REST (uma chamada): preços, 24h e USD/BRL antes do WebSocket entregar o primeiro dado */
  private async seed24h(): Promise<void> {
    try {
      const symbols = encodeURIComponent(JSON.stringify(ALL_SYMBOLS));
      const rows = await restJson<
        { symbol: string; lastPrice: string; openPrice: string; highPrice: string; lowPrice: string; volume: string; quoteVolume: string; closeTime: number }[]
      >(`/api/v3/ticker/24hr?symbols=${symbols}`);
      for (const r of rows) {
        const st = this.state.get(r.symbol);
        if (!st) continue;
        const t = st.ticker;
        if (t.open <= 0) {
          t.open = Number(r.openPrice);
          t.high = Number(r.highPrice);
          t.low = Number(r.lowPrice);
          t.volume = Number(r.volume);
          t.quoteVolume = Number(r.quoteVolume);
        }
        if (st.priceTime === 0) {
          t.price = Number(r.lastPrice);
          t.eventTime = r.closeTime;
        }
        this.recompute(t);
        this.publish(st);
      }
    } catch {
      // Sem REST: os dados chegam pelo WebSocket normalmente
    }
  }

  private async seedHour(): Promise<void> {
    if (this.seeding) return;
    this.seeding = true;
    try {
      await Promise.allSettled(
        DIRECT_SYMBOLS.map(async (symbol) => {
          const raw = await restJson<[number, string, string, string, string][]>(
            `/api/v3/klines?symbol=${symbol}&interval=1m&limit=61`,
          );
          const st = this.state.get(symbol)!;
          st.hour.seed(raw.map((k) => ({ openTime: k[0], close: Number(k[4]) })));
          if (st.ticker.price > 0) {
            st.ticker.change1h = st.hour.change(st.priceTime || Date.now() + this.clockOffsetMs, st.ticker.price);
            this.publish(st);
          }
        }),
      );
    } finally {
      this.seeding = false;
    }
  }

  private handleTrade(d: RawTrade): void {
    const st = this.state.get(d.s);
    if (!st) return;

    const lag = Date.now() + this.clockOffsetMs - d.E;
    if (this.clockSynced && lag > -1000 && lag < 60_000) this.latencyEma = this.latencyEma == null ? lag : this.latencyEma * 0.9 + lag * 0.1;

    if (d.T < st.priceTime) return;
    const price = Number(d.p);
    const t = st.ticker;
    t.price = price;
    t.tradeTime = d.T;
    t.eventTime = d.E;
    st.priceTime = d.T;
    if (t.high && price > t.high) t.high = price;
    if (t.low && price < t.low) t.low = price;
    this.recompute(t);
    if (d.s !== FX_SYMBOL) {
      st.hour.record(d.T, price);
      t.change1h = st.hour.change(d.T, price);
    }
    this.publish(st);
  }

  private handleTicker(d: RawTicker): void {
    const st = this.state.get(d.s);
    if (!st) return;
    const t = st.ticker;
    t.open = Number(d.o);
    t.high = Number(d.h);
    t.low = Number(d.l);
    t.volume = Number(d.v);
    t.quoteVolume = Number(d.q);
    if (d.E > st.priceTime) {
      t.price = Number(d.c);
      st.priceTime = d.E;
      t.eventTime = d.E;
    }
    if (t.price > t.high) t.high = t.price;
    if (t.low && t.price < t.low) t.low = t.price;
    this.recompute(t);
    if (d.s !== FX_SYMBOL) t.change1h = st.hour.change(st.priceTime, t.price);
    this.publish(st);
  }

  private handleKline(d: RawKline): void {
    const candle: Candle = {
      time: Math.floor(d.k.t / 1000),
      open: Number(d.k.o),
      high: Number(d.k.h),
      low: Number(d.k.l),
      close: Number(d.k.c),
      volume: Number(d.k.v),
      closed: d.k.x,
    };
    this.emit({ type: 'kline', symbol: d.s, interval: d.k.i as Interval, candle, eventTime: d.E });
  }

  private recompute(t: Ticker): void {
    if (t.open > 0 && t.price > 0) {
      t.change = t.price - t.open;
      t.changePercent = (t.change / t.open) * 100;
    }
  }

  /** Publica uma cópia imutável (nova referência = linha da tabela sabe que mudou) */
  private publish(st: SymbolState): void {
    if (st.ticker.price <= 0) return;
    // Moedas só aparecem com as estatísticas de 24h prontas (evita 0% e volume 0)
    if (st.ticker.symbol !== FX_SYMBOL && st.ticker.open <= 0) return;
    const latency = this.latencyEma == null ? null : Math.max(0, Math.round(this.latencyEma));
    if (st.ticker.symbol === FX_SYMBOL) {
      this.emit({ type: 'tickers', tickers: [], usdBrl: st.ticker.price, serverTime: Date.now(), binanceLatency: latency });
      return;
    }
    const usdBrl = this.state.get(FX_SYMBOL)!.ticker.price || null;
    this.emit({ type: 'tickers', tickers: [{ ...st.ticker }], usdBrl, serverTime: Date.now(), binanceLatency: latency });
  }

  private flushControl(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const next = this.controlQueue.shift();
    if (next) this.ws.send(JSON.stringify({ method: next.method, params: next.params, id: this.nextId++ }));
  }

  private emit(msg: ServerMessage): void {
    this.messageListeners.forEach((l) => l(msg));
  }

  private setStatus(status: SocketStatus): void {
    this.status = status;
    this.statusListeners.forEach((l) => l(status));
  }
}
