import { getOverview } from './_lib/marketIntel.js';

export async function GET(): Promise<Response> {
  const data = await getOverview();
  return Response.json(data, { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120' } });
}
