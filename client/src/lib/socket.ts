import type { ClientMessage, Interval, ServerMessage } from '../types';
import { DirectBinanceSocket } from './directSocket';

export type SocketStatus = 'connecting' | 'open' | 'closed';

type MessageListener = (msg: ServerMessage) => void;
type StatusListener = (status: SocketStatus) => void;

const MAX_BACKOFF_MS = 15_000;
const PING_EVERY_MS = 5_000;
/** Sem nenhuma mensagem do servidor por esse tempo = conexão travada */
const STALE_AFTER_MS = 12_000;

export interface LiveSocket {
  status: SocketStatus;
  /** Ida e volta navegador ↔ servidor (ms) */
  rttMs: number | null;
  connect(): void;
  onMessage(listener: MessageListener): () => void;
  onStatus(listener: StatusListener): () => void;
  subscribeKline(symbol: string, interval: Interval): void;
  unsubscribeKline(symbol: string, interval: Interval): void;
}

/** Conexão com o NOSSO servidor Node (modo VPS/local) */
class MarketSocket implements LiveSocket {
  status: SocketStatus = 'closed';
  rttMs: number | null = null;

  private ws: WebSocket | null = null;
  private messageListeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();
  private klineRefs = new Map<string, number>();
  private attempts = 0;
  private reconnectTimer: number | undefined;
  private lastMessageAt = 0;
  private started = false;

  connect(): void {
    if (this.started) return;
    this.started = true;
    this.open();

    // Ping de aplicação (mede latência) + watchdog contra conexão "zumbi"
    window.setInterval(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) return;
      if (Date.now() - this.lastMessageAt > STALE_AFTER_MS) {
        this.ws.close();
        return;
      }
      this.send({ type: 'ping', t: performance.now() });
    }, PING_EVERY_MS);

    // Ao voltar para a aba ou a rede voltar, reconecta na hora (sem esperar o backoff)
    const reconnectNow = () => {
      if (this.ws || document.visibilityState === 'hidden') return;
      window.clearTimeout(this.reconnectTimer);
      this.attempts = 0;
      this.open();
    };
    window.addEventListener('online', reconnectNow);
    document.addEventListener('visibilitychange', reconnectNow);
  }

  onMessage(listener: MessageListener): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  subscribeKline(symbol: string, interval: Interval): void {
    const key = `${symbol}|${interval}`;
    const count = this.klineRefs.get(key) ?? 0;
    this.klineRefs.set(key, count + 1);
    if (count === 0) this.send({ type: 'subscribe_kline', symbol, interval });
  }

  unsubscribeKline(symbol: string, interval: Interval): void {
    const key = `${symbol}|${interval}`;
    const count = this.klineRefs.get(key);
    if (!count) return;
    if (count <= 1) {
      this.klineRefs.delete(key);
      this.send({ type: 'unsubscribe_kline', symbol, interval });
    } else {
      this.klineRefs.set(key, count - 1);
    }
  }

  private url(): string {
    if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL;
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    return `${protocol}://${window.location.host}/ws`;
  }

  private open(): void {
    this.setStatus('connecting');
    const ws = new WebSocket(this.url());
    this.ws = ws;

    ws.onopen = () => {
      this.attempts = 0;
      this.lastMessageAt = Date.now();
      this.setStatus('open');
      this.send({ type: 'ping', t: performance.now() });
      for (const key of this.klineRefs.keys()) {
        const [symbol, interval] = key.split('|');
        this.send({ type: 'subscribe_kline', symbol, interval: interval as Interval });
      }
    };

    ws.onmessage = (event) => {
      this.lastMessageAt = Date.now();
      let msg: ServerMessage;
      try {
        msg = JSON.parse(event.data as string) as ServerMessage;
      } catch {
        return;
      }
      if (msg.type === 'pong') {
        const rtt = performance.now() - msg.t;
        this.rttMs = this.rttMs == null ? rtt : this.rttMs * 0.7 + rtt * 0.3;
        return;
      }
      this.messageListeners.forEach((listener) => listener(msg));
    };

    ws.onerror = () => ws.close();

    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.setStatus('closed');
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    window.clearTimeout(this.reconnectTimer);
    const delay = Math.min(MAX_BACKOFF_MS, 500 * 2 ** this.attempts) + Math.random() * 300;
    this.attempts += 1;
    this.reconnectTimer = window.setTimeout(() => this.open(), delay);
  }

  private send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private setStatus(status: SocketStatus): void {
    this.status = status;
    this.statusListeners.forEach((listener) => listener(status));
  }
}

/** Na Vercel (VITE_DIRECT_BINANCE=1) o navegador fala direto com a Binance; no servidor Node, usa o nosso WebSocket. */
export const DIRECT_MODE = import.meta.env.VITE_DIRECT_BINANCE === '1';

export const marketSocket: LiveSocket = DIRECT_MODE ? new DirectBinanceSocket() : new MarketSocket();
