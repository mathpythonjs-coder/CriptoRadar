import { BellRing, X } from 'lucide-react';
import { useEffect } from 'react';
import type { FiredAlert } from '../hooks/useAlerts';
import { formatPrice } from '../lib/format';

interface AlertToastsProps {
  fired: FiredAlert[];
  onDismiss: (id: string) => void;
}

const AUTO_CLOSE_MS = 15_000;

export function AlertToasts({ fired, onDismiss }: AlertToastsProps) {
  useEffect(() => {
    if (fired.length === 0) return;
    const timers = fired.map((f) => window.setTimeout(() => onDismiss(f.alert.id), AUTO_CLOSE_MS));
    return () => timers.forEach(window.clearTimeout);
  }, [fired, onDismiss]);

  if (fired.length === 0) return null;

  return (
    <div className="fixed bottom-12 right-4 z-[60] flex w-80 flex-col gap-2" aria-live="assertive">
      {fired.map(({ alert, price }) => (
        <div key={alert.id} className="flex items-start gap-3 rounded-xl border border-accent/40 bg-card p-3 shadow-2xl shadow-black/50">
          <BellRing size={18} className="mt-0.5 shrink-0 text-accent" />
          <div className="flex-1 text-sm">
            <p className="font-semibold">
              {alert.base} {alert.condition === 'above' ? 'subiu acima de' : 'caiu abaixo de'} {formatPrice(alert.price, 'USD')}
            </p>
            <p className="tabular text-xs text-muted">Preço agora: {formatPrice(price, 'USD')}</p>
          </div>
          <button type="button" onClick={() => onDismiss(alert.id)} aria-label="Fechar aviso" className="rounded p-1 text-muted hover:text-text">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
