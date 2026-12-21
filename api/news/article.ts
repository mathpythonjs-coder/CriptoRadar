import { getNewsArticle } from '../_lib/marketIntel.js';

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const url = searchParams.get('url')?.trim() ?? '';
  if (!url) {
    return Response.json({ error: 'Informe ?url=https://...' }, { status: 400 });
  }
  try {
    const article = await getNewsArticle(url);
    return Response.json(article, {
      headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=1800' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Não foi possível carregar a matéria.';
    return Response.json({ error: message }, { status: 400 });
  }
}
