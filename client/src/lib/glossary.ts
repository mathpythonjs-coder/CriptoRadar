export interface GlossaryEntry {
  title: string;
  text: string;
  tip?: string;
}

export const GLOSSARY = {
  price: {
    title: 'Preço',
    text: 'Último valor pelo qual a moeda foi negociada na Binance. Atualiza sozinho, várias vezes por segundo.',
    tip: 'Verde piscando = acabou de subir. Vermelho = acabou de cair.',
  },
  change1h: {
    title: 'Variação 1h',
    text: 'Quanto o preço subiu ou caiu comparado com exatamente 60 minutos atrás. É uma janela móvel: a cada minuto, o ponto de comparação anda junto.',
  },
  change24h: {
    title: 'Variação 24h',
    text: 'Quanto o preço mudou nas últimas 24 horas. É o número mais usado para saber se o dia está bom ou ruim.',
  },
  change7d: {
    title: 'Variação 7d',
    text: 'Quanto o preço mudou na última semana. Ajuda a ver a tendência sem se assustar com o sobe-e-desce do dia.',
  },
  marketCap: {
    title: 'Market Cap (Capitalização de Mercado)',
    text: 'Preço × quantidade de moedas em circulação. Mostra o "tamanho" da cripto. Quanto maior, geralmente mais estável.',
    tip: 'Moedas com market cap pequeno costumam subir e cair com mais força.',
  },
  volume24h: {
    title: 'Volume 24h',
    text: 'Quanto dinheiro foi negociado dessa moeda nas últimas 24 horas. Volume alto = muita gente comprando e vendendo.',
    tip: 'Volume alto facilita comprar e vender sem mexer muito no preço (boa liquidez).',
  },
  sparkline: {
    title: 'Gráfico dos últimos 7 dias',
    text: 'Mini gráfico que mostra o caminho do preço na semana. Verde se terminou acima de onde começou, vermelho se abaixo.',
  },
  candlestick: {
    title: 'Candlestick (Vela)',
    text: 'Cada "vela" resume um período: onde o preço abriu, fechou, a máxima e a mínima. Corpo verde = fechou acima da abertura; vermelho = fechou abaixo.',
    tip: 'Os "pavios" finos mostram até onde o preço chegou antes de voltar.',
  },
  timeframe: {
    title: 'Tempo gráfico',
    text: 'Quanto tempo cada vela representa. 1m = 1 minuto, 1h = 1 hora, 1d = 1 dia.',
    tip: 'Iniciantes costumam começar olhando 1h ou 1d para não se perder no "ruído".',
  },
  volatility: {
    title: 'Volatilidade',
    text: 'O quanto o preço oscila. Aqui calculamos a distância entre a máxima e a mínima das últimas 24h.',
    tip: 'Volatilidade alta = mais chance de ganho rápido, mas também de perda rápida.',
  },
  high24h: {
    title: 'Máxima 24h',
    text: 'O maior preço que a moeda atingiu nas últimas 24 horas.',
  },
  low24h: {
    title: 'Mínima 24h',
    text: 'O menor preço que a moeda atingiu nas últimas 24 horas.',
  },
  gainers: {
    title: 'Maiores Altas',
    text: 'As moedas da lista que mais valorizaram nas últimas 24h.',
    tip: 'Subiu muito não significa que vai continuar subindo.',
  },
  losers: {
    title: 'Maiores Quedas',
    text: 'As moedas da lista que mais caíram nas últimas 24h.',
  },
  mostTraded: {
    title: 'Mais Negociadas',
    text: 'As moedas com maior volume em dinheiro nas últimas 24h, ou seja, onde há mais movimento.',
  },
  usdBrl: {
    title: 'Cotação USD/BRL',
    text: 'Valor do dólar em reais, usado para converter os preços. Vem do par USDT/BRL da Binance (USDT é uma moeda digital atrelada ao dólar).',
  },
  pair: {
    title: 'Par de negociação',
    text: 'BTC/USDT significa "Bitcoin cotado em USDT". O gráfico mostra quantos USDT (≈ dólares) vale 1 unidade da moeda.',
  },
  change4h: { title: 'Variação 4h', text: 'Quanto o preço mudou em relação a 4 horas atrás. Fica entre o 1h (muito curto) e o 24h (o dia todo).' },
  fearGreed: { title: 'Medo & Ganância', text: 'Índice de 0 a 100 que mede o humor do mercado cripto (volatilidade, volume, redes sociais, dominância). 0 = medo extremo, 100 = ganância extrema.', tip: 'Medo extremo costuma aparecer depois de quedas fortes; ganância extrema, depois de altas fortes.' },
  dominance: { title: 'Dominância do BTC', text: 'Quanto do valor total do mercado cripto está no Bitcoin. Se sobe, o dinheiro está indo para o BTC; se cai, para as altcoins.' },
  altSeason: { title: 'Altcoin Season', text: 'Aqui medimos quantas das 14 altcoins do painel renderam mais que o Bitcoin nos últimos 7 dias. Perto de 100 = altcoins na frente; perto de 0 = Bitcoin na frente.' },
  openInterest: { title: 'Open Interest', text: 'Quantidade total de contratos futuros em aberto. Subindo = mais dinheiro apostando (alavancado) no movimento do preço.' },
  longShort: { title: 'Long × Short', text: 'Percentual de contas apostando na alta (long, comprados) contra a queda (short, vendidos) nos futuros de BTC da Binance.', tip: 'Quando um lado fica muito cheio, um movimento contra ele pode causar liquidações em cascata.' },
  sentiment: { title: 'Sentimento', text: 'Leitura do painel que cruza a tendência técnica (RSI e médias EMA20/EMA50 no gráfico de 1h) com o tom das notícias recentes daquela moeda.', tip: '"Cuidado" também aparece quando a moeda subiu rápido demais (RSI alto) ou está muito volátil.' },
  technical: { title: 'Sinal Técnico (RSI)', text: 'RSI mede a força dos movimentos de 0 a 100 no gráfico de 1h. Abaixo de 30 = caiu rápido (sobrevenda). Acima de 70 = subiu rápido (sobrecompra).' },
  momentum: { title: 'Em Alta (momento)', text: 'Ordena pelo momento: variação de 24h somada ao dobro da variação de 1h, multiplicada pela força do volume em relação à média.' },
  volumeAnomaly: { title: 'Volume anormal', text: 'Moedas cujo volume das últimas 24h está pelo menos 1,5× acima da média dos dias anteriores. Volume fora do normal costuma acompanhar notícias ou movimentos fortes.' },
} satisfies Record<string, GlossaryEntry>;

export type GlossaryKey = keyof typeof GLOSSARY;
