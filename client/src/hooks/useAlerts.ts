import { useCallback, useEffect, useRef, useState } from 'react';
import type { PriceAlert, Ticker } from '../types';

const STORAGE_KEY = 'criptoradar:alerts';

export interface FiredAlert {
  alert: PriceAlert;
  price: number;
}

function load(): PriceAlert[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PriceAlert[]) : [];
  } catch {
    return [];
  }
}

function save(alerts: PriceAlert[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(alerts));
  } catch {
    // armazenamento bloqueado: alertas valem só nesta sessão
  }
}

/**
 * Alertas de preço guardados no navegador. A checagem roda a cada frame de preços
 * (até ~12x por segundo) usando os tickers ao vivo.
 */
export function useAlerts(tickers: Record<string, Ticker>) {
  const [alerts, setAlerts] = useState<PriceAlert[]>(load);
  const [fired, setFired] = useState<FiredAlert[]>([]);
  const alertsRef = useRef(alerts);
  alertsRef.current = alerts;

  const update = useCallback((next: PriceAlert[]) => {
    setAlerts(next);
    save(next);
  }, []);

  const addAlert = useCallback(
    (input: Omit<PriceAlert, 'id' | 'createdAt' | 'triggeredAt'>) => {
      const alert: PriceAlert = {
        ...input,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: Date.now(),
        triggeredAt: null,
      };
      update([alert, ...alertsRef.current]);
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => undefined);
      }
    },
    [update],
  );

  const removeAlert = useCallback((id: string) => update(alertsRef.current.filter((a) => a.id !== id)), [update]);

  const dismissFired = useCallback((id: string) => setFired((f) => f.filter((x) => x.alert.id !== id)), []);

  useEffect(() => {
    const pending = alertsRef.current.filter((a) => a.triggeredAt == null);
    if (pending.length === 0) return;
    const hits: FiredAlert[] = [];
    for (const a of pending) {
      const t = tickers[a.symbol];
      if (!t || t.price <= 0) continue;
      const hit = a.condition === 'above' ? t.price >= a.price : t.price <= a.price;
      if (hit) hits.push({ alert: { ...a, triggeredAt: Date.now() }, price: t.price });
    }
    if (hits.length === 0) return;

    const hitIds = new Set(hits.map((h) => h.alert.id));
    update(alertsRef.current.map((a) => (hitIds.has(a.id) ? { ...a, triggeredAt: Date.now() } : a)));
    setFired((f) => [...hits, ...f].slice(0, 5));

    if ('Notification' in window && Notification.permission === 'granted') {
      for (const h of hits) {
        const dir = h.alert.condition === 'above' ? 'subiu acima de' : 'caiu abaixo de';
        new Notification(`CriptoRadar: ${h.alert.base} ${dir} US$ ${h.alert.price}`, {
          body: `Preço agora: US$ ${h.price}`,
          tag: h.alert.id,
        });
      }
    }
  }, [tickers, update]);

  return { alerts, fired, addAlert, removeAlert, dismissFired };
}
