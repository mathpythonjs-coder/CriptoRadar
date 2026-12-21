import { getSignals } from './_lib/marketIntel.js';

export async function GET(): Promise<Response> {
  try {
    const data = await getSignals();
    return Response.json(data, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
  } catch {
    return Response.json({ error: 'Sinais técnicos indisponíveis no momento.' }, { status: 502, headers: { 'Cache-Control': 'public, s-maxage=30' } });
  }
}
