import express, { Router, type NextFunction, type Request, type Response } from 'express';
import { ALLOWED_SYMBOLS, FX_SYMBOL, isKlineInterval } from '../config.js';
import { answerAgent, getMarkets, getNews, getNewsArticle, getOverview, getSignals, type AgentContextPayload } from '../core/marketIntel.js';
import { getKlines } from '../services/binanceRest.js';
import type { BinanceStream } from '../services/binanceStream.js';

type AsyncHandler = (req: Request, res: Response) => Promise<void>;

const wrap =
  (fn: AsyncHandler) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res).catch(next);
  };

/** Limite simples para o agente: 20 perguntas por minuto por IP */
const agentHits = new Map<string, { count: number; resetAt: number }>();
function agentRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = agentHits.get(ip);
  if (!entry || entry.resetAt < now) {
    agentHits.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 20;
}

export function createApiRouter(stream: BinanceStream, clientCount: () => number): Router {
  const router = Router();
  router.use(express.json({ limit: '32kb' }));

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      binance: stream.status,
      binanceLatencyMs: stream.latencyMs,
      binancePingRttMs: stream.pingRttMs,
      clients: clientCount(),
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  router.get('/tickers', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      tickers: stream.allTickers().filter((t) => t.symbol !== FX_SYMBOL),
      usdBrl: stream.getTicker(FX_SYMBOL)?.price ?? null,
      serverTime: Date.now(),
    });
  });

  router.get(
    '/markets',
    wrap(async (_req, res) => {
      res.set('Cache-Control', 'public, max-age=30');
      res.json(await getMarkets());
    }),
  );

  router.get(
    '/klines',
    wrap(async (req, res) => {
      const symbol = String(req.query.symbol ?? '').toUpperCase();
      const interval = String(req.query.interval ?? '1h');
      if (!ALLOWED_SYMBOLS.has(symbol) || !isKlineInterval(interval)) {
        res.status(400).json({ error: 'Parâmetros inválidos: use symbol (ex.: BTCUSDT) e interval (1m, 5m, 15m, 1h, 4h, 1d).' });
        return;
      }
      res.json(await getKlines(symbol, interval));
    }),
  );

  router.get(
    '/news',
    wrap(async (_req, res) => {
      res.set('Cache-Control', 'public, max-age=60');
      res.json(await getNews());
    }),
  );

  router.get(
    '/news/article',
    wrap(async (req, res) => {
      const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      if (!url) {
        res.status(400).json({ error: 'Informe ?url=https://...' });
        return;
      }
      try {
        const article = await getNewsArticle(url);
        res.set('Cache-Control', 'public, max-age=900');
        res.json(article);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'URL inválida.' });
      }
    }),
  );

  // Cards do topo + rodapé: Medo & Ganância (cache 1h), Global (5 min), Futuros (30 s), Altcoin Season, Pulso
  router.get(
    '/overview',
    wrap(async (_req, res) => {
      res.set('Cache-Control', 'public, max-age=15');
      res.json(await getOverview());
    }),
  );

  // Sinal técnico + sentimento por moeda (cache 5 min)
  router.get(
    '/signals',
    wrap(async (_req, res) => {
      res.set('Cache-Control', 'public, max-age=60');
      res.json(await getSignals());
    }),
  );

  router.post(
    '/agent',
    wrap(async (req, res) => {
      const ip = req.ip ?? 'desconhecido';
      if (agentRateLimited(ip)) {
        res.status(429).json({ error: 'Muitas perguntas seguidas. Espere um minuto.' });
        return;
      }
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (!question) {
        res.status(400).json({ error: 'Envie { "question": "sua pergunta" }.' });
        return;
      }
      const context = req.body?.context && typeof req.body.context === 'object' ? (req.body.context as AgentContextPayload) : undefined;
      res.set('Cache-Control', 'no-store');
      res.json(await answerAgent(question, context));
    }),
  );

  return router;
}
