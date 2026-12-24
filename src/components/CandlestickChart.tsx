import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  LineSeries,
  LineStyle,
  Time,
  createChart,
} from 'lightweight-charts';
import {
  ExternalLink,
  Flame,
  Magnet,
  Minus,
  Trash2,
} from 'lucide-react';
import {
  Candle,
  DisplayCurrency,
  MarketPair,
  OrderBookSnapshot,
  Timeframe,
} from '../types/trading';
import { formatAssetPrice, formatMoney } from '../services/marketData';
import { getAssetExternalLinks } from '../services/extensionsApi';
import {
  computeBollingerBands,
  computeEMA,
  computeRSI,
  computeSMA,
  computeVWAP,
} from '../engine/indicators';

interface CandlestickChartProps {
  pair: MarketPair;
  candles: Candle[];
  orderBook: OrderBookSnapshot;
  timeframe: Timeframe;
  currency: DisplayCurrency;
  onChangeTimeframe: (tf: Timeframe) => void;
}

const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d'];

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  pair,
  candles,
  orderBook,
  timeframe,
  currency,
  onChangeTimeframe,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const heatmapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const ema20Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema50Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const sma200Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const bbUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbLowerRef = useRef<ISeriesApi<'Line'> | null>(null);
  const vwapRef = useRef<ISeriesApi<'Line'> | null>(null);
  const rsiRef = useRef<ISeriesApi<'Line'> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);

  // TA & Chart Tool States
  const [magnetOn, setMagnetOn] = useState(true);
  const [heatmapOn, setHeatmapOn] = useState(true);
  const [drawLineMode, setDrawLineMode] = useState(false);
  const [linePrices, setLinePrices] = useState<number[]>([]);

  const [showEma20, setShowEma20] = useState(true);
  const [showEma50, setShowEma50] = useState(false);
  const [showSma200, setShowSma200] = useState(false);
  const [showBB, setShowBB] = useState(false);
  const [showVwap, setShowVwap] = useState(false);
  const [showRsi, setShowRsi] = useState(false);

  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);

  const drawLineModeRef = useRef(drawLineMode);
  drawLineModeRef.current = drawLineMode;

  const orderBookRef = useRef(orderBook);
  orderBookRef.current = orderBook;

  const heatmapOnRef = useRef(heatmapOn);
  heatmapOnRef.current = heatmapOn;

  const externalLinks = useMemo(() => getAssetExternalLinks(pair), [pair]);

  const drawHeatmap = useCallback(() => {
    const canvas = heatmapCanvasRef.current;
    const series = candleSeriesRef.current;
    const container = containerRef.current;
    if (!canvas || !series || !container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    if (!heatmapOnRef.current) return;

    const book = orderBookRef.current;
    const allLevels = [...book.asks, ...book.bids];
    if (allLevels.length === 0) return;

    const maxSize = Math.max(...allLevels.map((l) => l.size), 1e-9);
    const chartPlotWidth = Math.max(120, width - 68);

    const drawSide = (
      levels: typeof book.asks,
      rgb: string,
      edgeRgb: string,
    ) => {
      for (const lvl of levels) {
        const y = series.priceToCoordinate(lvl.price);
        if (y === null || y < 0 || y > height) continue;

        const intensity = Math.min(1, Math.max(0.12, lvl.size / maxSize));
        const bandHeight = Math.max(4, Math.min(14, 4 + intensity * 8));
        const barWidth = Math.max(36, intensity * chartPlotWidth * 0.55);

        const grad = ctx.createLinearGradient(chartPlotWidth - barWidth, y, chartPlotWidth, y);
        grad.addColorStop(0, `rgba(${rgb}, 0.02)`);
        grad.addColorStop(0.6, `rgba(${rgb}, ${(0.12 + intensity * 0.22).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${edgeRgb}, ${(0.28 + intensity * 0.35).toFixed(3)})`);

        ctx.fillStyle = grad;
        ctx.fillRect(chartPlotWidth - barWidth, y - bandHeight / 2, barWidth, bandHeight);
      }
    };

    drawSide(book.asks, '244, 63, 94', '251, 113, 133');
    drawSide(book.bids, '16, 185, 129', '52, 211, 153');
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const precision = pair.price < 1 ? 4 : pair.price < 20 ? 3 : 2;
    const minMove = Number((1 / Math.pow(10, precision)).toFixed(precision));

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#0b101b' },
        textColor: '#cbd5e1',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(51, 65, 85, 0.38)', style: LineStyle.Dotted },
        horzLines: { color: 'rgba(51, 65, 85, 0.38)', style: LineStyle.Dotted },
      },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: {
          color: 'rgba(56, 189, 248, 0.6)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#0f172a',
        },
        horzLine: {
          color: 'rgba(56, 189, 248, 0.6)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#0f172a',
        },
      },
      rightPriceScale: {
        borderColor: 'rgba(51, 65, 85, 0.8)',
        scaleMargins: { top: 0.08, bottom: 0.18 },
      },
      timeScale: {
        borderColor: 'rgba(51, 65, 85, 0.8)',
        timeVisible: true,
        secondsVisible: false,
      },
      autoSize: true,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#f43f5e',
      borderUpColor: '#10b981',
      borderDownColor: '#f43f5e',
      wickUpColor: '#10b981',
      wickDownColor: '#f43f5e',
      priceFormat: { type: 'price', precision, minMove },
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.84, bottom: 0 },
    });

    const ema20 = chart.addSeries(LineSeries, {
      color: '#38bdf8',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const ema50 = chart.addSeries(LineSeries, {
      color: '#f59e0b',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const sma200 = chart.addSeries(LineSeries, {
      color: '#a855f7',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const bbUpper = chart.addSeries(LineSeries, {
      color: 'rgba(148, 163, 184, 0.65)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const bbLower = chart.addSeries(LineSeries, {
      color: 'rgba(148, 163, 184, 0.65)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const vwap = chart.addSeries(LineSeries, {
      color: '#eab308',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const rsi = chart.addSeries(LineSeries, {
      color: '#ec4899',
      lineWidth: 1,
      priceScaleId: 'rsi',
      priceLineVisible: false,
      lastValueVisible: true,
    });
    rsi.priceScale().applyOptions({
      scaleMargins: { top: 0.78, bottom: 0.02 },
    });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData) {
        setHoveredCandle(null);
        return;
      }
      const data = param.seriesData.get(candleSeries) as
        | { open: number; high: number; low: number; close: number }
        | undefined;
      if (data) {
        setHoveredCandle({
          time: Number(param.time),
          open: data.open,
          high: data.high,
          low: data.low,
          close: data.close,
          volume: 0,
        });
      }
    });

    chart.subscribeClick((param) => {
      if (!drawLineModeRef.current || !param.point) return;
      const clickedPrice = candleSeries.coordinateToPrice(param.point.y);
      if (clickedPrice !== null && Number.isFinite(clickedPrice)) {
        setLinePrices((prev) => [...prev, Number(clickedPrice)]);
        setDrawLineMode(false);
      }
    });

    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      requestAnimationFrame(drawHeatmap);
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    ema20Ref.current = ema20;
    ema50Ref.current = ema50;
    sma200Ref.current = sma200;
    bbUpperRef.current = bbUpper;
    bbLowerRef.current = bbLower;
    vwapRef.current = vwap;
    rsiRef.current = rsi;

    return () => {
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [pair.symbol, drawHeatmap]);

  // Update Crosshair Magnet mode dynamically
  useEffect(() => {
    chartRef.current?.applyOptions({
      crosshair: {
        mode: magnetOn ? CrosshairMode.Magnet : CrosshairMode.Normal,
      },
    });
  }, [magnetOn]);

  // Sync horizontal S/R price lines
  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;
    for (const pl of priceLinesRef.current) {
      series.removePriceLine(pl);
    }
    priceLinesRef.current = linePrices.map((p, idx) =>
      series.createPriceLine({
        price: p,
        color: '#38bdf8',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `S/R ${idx + 1}`,
      }),
    );
  }, [linePrices, pair.symbol]);

  // Sync candles & TA indicators
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current || candles.length === 0) return;

    candleSeriesRef.current.setData(
      candles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );

    volumeSeriesRef.current.setData(
      candles.map((c) => ({
        time: c.time as Time,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(16, 185, 129, 0.26)' : 'rgba(244, 63, 94, 0.26)',
      })),
    );

    ema20Ref.current?.setData(
      showEma20
        ? computeEMA(candles, 20).map((p) => ({ time: p.time as Time, value: p.value }))
        : [],
    );
    ema50Ref.current?.setData(
      showEma50
        ? computeEMA(candles, 50).map((p) => ({ time: p.time as Time, value: p.value }))
        : [],
    );
    sma200Ref.current?.setData(
      showSma200
        ? computeSMA(candles, 200).map((p) => ({ time: p.time as Time, value: p.value }))
        : [],
    );

    if (showBB) {
      const bb = computeBollingerBands(candles, 20, 2);
      bbUpperRef.current?.setData(bb.upper.map((p) => ({ time: p.time as Time, value: p.value })));
      bbLowerRef.current?.setData(bb.lower.map((p) => ({ time: p.time as Time, value: p.value })));
    } else {
      bbUpperRef.current?.setData([]);
      bbLowerRef.current?.setData([]);
    }

    vwapRef.current?.setData(
      showVwap ? computeVWAP(candles).map((p) => ({ time: p.time as Time, value: p.value })) : [],
    );

    rsiRef.current?.setData(
      showRsi ? computeRSI(candles, 14).map((p) => ({ time: p.time as Time, value: p.value })) : [],
    );

    chartRef.current?.timeScale().fitContent();
    requestAnimationFrame(drawHeatmap);
  }, [candles, showEma20, showEma50, showSma200, showBB, showVwap, showRsi, drawHeatmap]);

  // Redraw heatmap on orderBook or toggle change
  useEffect(() => {
    requestAnimationFrame(drawHeatmap);
  }, [orderBook, heatmapOn, drawHeatmap]);

  const up = pair.change24h >= 0;
  const activeCandle = hoveredCandle ?? candles[candles.length - 1];

  return (
    <section className="flex h-full flex-col rounded-xl border border-slate-800/80 bg-[#0b101b]">
      {/* Instrument Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-mono text-base font-bold text-slate-100">
                {pair.base}/{pair.quote}
              </h1>
              <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                {pair.name}
              </span>
              {pair.sector === 'India MCX' && (
                <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                  INDIA MCX
                </span>
              )}
              {pair.marketCapRank && (
                <span className="rounded border border-slate-700/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                  Rank #{pair.marketCapRank}
                </span>
              )}
            </div>
          </div>

          <div className="font-mono tabular-nums">
            <span className={`text-base font-bold ${up ? 'text-emerald-400' : 'text-rose-400'}`}>
              {formatAssetPrice(pair.price, currency, pair.quote)}
            </span>
          </div>

          <div className="hidden items-center gap-4 font-mono text-[11px] tabular-nums md:flex">
            <div>
              <span className="block text-[10px] text-slate-500">24h</span>
              <span className={up ? 'text-emerald-400' : 'text-rose-400'}>
                {up ? '+' : ''}
                {pair.change24h.toFixed(2)}%
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-slate-500">High</span>
              <span className="text-slate-200">
                {formatAssetPrice(pair.high24h, currency, pair.quote)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-slate-500">Low</span>
              <span className="text-slate-200">
                {formatAssetPrice(pair.low24h, currency, pair.quote)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-slate-500">Vol 24h</span>
              <span className="text-slate-200">{formatMoney(pair.volume24h, currency, true)}</span>
            </div>
          </div>
        </div>

        {/* Timeframe Switcher */}
        <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#06080d] p-0.5">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => onChangeTimeframe(tf)}
              className={`cursor-pointer rounded px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                timeframe === tf
                  ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* TA Toolbar, Magnet, Order Book Heatmap & External Links */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 bg-[#080c14] px-4 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <button
            type="button"
            onClick={() => setMagnetOn((v) => !v)}
            title="Snap crosshair strictly to candle OHLC values"
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 transition-colors ${
              magnetOn
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Magnet className="h-3 w-3" />
            Magnet {magnetOn ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => setHeatmapOn((v) => !v)}
            title="Overlay Order Book Liquidity Heatmap on chart"
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 transition-colors ${
              heatmapOn
                ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Flame className="h-3 w-3" />
            Heatmap {heatmapOn ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => setDrawLineMode((v) => !v)}
            title="Click chart to place Support/Resistance horizontal line"
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 transition-colors ${
              drawLineMode
                ? 'bg-sky-500 text-slate-950 font-semibold'
                : 'border border-slate-700/80 text-slate-300 hover:border-sky-500/40'
            }`}
          >
            <Minus className="h-3 w-3" />
            {drawLineMode ? 'Click Chart...' : '+ S/R Line'}
          </button>

          {linePrices.length > 0 && (
            <button
              type="button"
              onClick={() => setLinePrices([])}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3 w-3" />
              Clear ({linePrices.length})
            </button>
          )}

          <span className="text-slate-700">|</span>

          {[
            { label: 'EMA20', active: showEma20, toggle: () => setShowEma20((v) => !v), cls: 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/40' },
            { label: 'EMA50', active: showEma50, toggle: () => setShowEma50((v) => !v), cls: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40' },
            { label: 'SMA200', active: showSma200, toggle: () => setShowSma200((v) => !v), cls: 'bg-purple-500/15 text-purple-300 ring-1 ring-purple-500/40' },
            { label: 'BB(20,2)', active: showBB, toggle: () => setShowBB((v) => !v), cls: 'bg-slate-700/50 text-slate-200 ring-1 ring-slate-500/50' },
            { label: 'VWAP', active: showVwap, toggle: () => setShowVwap((v) => !v), cls: 'bg-yellow-500/15 text-yellow-300 ring-1 ring-yellow-500/40' },
            { label: 'RSI(14)', active: showRsi, toggle: () => setShowRsi((v) => !v), cls: 'bg-pink-500/15 text-pink-300 ring-1 ring-pink-500/40' },
          ].map((ind) => (
            <button
              key={ind.label}
              type="button"
              onClick={ind.toggle}
              className={`cursor-pointer rounded px-2 py-0.5 transition-colors ${
                ind.active ? ind.cls : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {ind.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {externalLinks.map((link) => (
            <a
              key={link.label}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded border border-slate-800 bg-[#0b101b] px-2 py-0.5 text-slate-300 transition-colors hover:border-sky-500/40 hover:text-sky-300"
            >
              <span>{link.label}</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          ))}
        </div>
      </div>

      {/* Live OHLCV Crosshair Readout Bar */}
      {activeCandle && (
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-800/40 bg-[#090d16] px-4 py-1 font-mono text-[11px] tabular-nums">
          <span className="text-slate-400">
            O <strong className="text-slate-100">{formatAssetPrice(activeCandle.open, currency, pair.quote)}</strong>
          </span>
          <span className="text-slate-400">
            H <strong className="text-emerald-400">{formatAssetPrice(activeCandle.high, currency, pair.quote)}</strong>
          </span>
          <span className="text-slate-400">
            L <strong className="text-rose-400">{formatAssetPrice(activeCandle.low, currency, pair.quote)}</strong>
          </span>
          <span className="text-slate-400">
            C{' '}
            <strong
              className={
                activeCandle.close >= activeCandle.open ? 'text-emerald-400' : 'text-rose-400'
              }
            >
              {formatAssetPrice(activeCandle.close, currency, pair.quote)}
            </strong>
          </span>
          {heatmapOn && (
            <span className="ml-auto text-[10px] text-amber-300/90">
              ● Order Book Liquidity Heatmap Active
            </span>
          )}
        </div>
      )}

      {/* Chart + Synchronized Heatmap Canvas */}
      <div className={`relative min-h-[380px] flex-1 p-1 ${drawLineMode ? 'cursor-crosshair' : ''}`}>
        <div ref={containerRef} className="h-full min-h-[380px] w-full" />
        <canvas
          ref={heatmapCanvasRef}
          className="pointer-events-none absolute inset-1 z-10"
          aria-hidden="true"
        />
      </div>
    </section>
  );
};
