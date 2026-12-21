import { answerAgent } from './_lib/marketIntel.js';

export async function POST(request: Request): Promise<Response> {
  let question = '';
  try {
    const body = (await request.json()) as { question?: unknown };
    question = typeof body.question === 'string' ? body.question.trim().slice(0, 500) : '';
  } catch {
    // corpo inválido
  }
  if (!question) return Response.json({ error: 'Envie { "question": "sua pergunta" }.' }, { status: 400 });
  return Response.json(await answerAgent(question), { headers: { 'Cache-Control': 'no-store' } });
}
