interface Entry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Cache em memória com tempo de vida (TTL).
 * - Requisições simultâneas para a mesma chave compartilham uma única busca externa.
 * - Se a fonte externa falhar, devolve o último valor válido (mesmo vencido).
 */
export class TTLCache {
  private store = new Map<string, Entry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();

  async getOrSet<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const cached = this.store.get(key) as Entry<T> | undefined;
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const pending = this.inflight.get(key) as Promise<T> | undefined;
    if (pending) return pending;

    const request = loader()
      .then((value) => {
        this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
        return value;
      })
      .catch((err: unknown) => {
        if (cached) {
          console.warn(`[cache] "${key}" falhou, servindo dado antigo:`, (err as Error).message);
          return cached.value;
        }
        throw err;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, request);
    return request;
  }
}
