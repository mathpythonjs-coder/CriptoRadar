import { getNews } from './_lib/marketIntel.js';

export async function GET(): Promise<Response> {
  try {
    const data = await getNews();
    return Response.json(data, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
  } catch {
    return Response.json({ error: 'Feeds de notícias indisponíveis no momento.' }, { status: 502, headers: { 'Cache-Control': 'public, s-maxage=30' } });
  }
}
