# CriptoRadar

**Site:** https://criptoradar-red.vercel.app · cada push na branch `main` publica automaticamente na Vercel.

Monitor de criptomoedas em tempo real: tabela estilo CoinMarketCap, gráfico de velas (lightweight-charts do TradingView), notícias reais e modo "Aprenda Investindo".

## Como funciona:

```
Binance WebSocket ──► server (Node) ──► WebSocket próprio ──► navegadores
Binance REST (klines) ─┐     │
CoinGecko (cache 60s) ─┼─────┘ REST /api/*
RSS de notícias (5 min)┘
```

- O navegador **nunca** fala direto com a Binance: uma única conexão no servidor atende todos os usuários.
- Candles ao vivo são assinados sob demanda (contagem de referência) e cancelados quando ninguém mais está olhando.
- Reconexão automática com backoff exponencial + watchdog (30s sem dados = reconecta).
- Cache em memória com "dado antigo em caso de erro" para CoinGecko, klines e notícias.

## Rodar em desenvolvimento

Requisito: Node.js 20 ou mais novo.

```bash
npm run install:all
cp server/.env.example server/.env
npm run dev
```

Abra http://localhost:5173

## Rodar em produção (um processo só)

```bash
npm run build
npm start
```

Abra http://localhost:4000 (o servidor entrega o frontend compilado).

## Endpoints

| Rota | O que retorna |
|---|---|
| `GET /api/health` | Status da conexão com a Binance e nº de clientes |
| `GET /api/tickers` | Último ticker de cada moeda + cotação USD/BRL |
| `GET /api/markets` | Market cap, 1h, 7d e sparkline (CoinGecko, cache 60s) |
| `GET /api/klines?symbol=BTCUSDT&interval=1h` | 500 candles históricos (cache 5s) |
| `GET /api/news` | Notícias de 5 feeds RSS (cache 5 min) |
| `GET /api/overview` | Medo & Ganância (cache 1h), mercado global (5 min), futuros BTC (30 s), Altcoin Season e pulso de notícias |
| `GET /api/signals` | RSI, EMA20/50, 4h %, volume anormal, volatilidade e sentimento por moeda (cache 5 min) |
| `POST /api/agent` | Agente Analista: `{ "question": "..." }` → resposta com os dados atuais |
| `WS /ws` | `snapshot`, `tickers` (a cada 500ms), `kline`, `status` |

## Problemas comuns

- **Binance bloqueada na sua rede/região (erro 451 ou sem conexão):** no `server/.env` troque para
  `BINANCE_WS_BASE=wss://data-stream.binance.vision` e `BINANCE_REST_BASE=https://data-api.binance.vision`.
- **CoinGecko com erro 429:** crie uma chave gratuita "Demo" e coloque em `COINGECKO_API_KEY`.
- **Adicionar moedas:** edite a lista `COINS` em `server/src/config.ts` (par da Binance + id da CoinGecko).

## Estrutura do núcleo de dados

`shared/marketIntel.ts` é a fonte única da lógica (CoinGecko, notícias, Medo & Ganância, futuros, sinais e agente).
Ele é copiado para `server/src/core/` (servidor Node) e `api/_lib/` (funções da Vercel). Depois de editar, rode:

```bash
cp shared/marketIntel.ts server/src/core/marketIntel.ts && cp shared/marketIntel.ts api/_lib/marketIntel.ts
```

Na Vercel, as funções precisam rodar em `gru1` (São Paulo): a Binance Futures bloqueia acessos vindos dos EUA.
