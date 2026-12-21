import { useEffect, useState, useSyncExternalStore } from 'react';
import { marketSocket, type SocketStatus } from '../lib/socket';
import { tickStore } from '../lib/tickStore';
import type { StreamStatus } from '../types';

/**
 * Liga o WebSocket ao tickStore. As mensagens NUNCA chamam setState direto:
 * vão para o buffer, e o React lê um snapshot publicado no máximo a ~12 FPS.
 */
export function useLiveTickers() {
  const snapshot = useSyncExternalStore(tickStore.subscribe, tickStore.getSnapshot);
  const [binanceStatus, setBinanceStatus] = useState<StreamStatus>('connecting');
  const [socketStatus, setSocketStatus] = useState<SocketStatus>(marketSocket.status);

  useEffect(() => {
    marketSocket.connect();

    const offMessage = marketSocket.onMessage((msg) => {
      switch (msg.type) {
        case 'snapshot':
          tickStore.reset(msg.tickers);
          tickStore.setUsdBrl(msg.usdBrl);
          setBinanceStatus(msg.binance);
          break;
        case 'tickers':
          tickStore.ingest(msg.tickers);
          tickStore.setUsdBrl(msg.usdBrl);
          // Latência total = Binance → servidor + metade da ida e volta servidor → navegador
          if (msg.binanceLatency != null) {
            tickStore.setLatency(msg.binanceLatency + (marketSocket.rttMs ?? 0) / 2);
          }
          break;
        case 'status':
          setBinanceStatus(msg.binance);
          break;
        default:
          break;
      }
    });

    const offStatus = marketSocket.onStatus(setSocketStatus);
    setSocketStatus(marketSocket.status);

    return () => {
      offMessage();
      offStatus();
    };
  }, []);

  return {
    tickers: snapshot.tickers,
    usdBrl: snapshot.usdBrl,
    latencyMs: snapshot.latencyMs,
    lastUpdate: snapshot.lastUpdate,
    binanceStatus,
    socketStatus,
  };
}
