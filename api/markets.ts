import { getMarkets } from './_lib/marketIntel.js';

export async function GET(): Promise<Response> {
  const rows = await getMarkets();
  const hasData = rows.some((r) => r.marketCap != null);
  return Response.json(rows, {
    headers: { 'Cache-Control': hasData ? 'public, s-maxage=60, stale-while-revalidate=300' : 'public, s-maxage=15' },
  });
}
