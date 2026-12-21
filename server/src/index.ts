import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { BINANCE_REST_BASE, BINANCE_WS_BASE, CLIENT_ORIGIN, COINS, FX_SYMBOL, PORT, TTL } from './config.js';
import { createApiRouter } from './routes/api.js';
import { BinanceStream } from './services/binanceStream.js';
import { getMarkets, getNews, getOverview, getSignals } from './core/marketIntel.js';
import { createHub } from './ws/hub.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: CLIENT_ORIGIN }));

const server = http.createServer(app);

const stream = new BinanceStream(BINANCE_WS_BASE, BINANCE_REST_BASE, [...COINS.map((c) => c.symbol), FX_SYMBOL], FX_SYMBOL);
const hub = createHub(server, stream);

app.use('/api', createApiRouter(stream, hub.clientCount));

// Em produção (npm run build), o próprio servidor entrega o frontend compilado.
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[api] erro:', err.message);
  res.status(502).json({ error: 'Não foi possível consultar a fonte de dados externa. Tente novamente em instantes.' });
});

stream.start();

// Aquece o cache para o primeiro usuário não esperar, e mantém as notícias sempre frescas.
getMarkets().catch(() => undefined);
getNews()
  .catch(() => undefined)
  .finally(() => {
    getSignals().catch(() => undefined);
    getOverview().catch(() => undefined);
  });
// Mantém notícias e sinais sempre aquecidos no cache (ninguém espera a busca externa)
const newsTimer = setInterval(() => {
  getNews().catch(() => undefined);
  getSignals().catch(() => undefined);
}, TTL.news);

server.listen(PORT, () => {
  console.log(`[server] API em http://localhost:${PORT}/api  |  WebSocket em ws://localhost:${PORT}/ws`);
});

function shutdown(signal: string) {
  console.log(`[server] ${signal} recebido, encerrando...`);
  clearInterval(newsTimer);
  stream.stop();
  hub.wss.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
