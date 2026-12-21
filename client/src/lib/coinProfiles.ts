export interface CoinProfile {
  role: string;
  summary: string;
  supplyNote: string;
}

export const COIN_PROFILES: Record<string, CoinProfile> = {
  BTCUSDT: {
    role: 'Reserva de valor digital',
    summary: 'Primeira e maior criptomoeda do mundo. Funciona como dinheiro descentralizado e "ouro digital", sem banco central.',
    supplyNote: 'Limite máximo fixo de 21 milhões de unidades.',
  },
  ETHUSDT: {
    role: 'Contratos inteligentes e DeFi',
    summary: 'Plataforma líder para aplicativos descentralizados, finanças (DeFi) e tokens. A taxa da rede (gas) é paga em ETH.',
    supplyNote: 'Sem teto fixo, mas parte das taxas é queimada automaticamente.',
  },
  BNBUSDT: {
    role: 'Ecossistema Binance / BNB Chain',
    summary: 'Moeda usada para descontos de taxa na Binance e para pagar transações na rede BNB Chain.',
    supplyNote: 'Passa por queimas periódicas para reduzir a oferta.',
  },
  SOLUSDT: {
    role: 'Rede rápida para apps e DeFi',
    summary: 'Blockchain focada em alta velocidade e taxas bem baixas, muito usada em aplicativos, memecoins e DeFi.',
    supplyNote: 'Emissão inflacionária que diminui aos poucos ao longo do tempo.',
  },
  XRPUSDT: {
    role: 'Pagamentos internacionais',
    summary: 'Criada para transferências rápidas e baratas entre bancos e instituições financeiras pelo mundo.',
    supplyNote: 'Oferta máxima de 100 bilhões de unidades.',
  },
  ADAUSDT: {
    role: 'Contratos inteligentes acadêmicos',
    summary: 'Plataforma de contratos inteligentes desenvolvida com foco em revisão científica e segurança formal.',
    supplyNote: 'Oferta máxima limitada a 45 bilhões de ADA.',
  },
  DOGEUSDT: {
    role: 'Memecoin pioneira',
    summary: 'Nasceu como brincadeira em 2013, mas ganhou comunidade gigante e uso em gorjetas e pagamentos simples.',
    supplyNote: 'Sem limite máximo fixo (emissão anual constante).',
  },
  TRXUSDT: {
    role: 'Transferência de stablecoins',
    summary: 'Rede muito usada para enviar dólares digitais (USDT) com taxa baixa, principalmente na Ásia e América Latina.',
    supplyNote: 'Oferta controlada por mecanismos de queima e staking.',
  },
  AVAXUSDT: {
    role: 'Sub-redes e finanças',
    summary: 'Blockchain rápida que permite criar redes personalizadas (sub-redes) para empresas e jogos.',
    supplyNote: 'Limite máximo de 720 milhões de AVAX.',
  },
  LINKUSDT: {
    role: 'Oráculos (dados do mundo real)',
    summary: 'Conecta blockchains a dados externos (preços, clima, bolsas) para que contratos inteligentes funcionem.',
    supplyNote: 'Oferta máxima de 1 bilhão de LINK.',
  },
  DOTUSDT: {
    role: 'Conexão entre blockchains',
    summary: 'Projeto focado em permitir que blockchains diferentes conversem e compartilhem segurança entre si.',
    supplyNote: 'Oferta inflacionária usada para recompensar validadores.',
  },
  LTCUSDT: {
    role: 'Pagamentos rápidos ("prata digital")',
    summary: 'Uma das criptos mais antigas, inspirada no Bitcoin, porém com confirmações mais rápidas e taxas baixas.',
    supplyNote: 'Limite máximo de 84 milhões de LTC.',
  },
  SHIBUSDT: {
    role: 'Memecoin de ecossistema',
    summary: 'Token inspirado no Dogecoin dentro da rede Ethereum, com comunidade forte e projetos próprios.',
    supplyNote: 'Oferta inicial gigantesca na casa dos trilhões.',
  },
  NEARUSDT: {
    role: 'Apps Web3 e IA descentralizada',
    summary: 'Blockchain focada em facilidade de uso (contas legíveis) e integração entre Web3 e Inteligência Artificial.',
    supplyNote: 'Sem teto rígido, com pequena inflação anual de rede.',
  },
  UNIUSDT: {
    role: 'Corretora descentralizada (DEX)',
    summary: 'Token de governança da Uniswap, a maior corretora descentralizada da rede Ethereum.',
    supplyNote: 'Oferta máxima de 1 bilhão de UNI.',
  },
};
