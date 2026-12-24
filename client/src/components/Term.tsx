import { Info } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GLOSSARY, type GlossaryKey } from '../lib/glossary';
import { useLearnMode } from '../lib/learn';

const WIDTH = 290;

interface Position {
  top: number;
  left: number;
  above: boolean;
}

/**
 * Envolve um termo técnico. No modo "Aprenda Investindo", mostra um ícone ⓘ
 * e uma explicação simples ao passar o mouse (ou focar com o teclado).
 */
export function Term({ term, children, className = '' }: { term: GlossaryKey; children: ReactNode; className?: string }) {
  const enabled = useLearnMode();
  const ref = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();
  const [position, setPosition] = useState<Position | null>(null);

  useEffect(() => {
    if (!position) return;
    const hide = () => setPosition(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPosition(null);
    };
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
      window.removeEventListener('keydown', onKey);
    };
  }, [position]);

  if (!enabled) return <span className={className}>{children}</span>;

  const entry = GLOSSARY[term];

  const show = () => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - WIDTH / 2), window.innerWidth - WIDTH - 8);
    const above = rect.bottom + 180 > window.innerHeight;
    setPosition({ left, above, top: above ? rect.top - 8 : rect.bottom + 8 });
  };

  return (
    <span
      ref={ref}
      tabIndex={0}
      aria-describedby={position ? tooltipId : undefined}
      onMouseEnter={show}
      onMouseLeave={() => setPosition(null)}
      onFocus={show}
      onBlur={() => setPosition(null)}
      className={`inline-flex cursor-help items-center gap-1 outline-none ${className}`}
    >
      {children}
      <Info size={13} className="shrink-0 text-accent/80" aria-hidden />
      {position &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            style={{
              position: 'fixed',
              top: position.top,
              left: position.left,
              width: WIDTH,
              transform: position.above ? 'translateY(-100%)' : undefined,
            }}
            className="pointer-events-none z-[100] rounded-lg border border-line bg-[#14181d] p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-text shadow-2xl shadow-black/60"
          >
            <p className="mb-1 text-sm font-semibold text-accent">{entry.title}</p>
            <p className="text-text/90">{entry.text}</p>
            {'tip' in entry && entry.tip && (
              <p className="mt-2 border-t border-line pt-2 text-muted">
                <span className="font-semibold text-up">Dica:</span> {entry.tip}
              </p>
            )}
          </div>,
          document.body,
        )}
    </span>
  );
}
