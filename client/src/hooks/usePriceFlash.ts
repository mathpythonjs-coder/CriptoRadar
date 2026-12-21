import { useEffect, useRef, useState } from 'react';

export type FlashDirection = 'up' | 'down' | null;

/**
 * Compara o valor novo com o anterior e devolve a direção do flash.
 * O "key" muda a cada atualização para reiniciar a animação CSS.
 */
export function usePriceFlash(value: number | null | undefined) {
  const previous = useRef(value);
  const [flash, setFlash] = useState<{ direction: FlashDirection; key: number }>({ direction: null, key: 0 });

  useEffect(() => {
    const prev = previous.current;
    previous.current = value;
    if (prev == null || value == null || prev === value) return;
    setFlash((f) => ({ direction: value > prev ? 'up' : 'down', key: f.key + 1 }));
  }, [value]);

  return flash;
}
