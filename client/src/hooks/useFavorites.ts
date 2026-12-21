import { useCallback, useState } from 'react';

const STORAGE_KEY = 'criptoradar:favorites';

function readStorage(): Set<string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : ['BTCUSDT', 'ETHUSDT']);
  } catch {
    return new Set(['BTCUSDT', 'ETHUSDT']);
  }
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<Set<string>>(readStorage);

  const toggleFavorite = useCallback((symbol: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(symbol)) next.delete(symbol);
      else next.add(symbol);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
      } catch {
        // Navegação privada ou armazenamento bloqueado: favoritos ficam só nesta sessão.
      }
      return next;
    });
  }, []);

  return { favorites, toggleFavorite };
}
