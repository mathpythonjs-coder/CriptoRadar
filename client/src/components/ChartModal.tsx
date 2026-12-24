import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  TickMarkType,
  createChart,
  type CandlestickData,
  type IChartApi,
  type ISeriesApi,
  type LineData,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { Bot, Info, Loader2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';
import { api } from '../lib/api';
import { COIN_PROFILES } from '../lib/coinProfiles';
import { convert, formatCompactMoney, formatPercentAbs, formatPrice, priceDecimals } from '../lib/format';
import { marketSocket } from '../lib/socket';
import { tickStore } from '../lib/tickStore';
import { INTERVALS, type Candle, type CoinView, type Currency, type Interval } from '../types';
import { ChangeBadge } from './ChangeBadge';
import { CoinIcon } from './CoinIcon';
import { PriceCell } from './PriceCell';
import { Term } from './Term';

interface ChartModalProps {
  coin: CoinView;
  currency: Currency;
  usdBrl: number | null;
  fearGreedValue?: number | null;
  onAnalyzeAporte?: (coin: CoinView) => void;
  onClose: () => void;
}

const COLORS = {
  bg: '#1E2329',
  grid: '#2B3139',
  text: '#848E9C',
  up: '#0ECB81',
  down: '#F6465D',
};

const INTERVAL_LABEL: Record<Interval, string> = {
  '1m': '1 minuto',
  '5m': '5 minutos',
  '15m': '15 minutos',
  '1h': '1 hora',
  '4h': '4 horas',
  '1d': '1 dia',
};

type Ohlc = Pick<Candle, 'open' | 'high' | 'low' | 'close'>;

const INTERVAL_SECONDS: Record<Interval, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

const toTime = (seconds: number) => seconds as UTCTimestamp;
const toDate = (time: Time) => new Date((time as number) * 1000);

function toCandleData(c: Candle): CandlestickData<UTCTimestamp> {
  return { time: toTime(c.time), open: c.open, high: c.high, low: c.low, close: c.close };
}

function toVolumeData(c: Candle) {
  return {
    time: toTime(c.time),
    value: c.volume,
    color: c.close >= c.open ? 'rgba(14, 203, 129, 0.45)' : 'rgba(246, 70, 93, 0.45)',
  };
}

function calcEmaSeries(data: Candle[], period: number): LineData<UTCTimestamp>[] {
  if (data.length < period) return [];
  const k = 2 / (period + 1);
  let ema = data.slice(0, period).reduce((sum, c) => sum + c.close, 0) / period;
  const out: LineData<UTCTimestamp>[] = [{ time: toTime(data[period - 1].time), value: ema }];
  for (let i = period; i < data.length; i += 1) {
    ema = data[i].close * k + ema * (1 - k);
    out.push({ time: toTime(data[i].time), value: ema });
  }
  return out;
}

export function ChartModal({ coin, currency, usdBrl, fearGreedValue = null, onAnalyzeAporte, onClose }: ChartModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const ema20Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema50Ref = useRef<ISeriesApi<'Line'> | null>(null);

  const [interval, setTimeframe] = useState<Interval>('1h');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<Ohlc | null>(null);
  const [lastCandle, setLastCandle] = useState<Ohlc | null>(null);
  const [chartExtremes, setChartExtremes] = useState<{ low: number; high: number } | null>(null);
  const [priceY, setPriceY] = useState<number | null>(null);
  const [showBalloon, setShowBalloon] = useState(true);
  const [showEmas, setShowEmas] = useState(true);
  const [showProfile, setShowProfile] = useState(false);
  const [decimals, setDecimals] = useState(2);

  const ticker = coin.ticker;
  const volatility = ticker && ticker.low > 0 ? ((ticker.high - ticker.low) / ticker.low) * 100 : null;

  useModalFocus(dialogRef, onClose);

  // Cria o gráfico uma vez
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: COLORS.bg },
        textColor: COLORS.text,
        fontFamily: 'Inter, system-ui, sans-serif',
      },
      grid: {
        vertLines: { color: COLORS.grid },
        horzLines: { color: COLORS.grid },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: COLORS.grid },
      timeScale: {
        borderColor: COLORS.grid,
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: (time: Time, type: TickMarkType) => {
          const d = toDate(time);
          switch (type) {
            case TickMarkType.Year:
              return String(d.getFullYear());
            case TickMarkType.Month:
              return d.toLocaleDateString('pt-BR', { month: 'short' });
            case TickMarkType.DayOfMonth:
              return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
            default:
              return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          }
        },
      },
      localization: {
        locale: 'pt-BR',
        timeFormatter: (time: Time) =>
          toDate(time).toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }),
      },
    });

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: COLORS.up,
      downColor: COLORS.down,
      borderVisible: false,
      wickUpColor: COLORS.up,
      wickDownColor: COLORS.down,
    });
    candles.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.26 } });

    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });

    const ema20 = chart.addSeries(LineSeries, {
      color: '#F0B90B',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const ema50 = chart.addSeries(LineSeries, {
      color: '#38BDF8',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    chart.subscribeCrosshairMove((param) => {
      const data = param.seriesData.get(candles) as CandlestickData | undefined;
      setHovered(data ? { open: data.open, high: data.high, low: data.low, close: data.close } : null);
    });

    chartRef.current = chart;
    candleRef.current = candles;
    volumeRef.current = volume;
    ema20Ref.current = ema20;
    ema50Ref.current = ema50;

    return () => {
      chart.remove();
      chartRef.current = null;
      candleRef.current = null;
      volumeRef.current = null;
      ema20Ref.current = null;
      ema50Ref.current = null;
    };
  }, []);

  useEffect(() => {
    ema20Ref.current?.applyOptions({ visible: showEmas });
    ema50Ref.current?.applyOptions({ visible: showEmas });
  }, [showEmas]);

  // Carrega o histórico (REST) e depois acompanha o último candle ao vivo (WebSocket)
  useEffect(() => {
    let cancelled = false;
    let ready = false;
    /** Candle atual montado com histórico + kline + cada negócio (@trade) */
    let current: Candle | null = null;
    let lastTradeTime = 0;
    const bucketSeconds = INTERVAL_SECONDS[interval];

    setLoading(true);
    setError(null);
    setLastCandle(null);
    setChartExtremes(null);

    const syncCoord = (price: number) => {
      const coord = candleRef.current?.priceToCoordinate(price);
      if (coord != null && Number.isFinite(coord)) setPriceY(coord);
    };

    const draw = (c: Candle) => {
      candleRef.current?.update(toCandleData(c));
      volumeRef.current?.update(toVolumeData(c));
      current = c;
      setLastCandle(c);
      setChartExtremes((prev) =>
        prev ? { low: Math.min(prev.low, c.low), high: Math.max(prev.high, c.high) } : prev,
      );
      syncCoord(c.close);
    };

    const onRangeChange = () => {
      if (current) syncCoord(current.close);
    };
    chartRef.current?.timeScale().subscribeVisibleLogicalRangeChange(onRangeChange);

    api
      .klines(coin.symbol, interval)
      .then((data) => {
        const candles = candleRef.current;
        const volume = volumeRef.current;
        const chart = chartRef.current;
        if (cancelled || !candles || !volume || !chart || data.length === 0) return;

        const last = data[data.length - 1];
        const d = priceDecimals(last.close);
        setDecimals(d);
        candles.applyOptions({ priceFormat: { type: 'price', precision: d, minMove: 1 / 10 ** d } });

        candles.setData(data.map(toCandleData));
        volume.setData(data.map(toVolumeData));
        ema20Ref.current?.setData(calcEmaSeries(data, 20));
        ema50Ref.current?.setData(calcEmaSeries(data, 50));
        const visibleSlice = data.slice(Math.max(0, data.length - 140));
        const lowWin = Math.min(...visibleSlice.map((c) => c.low));
        const highWin = Math.max(...visibleSlice.map((c) => c.high));
        setChartExtremes({ low: lowWin, high: highWin });
        chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, data.length - 140), to: data.length + 4 });

        current = last;
        setLastCandle(last);
        ready = true;
        requestAnimationFrame(() => syncCoord(last.close));
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    // Kline oficial (~a cada 2s): traz o volume exato. O preço de fechamento só é aceito
    // se for mais novo que o último negócio já desenhado.
    marketSocket.subscribeKline(coin.symbol, interval);
    const offKline = marketSocket.onMessage((msg) => {
      if (msg.type !== 'kline' || msg.symbol !== coin.symbol || msg.interval !== interval) return;
      if (!ready || !current || msg.candle.time < current.time) return;
      const k = msg.candle;
      if (k.time === current.time) {
        const tradeIsNewer = lastTradeTime > msg.eventTime;
        draw({
          ...k,
          high: Math.max(k.high, current.high),
          low: Math.min(k.low, current.low),
          close: tradeIsNewer ? current.close : k.close,
        });
      } else {
        draw(k);
      }
    });

    // Cada negócio (@trade) move o último candle na hora, no ritmo dos frames do tickStore
    const offTrades = tickStore.subscribe(() => {
      if (!ready || !current) return;
      const t = tickStore.getLive(coin.symbol);
      if (!t || !t.tradeTime || t.tradeTime <= lastTradeTime) return;
      lastTradeTime = t.tradeTime;
      const bucket = Math.floor(t.tradeTime / 1000 / bucketSeconds) * bucketSeconds;
      if (bucket < current.time) return;
      if (bucket === current.time) {
        if (t.price === current.close) return;
        draw({ ...current, close: t.price, high: Math.max(current.high, t.price), low: Math.min(current.low, t.price) });
      } else {
        // Virou o período: abre o candle novo antes mesmo do kline chegar
        draw({ time: bucket, open: t.price, high: t.price, low: t.price, close: t.price, volume: 0, closed: false });
      }
    });

    return () => {
      cancelled = true;
      offKline();
      offTrades();
      chartRef.current?.timeScale().unsubscribeVisibleLogicalRangeChange(onRangeChange);
      marketSocket.unsubscribeKline(coin.symbol, interval);
    };
  }, [coin.symbol, interval]);

  const liveInsight = useMemo(() => {
    const liveUsd = lastCandle?.close ?? ticker?.price ?? null;
    if (liveUsd == null || liveUsd <= 0) return null;
    const liveDisplay = convert(liveUsd, currency, usdBrl);
    const sig = coin.signal;

    // Usa o fundo e o teto da janela visível do gráfico (ou fallback para sparkline 7d)
    const points = coin.sparkline.length > 0 ? [...coin.sparkline.slice(0, -1), liveUsd] : [];
    const lowUsd = chartExtremes?.low ?? (points.length > 0 ? Math.min(...points) : null);
    const highUsd = chartExtremes?.high ?? (points.length > 0 ? Math.max(...points) : null);
    const lowDisplay = convert(lowUsd, currency, usdBrl);
    const highDisplay = convert(highUsd, currency, usdBrl);

    const rangePct =
      lowUsd != null && highUsd != null && highUsd > lowUsd
        ? Math.min(100, Math.max(0, ((liveUsd - lowUsd) / (highUsd - lowUsd)) * 100))
        : null;
    const distFromLow = lowUsd != null && lowUsd > 0 ? ((liveUsd - lowUsd) / lowUsd) * 100 : null;
    const distToHigh = highUsd != null && highUsd > 0 ? ((liveUsd - highUsd) / highUsd) * 100 : null;

    let score = 0;
    const tags: string[] = [];
    if (rangePct != null) {
      if (rangePct <= 35) {
        score += 1;
        tags.push(`Perto do fundo (${Math.round(rangePct)}%)`);
      } else if (rangePct >= 75) {
        score -= 1;
        tags.push(`Perto do teto (${Math.round(rangePct)}%)`);
      } else {
        tags.push(`Meio da faixa (${Math.round(rangePct)}%)`);
      }
    }
    if (sig?.ema20 != null && sig?.ema50 != null) {
      if (liveUsd < sig.ema20 && liveUsd < sig.ema50) {
        score += 1;
        tags.push('Abaixo EMA20/50');
      } else if (liveUsd > sig.ema50 * 1.03) {
        score -= 1;
        tags.push('Acima EMA50');
      } else if (liveUsd < sig.ema50) {
        score += 1;
        tags.push('Abaixo EMA50');
      }
    }
    if (sig?.rsi != null) {
      if (sig.rsi < 38) {
        score += 1;
        tags.push(`RSI ${Math.round(sig.rsi)} (descontado)`);
      } else if (sig.rsi > 68) {
        score -= 2;
        tags.push(`RSI ${Math.round(sig.rsi)} (esticado)`);
      } else {
        tags.push(`RSI ${Math.round(sig.rsi)}`);
      }
    }
    if (fearGreedValue != null) {
      if (fearGreedValue <= 24) {
        score += 1;
        tags.push(`Medo ${fearGreedValue}`);
      } else if (fearGreedValue >= 61) {
        score -= 1;
        tags.push(`Ganância ${fearGreedValue}`);
      }
    }

    const zone =
      score >= 2
        ? { label: 'Bom p/ aporte', dotClass: 'bg-up', border: 'border-up/45', text: 'text-up', bar: 'bg-up' }
        : score <= -1
          ? { label: 'Esticado (cautela)', dotClass: 'bg-down', border: 'border-down/45', text: 'text-down', bar: 'bg-down' }
          : { label: 'Neutro / aguardar', dotClass: 'bg-accent', border: 'border-accent/45', text: 'text-accent', bar: 'bg-accent' };

    let cue = '';
    if (score < 2 && liveDisplay != null) {
      const target = convert(sig?.ema50 && sig.ema50 < liveUsd ? sig.ema50 : liveUsd * 0.97, currency, usdBrl);
      if (target != null) cue = `Ordem limite sugerida: ~${formatPrice(target, currency)}`;
    } else {
      cue = 'Favorável para aporte gradual';
    }

    const fmtPct = (v: number | null) =>
      v == null ? '' : `${v > 0 ? '+' : ''}${v.toFixed(1).replace('.', ',')}%`;

    return {
      zone,
      priceText: liveDisplay != null ? formatPrice(liveDisplay, currency) : '—',
      lowText: lowDisplay != null ? formatPrice(lowDisplay, currency) : '—',
      highText: highDisplay != null ? formatPrice(highDisplay, currency) : '—',
      distFromLowText: fmtPct(distFromLow),
      distToHighText: fmtPct(distToHigh),
      rangePct,
      summary: tags.slice(0, 4).join(' · ') || 'Acompanhando movimento ao vivo',
      cue,
    };
  }, [lastCandle, ticker?.price, currency, usdBrl, coin.signal, coin.sparkline, chartExtremes, fearGreedValue]);

  const legend = hovered ?? lastCandle;
  const fmt = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const fmtSupply = (v: number | null | undefined) => {
    if (v == null || !Number.isFinite(v)) return '—';
    if (v >= 1e12) return `${(v / 1e12).toFixed(2).replace('.', ',')} tri`;
    if (v >= 1e9) return `${(v / 1e9).toFixed(2).replace('.', ',')} bi`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(2).replace('.', ',')} mi`;
    return Math.round(v).toLocaleString('pt-BR');
  };
  const profile = COIN_PROFILES[coin.symbol];
  const athDisplay = convert(coin.athUsd ?? null, currency, usdBrl);

  const stats = [
    { term: 'high24h' as const, label: 'Máxima 24h', value: ticker ? <PriceCell usd={ticker.high} usdBrl={usdBrl} currency={currency} showSecondary={false} /> : '—' },
    { term: 'low24h' as const, label: 'Mínima 24h', value: ticker ? <PriceCell usd={ticker.low} usdBrl={usdBrl} currency={currency} showSecondary={false} /> : '—' },
    { term: 'volume24h' as const, label: 'Volume 24h', value: formatCompactMoney(convert(ticker?.quoteVolume, currency, usdBrl), currency) },
    { term: 'marketCap' as const, label: 'Market Cap', value: formatCompactMoney(convert(coin.liveMarketCap, currency, usdBrl), currency) },
    { term: 'volatility' as const, label: 'Volatilidade 24h', value: formatPercentAbs(volatility) },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Gráfico de ${coin.name}`}
    >
      <div ref={dialogRef} className="flex max-h-[100dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-2xl border border-line bg-card shadow-2xl sm:rounded-2xl">
        <header className="flex flex-wrap items-start gap-3 border-b border-line p-3 sm:gap-4 sm:p-5">
          <div className="flex items-center gap-3">
            <CoinIcon image={coin.image} base={coin.base} size={40} />
            <div>
              <h2 className="text-lg font-bold">
                {coin.name} <span className="text-sm font-medium text-muted">{coin.base}</span>
              </h2>
              <Term term="pair" className="text-xs text-muted">
                Par {coin.base}/USDT · Binance
              </Term>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {ticker && <PriceCell usd={ticker.price} usdBrl={usdBrl} currency={currency} size="lg" />}
            <ChangeBadge value={ticker?.changePercent} className="text-sm" />
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="ml-auto rounded-lg p-2 text-muted transition-colors hover:bg-card-hover hover:text-text"
          >
            <X size={20} />
          </button>
        </header>

        <div className="flex gap-px overflow-x-auto border-b border-line/70 bg-line/60 [scrollbar-width:none] sm:grid sm:grid-cols-5">
          {stats.map((s) => (
            <div key={s.label} className="min-w-[115px] shrink-0 bg-card px-3 py-2 sm:min-w-0 sm:px-4 sm:py-3">
              <p className="mb-0.5 text-[10px] text-muted sm:mb-1 sm:text-[11px]">
                <Term term={s.term}>{s.label}</Term>
              </p>
              <div className="tabular text-xs font-semibold sm:text-sm [&>div]:items-start [&_span]:px-0">{s.value}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 px-3 py-2 sm:gap-3 sm:px-5 sm:py-3">
          <Term term="timeframe" className="text-xs text-muted">
            Tempo gráfico
          </Term>
          <div className="flex rounded-lg bg-bg p-1">
            {INTERVALS.map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => setTimeframe(i)}
                aria-pressed={interval === i}
                title={`Cada vela = ${INTERVAL_LABEL[i]}`}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  interval === i ? 'bg-card-hover text-accent' : 'text-muted hover:text-text'
                }`}
              >
                {i}
              </button>
            ))}
          </div>

          <Term term="candlestick" className="text-xs text-muted">
            O que é candlestick?
          </Term>

          <button
            type="button"
            onClick={() => setShowEmas((v) => !v)}
            aria-pressed={showEmas}
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              showEmas ? 'border-accent/40 bg-accent/10 text-text' : 'border-line text-muted hover:text-text'
            }`}
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#F0B90B]" />
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
            Médias (EMA20/50)
          </button>

          <button
            type="button"
            onClick={() => setShowProfile((v) => !v)}
            aria-pressed={showProfile}
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              showProfile ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line text-muted hover:text-text'
            }`}
          >
            <Info size={12} /> Sobre {coin.base} (ATH &amp; Oferta)
          </button>

          {legend && (
            <div className="tabular ml-auto flex gap-3 text-xs">
              <span className="text-muted">
                A <span className="text-text">{fmt(legend.open)}</span>
              </span>
              <span className="text-muted">
                M <span className="text-up">{fmt(legend.high)}</span>
              </span>
              <span className="text-muted">
                m <span className="text-down">{fmt(legend.low)}</span>
              </span>
              <span className="text-muted">
                F <span className={legend.close >= legend.open ? 'text-up' : 'text-down'}>{fmt(legend.close)}</span>
              </span>
            </div>
          )}
        </div>

        {showProfile && (
          <div className="grid grid-cols-1 gap-3 border-t border-line bg-bg/40 px-4 py-3 text-xs sm:grid-cols-3 sm:px-5">
            <div>
              <p className="text-[11px] font-semibold text-accent">{profile?.role ?? coin.name}</p>
              <p className="mt-0.5 leading-relaxed text-muted">{profile?.summary ?? 'Criptoativo listado na Binance.'}</p>
            </div>
            <div>
              <p className="text-[11px] text-muted">Máxima Histórica (ATH)</p>
              <p className="mt-0.5 font-semibold text-text tabular">
                {athDisplay != null ? formatPrice(athDisplay, currency) : '—'}
                {coin.athChangePct != null && (
                  <span className="ml-1.5 text-[11px] text-down">
                    ({coin.athChangePct.toFixed(1).replace('.', ',')}% do recorde)
                  </span>
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">Compara o preço atual com o maior pico já registrado.</p>
            </div>
            <div>
              <p className="text-[11px] text-muted">Oferta em circulação / máxima</p>
              <p className="mt-0.5 font-semibold text-text tabular">
                {fmtSupply(coin.circulatingSupply)} {coin.base}
                {coin.maxSupply ? ` / ${fmtSupply(coin.maxSupply)}` : ' (sem teto fixo)'}
              </p>
              {profile?.supplyNote && <p className="mt-0.5 text-[11px] text-muted">{profile.supplyNote}</p>}
            </div>
          </div>
        )}

        <div className="flex flex-col overflow-y-auto md:flex-row md:overflow-visible">
          <div className="relative h-[300px] shrink-0 px-2 pb-3 sm:h-[380px] md:h-[480px] md:min-w-0 md:flex-1">
            <div ref={containerRef} className="h-full w-full" />
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-card/60">
                <Loader2 className="animate-spin text-accent" size={28} />
              </div>
            )}
            {error && (
              <div className="absolute inset-0 flex items-center justify-center bg-card/80 p-6 text-center text-sm text-down">
                Não foi possível carregar o histórico: {error}
              </div>
            )}
          </div>

          {!loading && !error && liveInsight && (
            <>
              {/* Desktop: faixa lateral dedicada que acompanha a altura do preço sem cobrir nenhuma vela */}
              <div className="relative hidden w-[268px] shrink-0 border-l border-line/60 bg-bg/25 md:block">
                {priceY != null && (
                  <div
                    className="absolute inset-x-3 transition-[top] duration-150 ease-out"
                    style={{
                      top: `clamp(132px, ${Math.round(priceY)}px, calc(100% - 136px))`,
                      transform: 'translateY(-50%)',
                    }}
                  >
                    {showBalloon ? (
                      <div
                        className={`relative rounded-lg border bg-card px-3 py-2.5 text-[11px] shadow-md ${liveInsight.zone.border}`}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute -left-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-b border-l border-line bg-card"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1.5 font-bold ${liveInsight.zone.text}`}>
                            <span className={`h-2 w-2 rounded-full ${liveInsight.zone.dotClass}`} aria-hidden="true" />
                            {liveInsight.zone.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowBalloon(false)}
                            title="Recolher balão"
                            className="rounded px-1 text-[10px] text-muted hover:bg-card-hover hover:text-text"
                          >
                            −
                          </button>
                        </div>
                        <p className="mt-0.5 text-xs font-bold text-text tabular">{liveInsight.priceText}</p>

                        <div className="mt-2 space-y-1 rounded-lg bg-bg/60 p-2 text-[10px]">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-muted">Maior teto ({interval}):</span>
                            <span className="tabular font-semibold text-text">
                              {liveInsight.highText}{' '}
                              <span className="text-down">({liveInsight.distToHighText})</span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-muted">Maior fundo ({interval}):</span>
                            <span className="tabular font-semibold text-text">
                              {liveInsight.lowText}{' '}
                              <span className="text-up">({liveInsight.distFromLowText})</span>
                            </span>
                          </div>
                          {liveInsight.rangePct != null && (
                            <div className="pt-1">
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
                                <div
                                  className={`h-full rounded-full ${liveInsight.zone.bar}`}
                                  style={{ width: `${Math.max(4, Math.round(liveInsight.rangePct))}%` }}
                                />
                              </div>
                              <div className="mt-0.5 flex justify-between text-[9px] text-muted">
                                <span>Fundo</span>
                                <span>{Math.round(liveInsight.rangePct)}% da faixa</span>
                                <span>Teto</span>
                              </div>
                            </div>
                          )}
                        </div>

                        <p className="mt-1.5 leading-snug text-muted">{liveInsight.summary}</p>
                        <p className="mt-1 font-medium text-text/90">{liveInsight.cue}</p>
                        {onAnalyzeAporte && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onAnalyzeAporte(coin);
                            }}
                            className="mt-1.5 text-[10px] font-semibold text-accent hover:underline"
                          >
                            Ver análise completa com notícias →
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowBalloon(true)}
                        title="Mostrar leitura ao vivo do agente"
                        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-[11px] font-semibold shadow-md ${liveInsight.zone.border} ${liveInsight.zone.text}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${liveInsight.zone.dotClass}`} aria-hidden="true" />
                        {liveInsight.zone.label}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Mobile: faixa compacta abaixo do gráfico */}
              <div className="border-t border-line/60 bg-bg/30 px-4 py-2.5 text-[11px] md:hidden">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 font-bold ${liveInsight.zone.text}`}>
                    <span className={`h-2 w-2 rounded-full ${liveInsight.zone.dotClass}`} aria-hidden="true" />
                    {liveInsight.zone.label}
                  </span>
                  <span className="font-semibold text-text tabular">{liveInsight.priceText}</span>
                </div>
                <div className="mt-1 flex flex-wrap justify-between gap-2 text-[10px] text-muted">
                  <span>
                    Fundo: <strong className="text-text">{liveInsight.lowText}</strong> ({liveInsight.distFromLowText})
                  </span>
                  <span>
                    Teto: <strong className="text-text">{liveInsight.highText}</strong> ({liveInsight.distToHighText})
                  </span>
                </div>
                <p className="mt-1 text-muted">
                  {liveInsight.summary} · <span className="text-text/90">{liveInsight.cue}</span>
                </p>
                {onAnalyzeAporte && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAnalyzeAporte(coin);
                    }}
                    className="mt-1 text-[10px] font-semibold text-accent hover:underline"
                  >
                    Ver análise completa com notícias →
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5 sm:px-5">
          <p className="text-[11px] text-muted">
            Legenda: A = abertura · M = máxima · m = mínima · F = fechamento. Valores do gráfico em USDT. Dados: Binance.
          </p>

          {onAnalyzeAporte && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onAnalyzeAporte(coin);
              }}
              className="ml-auto flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-bg transition-opacity hover:opacity-90"
            >
              <Bot size={14} /> Analisar momento de aporte com IA
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
