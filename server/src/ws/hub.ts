import type { Server } from 'node:http';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import { ALLOWED_SYMBOLS, FX_SYMBOL, isKlineInterval, type KlineInterval } from '../config.js';
import type { BinanceStream, KlineEvent } from '../services/binanceStream.js';
import type { ServerMessage, StreamStatus } from '../types.js';

/** 10 envios por segundo: só os pares que mudaram desde o último envio */
const BROADCAST_EVERY_MS = 100;
const HEARTBEAT_EVERY_MS = 30_000;
const MAX_KLINE_SUBS_PER_CLIENT = 4;
/** Cliente lento (fila > 512 KB) pula frames até esvaziar, em vez de acumular atraso */
const MAX_BUFFERED_BYTES = 512_000;

interface ClientState {
  alive: boolean;
  klines: Set<string>;
}

const klineKey = (symbol: string, interval: KlineInterval) => `${symbol}|${interval}`;

export function createHub(server: Server, stream: BinanceStream) {
  const wss = new WebSocketServer({ server, path: '/ws', perMessageDeflate: false });
  const clients = new Map<WebSocket, ClientState>();
  const dirty = new Set<string>();
  let fxDirty = false;

  const canSend = (ws: WebSocket) => ws.readyState === WebSocket.OPEN && ws.bufferedAmount < MAX_BUFFERED_BYTES;

  const send = (ws: WebSocket, msg: ServerMessage) => {
    if (canSend(ws)) ws.send(JSON.stringify(msg));
  };

  const broadcast = (msg: ServerMessage) => {
    const payload = JSON.stringify(msg);
    for (const ws of clients.keys()) if (canSend(ws)) ws.send(payload);
  };

  const usdBrl = () => stream.getTicker(FX_SYMBOL)?.price ?? null;

  stream.on('update', (symbol: string) => {
    if (symbol === FX_SYMBOL) fxDirty = true;
    else dirty.add(symbol);
  });

  const broadcastTimer = setInterval(() => {
    if (dirty.size === 0 && !fxDirty) return;
    if (clients.size === 0) {
      dirty.clear();
      fxDirty = false;
      return;
    }
    const tickers = [...dirty].map((s) => stream.getTicker(s)).filter((t) => t !== undefined);
    dirty.clear();
    fxDirty = false;
    broadcast({
      type: 'tickers',
      tickers,
      usdBrl: usdBrl(),
      serverTime: Date.now(),
      binanceLatency: stream.latencyMs,
    });
  }, BROADCAST_EVERY_MS);

  stream.on('kline', (event: KlineEvent) => {
    const key = klineKey(event.symbol, event.interval);
    const payload = JSON.stringify({ type: 'kline', ...event } satisfies ServerMessage);
    for (const [ws, state] of clients) {
      if (state.klines.has(key) && canSend(ws)) ws.send(payload);
    }
  });

  stream.on('status', (status: StreamStatus) => {
    broadcast({ type: 'status', binance: status });
  });

  function handleClientMessage(ws: WebSocket, state: ClientState, raw: RawData) {
    let msg: { type?: unknown; symbol?: unknown; interval?: unknown; t?: unknown };
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    // Ping de aplicação: o navegador mede a ida e volta até o servidor
    if (msg.type === 'ping') {
      if (typeof msg.t === 'number') send(ws, { type: 'pong', t: msg.t, serverTime: Date.now() });
      return;
    }

    if (msg.type !== 'subscribe_kline' && msg.type !== 'unsubscribe_kline') return;

    const symbol = typeof msg.symbol === 'string' ? msg.symbol.toUpperCase() : '';
    if (!ALLOWED_SYMBOLS.has(symbol) || !isKlineInterval(msg.interval)) {
      send(ws, { type: 'error', message: 'Símbolo ou tempo gráfico inválido.' });
      return;
    }
    const interval = msg.interval;
    const key = klineKey(symbol, interval);

    if (msg.type === 'subscribe_kline') {
      if (state.klines.has(key)) return;
      if (state.klines.size >= MAX_KLINE_SUBS_PER_CLIENT) {
        send(ws, { type: 'error', message: 'Limite de gráficos ao vivo por conexão atingido.' });
        return;
      }
      state.klines.add(key);
      stream.subscribeKline(symbol, interval);
    } else {
      if (!state.klines.delete(key)) return;
      stream.unsubscribeKline(symbol, interval);
    }
  }

  wss.on('connection', (ws, req) => {
    // Desliga o algoritmo de Nagle: cada frame sai na hora, sem esperar juntar bytes
    req.socket.setNoDelay(true);

    const state: ClientState = { alive: true, klines: new Set() };
    clients.set(ws, state);

    send(ws, {
      type: 'snapshot',
      tickers: stream.allTickers().filter((t) => t.symbol !== FX_SYMBOL),
      usdBrl: usdBrl(),
      binance: stream.status,
      serverTime: Date.now(),
      binanceLatency: stream.latencyMs,
    });

    ws.on('pong', () => {
      state.alive = true;
    });
    ws.on('message', (raw) => handleClientMessage(ws, state, raw));
    ws.on('error', (err) => console.warn('[ws] erro de cliente:', err.message));
    ws.on('close', () => {
      for (const key of state.klines) {
        const [symbol, interval] = key.split('|');
        stream.unsubscribeKline(symbol, interval as KlineInterval);
      }
      clients.delete(ws);
    });
  });

  const heartbeatTimer = setInterval(() => {
    for (const [ws, state] of clients) {
      if (!state.alive) {
        ws.terminate();
        continue;
      }
      state.alive = false;
      ws.ping();
    }
  }, HEARTBEAT_EVERY_MS);

  wss.on('close', () => {
    clearInterval(heartbeatTimer);
    clearInterval(broadcastTimer);
  });

  return {
    wss,
    clientCount: () => clients.size,
  };
}
