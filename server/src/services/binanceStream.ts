import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import type { KlineInterval } from '../config.js';
import { fetchJson } from '../lib/http.js';
import { RollingHour } from '../lib/rollingHour.js';
import type { Candle, StreamStatus, Ticker } from '../types.js';

interface RawTrade {
  e: 'trade';
  E: number; // horário do evento
  s: string;
  p: string;
  q: string;
  T: number; // horário do negócio
}

interface RawTicker {
  e: '24hrTicker';
  E: number;
  s: string;
  o: string;
  h: string;
  l: string;
  c: string;
  v: string;
  q: string;
}

interface RawKline {
  e: 'kline';
  E: number;
  s: string;
  k: { t: number; i: string; o: string; c: string; h: string; l: string; v: string; x: boolean };
}

interface CombinedMessage {
  stream: string;
  data: RawTrade | RawTicker | RawKline;
}

export interface KlineEvent {
  symbol: string;
  interval: KlineInterval;
  candle: Candle;
  eventTime: number;
}

/** Estado interno de cada par (mutável; o hub copia na hora de enviar) */
interface SymbolState {
  ticker: Ticker;
  priceTime: number;
  hour: RollingHour;
}

const STALE_AFTER_MS = 15_000; // com @trade chegam mensagens o tempo todo
const WATCHDOG_EVERY_MS = 5_000;
const PING_EVERY_MS = 15_000;
const PONG_TIMEOUT_MS = 10_000;
const CONTROL_EVERY_MS = 250; // Binance: máx. 5 mensagens de controle/s
const MAX_BACKOFF_MS = 30_000;
const CLOCK_SYNC_EVERY_MS = 10 * 60_000;
const HOUR_RESEED_EVERY_MS = 15 * 60_000;
const SUBSCRIBE_CHUNK = 100;

const klineStreamName = (symbol: string, interval: KlineInterval) => `${symbol.toLowerCase()}@kline_${interval}`;

function isCombined(msg: unknown): msg is CombinedMessage {
  return typeof msg === 'object' && msg !== null && 'stream' in msg && 'data' in msg;
}

function emptyTicker(symbol: string): Ticker {
  return {
    symbol,
    price: 0,
    open: 0,
    high: 0,
    low: 0,
    change: 0,
    changePercent: 0,
    change1h: null,
    volume: 0,
    quoteVolume: 0,
    eventTime: 0,
    tradeTime: 0,
  };
}

/**
 * Conexão única e combinada com a Binance:
 *  - <par>@trade   → cada negócio executado (preço sub-segundo)
 *  - <par>@ticker  → 24h %, volume, máxima e mínima
 *  - usdtbrl@trade → dólar em reais ao vivo
 * Mais: 1h % real (janela móvel de 60 min), latência medida, ping/pong e reconexão exponencial.
 */
export class BinanceStream extends EventEmitter {
  status: StreamStatus = 'connecting';

  private readonly state = new Map<string, SymbolState>();
  private readonly streams: string[];
  private readonly klineRefs = new Map<string, number>();
  private ws: WebSocket | null = null;
  private controlQueue: { method: 'SUBSCRIBE' | 'UNSUBSCRIBE'; params: string[] }[] = [];
  private timers: NodeJS.Timeout[] = [];
  private watchdogTimer: NodeJS.Timeout | null = null;
  private pingTimer: NodeJS.Timeout | null = null;
  private pongDeadline: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private attempts = 0;
  private lastMessageAt = 0;
  private nextId = 1;
  private stopped = false;
  private seeding = false;
  /** Diferença entre o relógio da Binance e o deste servidor */
  private clockOffsetMs = 0;
  /** Média móvel do atraso Binance → servidor */
  private latencyEma: number | null = null;
  /** Só mede latência depois de comparar o relógio local com o da Binance */
  private clockSynced = false;
  /** Ida e volta do ping com a Binance */
  pingRttMs: number | null = null;

  constructor(
    private readonly wsBase: string,
    private readonly restBase: string,
    private readonly symbols: string[],
    private readonly fxSymbol: string,
  ) {
    super();
    for (const s of symbols) this.state.set(s, { ticker: emptyTicker(s), priceTime: 0, hour: new RollingHour() });
    this.streams = symbols.flatMap((s) => [`${s.toLowerCase()}@trade`, `${s.toLowerCase()}@ticker`]);
  }

  get latencyMs(): number | null {
    return this.latencyEma == null ? null : Math.max(0, Math.round(this.latencyEma));
  }

  /** Cópia dos tickers com preço válido */
  getTicker(symbol: string): Ticker | undefined {
    const st = this.state.get(symbol);
    if (!st || st.ticker.price <= 0) return undefined;
    // Moedas só aparecem depois de ter as estatísticas de 24h (evita 0% e volume 0 no primeiro instante)
    if (symbol !== this.fxSymbol && st.ticker.open <= 0) return undefined;
    return { ...st.ticker };
  }

  allTickers(): Ticker[] {
    return [...this.state.keys()].map((s) => this.getTicker(s)).filter((t): t is Ticker => !!t);
  }

  start(): void {
    this.stopped = false;
    this.connect();
    this.syncClock();
    this.seed24h();
    this.seedHour();
    this.timers.push(
      setInterval(() => this.flushControl(), CONTROL_EVERY_MS),
      setInterval(() => this.syncClock(), CLOCK_SYNC_EVERY_MS),
      setInterval(() => this.seedHour(), HOUR_RESEED_EVERY_MS),
    );
  }

  stop(): void {
    this.stopped = true;
    this.timers.forEach(clearInterval);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.stopHeartbeat();
    this.ws?.close();
  }

  subscribeKline(symbol: string, interval: KlineInterval): void {
    const stream = klineStreamName(symbol, interval);
    const count = this.klineRefs.get(stream) ?? 0;
    this.klineRefs.set(stream, count + 1);
    if (count === 0) this.controlQueue.push({ method: 'SUBSCRIBE', params: [stream] });
  }

  unsubscribeKline(symbol: string, interval: KlineInterval): void {
    const stream = klineStreamName(symbol, interval);
    const count = this.klineRefs.get(stream);
    if (!count) return;
    if (count <= 1) {
      this.klineRefs.delete(stream);
      this.controlQueue.push({ method: 'UNSUBSCRIBE', params: [stream] });
    } else {
      this.klineRefs.set(stream, count - 1);
    }
  }

  // ---------- conexão ----------

  private connect(): void {
    this.setStatus('connecting');
    const ws = new WebSocket(`${this.wsBase}/stream?streams=${this.streams.join('/')}`);
    this.ws = ws;

    ws.on('open', () => {
      this.attempts = 0;
      this.lastMessageAt = Date.now();
      this.setStatus('connected');
      console.log(`[binance] conectado (${this.streams.length} streams: trade + ticker)`);

      this.controlQueue = [];
      const active = [...this.klineRefs.keys()];
      for (let i = 0; i < active.length; i += SUBSCRIBE_CHUNK) {
        this.controlQueue.push({ method: 'SUBSCRIBE', params: active.slice(i, i + SUBSCRIBE_CHUNK) });
      }
      this.startHeartbeat(ws);
      this.seedHour(); // preenche o buraco do período desconectado
    });

    ws.on('message', (raw) => {
      this.lastMessageAt = Date.now();
      this.handleMessage(raw.toString());
    });

    ws.on('ping', () => {
      this.lastMessageAt = Date.now();
    });

    ws.on('pong', (data) => {
      const sentAt = Number(data.toString());
      if (Number.isFinite(sentAt)) this.pingRttMs = Date.now() - sentAt;
      if (this.pongDeadline) clearTimeout(this.pongDeadline);
      this.pongDeadline = null;
    });

    ws.on('error', (err) => console.error('[binance] erro na conexão:', err.message));

    ws.on('close', (code) => {
      this.stopHeartbeat();
      if (this.ws === ws) this.ws = null;
      this.setStatus('disconnected');
      if (!this.stopped) {
        console.warn(`[binance] conexão fechada (código ${code})`);
        this.scheduleReconnect();
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** this.attempts) + Math.floor(Math.random() * 500);
    this.attempts += 1;
    console.log(`[binance] reconectando em ${(delay / 1000).toFixed(1)}s (tentativa ${this.attempts})`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  /** Watchdog (sem dados = travou) + ping próprio com prazo para o pong */
  private startHeartbeat(ws: WebSocket): void {
    this.stopHeartbeat();
    this.watchdogTimer = setInterval(() => {
      if (Date.now() - this.lastMessageAt > STALE_AFTER_MS) {
        console.warn('[binance] sem dados há 15s, forçando reconexão');
        ws.terminate();
      }
    }, WATCHDOG_EVERY_MS);

    this.pingTimer = setInterval(() => {
      if (ws.readyState !== WebSocket.OPEN) return;
      ws.ping(String(Date.now()));
      if (this.pongDeadline) clearTimeout(this.pongDeadline);
      this.pongDeadline = setTimeout(() => {
        console.warn('[binance] pong não chegou, forçando reconexão');
        ws.terminate();
      }, PONG_TIMEOUT_MS);
    }, PING_EVERY_MS);
  }

  private stopHeartbeat(): void {
    if (this.watchdogTimer) clearInterval(this.watchdogTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.pongDeadline) clearTimeout(this.pongDeadline);
    this.watchdogTimer = this.pingTimer = this.pongDeadline = null;
  }

  private flushControl(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const next = this.controlQueue.shift();
    if (next) this.ws.send(JSON.stringify({ method: next.method, params: next.params, id: this.nextId++ }));
  }

  // ---------- dados auxiliares (REST) ----------

  private async syncClock(): Promise<void> {
    try {
      const t0 = Date.now();
      const { serverTime } = await fetchJson<{ serverTime: number }>(`${this.restBase}/api/v3/time`, {}, 5000);
      const t1 = Date.now();
      this.clockOffsetMs = serverTime - (t0 + t1) / 2;
      this.clockSynced = true;
    } catch (err) {
      console.warn('[binance] falha ao sincronizar relógio:', (err as Error).message);
    }
  }

  /** Carga inicial via REST: preço e estatísticas de 24h de todos os pares em uma chamada */
  private async seed24h(): Promise<void> {
    try {
      const symbols = encodeURIComponent(JSON.stringify(this.symbols));
      const rows = await fetchJson<
        { symbol: string; lastPrice: string; openPrice: string; highPrice: string; lowPrice: string; volume: string; quoteVolume: string; closeTime: number }[]
      >(`${this.restBase}/api/v3/ticker/24hr?symbols=${symbols}`, {}, 8000);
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
        this.recompute(st);
        this.emit('update', r.symbol);
      }
    } catch (err) {
      console.warn('[binance] falha na carga inicial de 24h:', (err as Error).message);
    }
  }

  /** Busca os últimos 61 candles de 1m de cada moeda para a janela de 60 min */
  private async seedHour(): Promise<void> {
    if (this.seeding) return;
    this.seeding = true;
    try {
      const coins = this.symbols.filter((s) => s !== this.fxSymbol);
      await Promise.allSettled(
        coins.map(async (symbol) => {
          const raw = await fetchJson<[number, string, string, string, string][]>(
            `${this.restBase}/api/v3/klines?symbol=${symbol}&interval=1m&limit=61`,
            {},
            8000,
          );
          const st = this.state.get(symbol)!;
          st.hour.seed(raw.map((k) => ({ openTime: k[0], close: Number(k[4]) })));
          if (st.ticker.price > 0) {
            st.ticker.change1h = st.hour.change(st.priceTime || Date.now() + this.clockOffsetMs, st.ticker.price);
            this.emit('update', symbol);
          }
        }),
      );
    } catch (err) {
      console.warn('[binance] falha ao carregar janela de 1h:', (err as Error).message);
    } finally {
      this.seeding = false;
    }
  }

  // ---------- processamento ----------

  private handleMessage(text: string): void {
    let msg: unknown;
    try {
      msg = JSON.parse(text);
    } catch {
      return;
    }
    if (!isCombined(msg)) return; // respostas de SUBSCRIBE/UNSUBSCRIBE

    const data = msg.data;
    switch (data.e) {
      case 'trade':
        this.handleTrade(data);
        break;
      case '24hrTicker':
        this.handleTicker(data);
        break;
      case 'kline':
        this.handleKline(data);
        break;
    }
  }

  private handleTrade(d: RawTrade): void {
    const st = this.state.get(d.s);
    if (!st) return;

    const lag = Date.now() + this.clockOffsetMs - d.E;
    if (this.clockSynced && lag > -1000 && lag < 60_000) this.latencyEma = this.latencyEma == null ? lag : this.latencyEma * 0.9 + lag * 0.1;

    if (d.T < st.priceTime) return; // negócio fora de ordem
    const price = Number(d.p);
    const t = st.ticker;
    t.price = price;
    t.tradeTime = d.T;
    t.eventTime = d.E;
    st.priceTime = d.T;
    if (t.high && price > t.high) t.high = price;
    if (t.low && price < t.low) t.low = price;
    this.recompute(st);

    if (d.s !== this.fxSymbol) {
      st.hour.record(d.T, price);
      t.change1h = st.hour.change(d.T, price);
    }
    this.emit('update', d.s);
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
    // O @ticker só define o preço se for mais novo que o último @trade
    if (d.E > st.priceTime) {
      t.price = Number(d.c);
      st.priceTime = d.E;
      t.eventTime = d.E;
    }
    if (t.price > t.high) t.high = t.price;
    if (t.low && t.price < t.low) t.low = t.price;
    this.recompute(st);
    if (d.s !== this.fxSymbol) t.change1h = st.hour.change(st.priceTime, t.price);
    this.emit('update', d.s);
  }

  private handleKline(d: RawKline): void {
    const event: KlineEvent = {
      symbol: d.s,
      interval: d.k.i as KlineInterval,
      eventTime: d.E,
      candle: {
        time: Math.floor(d.k.t / 1000),
        open: Number(d.k.o),
        high: Number(d.k.h),
        low: Number(d.k.l),
        close: Number(d.k.c),
        volume: Number(d.k.v),
        closed: d.k.x,
      },
    };
    this.emit('kline', event);
  }

  /** 24h % sempre coerente com o preço ao vivo: (preço - abertura 24h) / abertura 24h */
  private recompute(st: SymbolState): void {
    const t = st.ticker;
    if (t.open > 0 && t.price > 0) {
      t.change = t.price - t.open;
      t.changePercent = (t.change / t.open) * 100;
    }
  }

  private setStatus(status: StreamStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.emit('status', status);
  }
}
