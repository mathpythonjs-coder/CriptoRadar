export async function fetchJson<T>(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 10_000,
): Promise<T> {
  const res = await fetch(url, {
    headers: { accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} em ${url}: ${body.slice(0, 200)}`);
  }

  return (await res.json()) as T;
}
