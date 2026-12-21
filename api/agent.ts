import { answerAgent, type AgentContextPayload } from './_lib/marketIntel.js';

export async function POST(request: Request): Promise<Response> {
  let question = '';
  let context: AgentContextPayload | undefined;
  try {
    const body = (await request.json()) as { question?: unknown; context?: AgentContextPayload };
    question = typeof body.question === 'string' ? body.question.trim().slice(0, 500) : '';
    if (body.context && typeof body.context === 'object') {
      context = body.context;
    }
  } catch {
    // corpo inválido
  }
  if (!question) return Response.json({ error: 'Envie { "question": "sua pergunta" }.' }, { status: 400 });
  return Response.json(await answerAgent(question, context), { headers: { 'Cache-Control': 'no-store' } });
}
