import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  ISeriesMarkersPluginApi,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  SeriesMarker,
  Time,
  createChart,
  createSeriesMarkers,
} from 'lightweight-charts';
import {
  ExternalLink,
  Flame,
  Layers,
  Magnet,
  Maximize2,
  Minimize2,
  Minus,
  RotateCcw,
  Ruler,
  Sliders,
  Trash2,
  TrendingDown,
  TrendingUp,
  ZoomIn,
  ZoomOut,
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
  computeBullBearSignals,
  computeEMA,
  computeMACD,
  computeMarketBias,
  computeRSI,
  computeSMA,
  computeVWAP,
  findOrderBookWalls,
} from '../engine/indicators';

export type ChartStyle = 'candles' | 'hollow' | 'bars' | 'area' | 'line';
export type DrawingTool = 'cursor' | 'hline' | 'trendline' | 'measure' | 'fib';

interface Point2D {
  time: number;
  price: number;
}

interface TrendlineDrawing {
  p1: Point2D;
  p2: Point2D;
}

interface CandlestickChartProps {
  pair: MarketPair;
  candles: Candle[];
  orderBook: OrderBookSnapshot;
  timeframe: Timeframe;
  currency: DisplayCurrency;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onChangeTimeframe: (tf: Timeframe) => void;
}

const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d'];
const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  pair,
  candles,
  orderBook,
  timeframe,
  currency,
  isFullscreen = false,
  onToggleFullscreen,
  onChangeTimeframe,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<
    'Candlestick' | 'Bar' | 'Area' | 'Line'
  > | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const ema20Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema50Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const sma200Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const bbUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbLowerRef = useRef<ISeriesApi<'Line'> | null>(null);
  const vwapRef = useRef<ISeriesApi<'Line'> | null>(null);
  const rsiRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdLineRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdSignalRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdHistRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  const manualPriceLinesRef = useRef<IPriceLine[]>([]);
  const obWallLinesRef = useRef<IPriceLine[]>([]);
  const fibLinesRef = useRef<IPriceLine[]>([]);

  // Chart Modes & Tools
  const [chartStyle, setChartStyle] = useState<ChartStyle>('candles');
  const [logScale, setLogScale] = useState(false);
  const [magnetOn, setMagnetOn] = useState(true);
  const [heatmapOn, setHeatmapOn] = useState(true);
  const [obWallsOn, setObWallsOn] = useState(true);
  const [signalsOn, setSignalsOn] = useState(true);
  const [activeTool, setActiveTool] = useState<DrawingTool>('cursor');
  const [pendingPoint, setPendingPoint] = useState<Point2D | null>(null);

  // Drawings
  const [hLines, setHLines] = useState<number[]>([]);
  const [trendlines, setTrendlines] = useState<TrendlineDrawing[]>([]);
  const [measures, setMeasures] = useState<TrendlineDrawing[]>([]);
  const [fibRange, setFibRange] = useState<TrendlineDrawing | null>(null);

  // Indicators
  const [showEma20, setShowEma20] = useState(true);
  const [showEma50, setShowEma50] = useState(true);
  const [showSma200, setShowSma200] = useState(false);
  const [showBB, setShowBB] = useState(false);
  const [showVwap, setShowVwap] = useState(true);
  const [showRsi, setShowRsi] = useState(false);
  const [showMacd, setShowMacd] = useState(false);
  const [activePreset, setActivePreset] = useState<string>('Intraday');

  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);

  // Refs for callbacks
  const candlesRef = useRef(candles);
  candlesRef.current = candles;
  const orderBookRef = useRef(orderBook);
  orderBookRef.current = orderBook;
  const heatmapOnRef = useRef(heatmapOn);
  heatmapOnRef.current = heatmapOn;
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;
  const pendingPointRef = useRef(pendingPoint);
  pendingPointRef.current = pendingPoint;
  const trendlinesRef = useRef(trendlines);
  trendlinesRef.current = trendlines;
  const measuresRef = useRef(measures);
  measuresRef.current = measures;
  const quoteRef = useRef(pair.quote);
  quoteRef.current = pair.quote;
  const currencyRef = useRef(currency);
  currencyRef.current = currency;
  const needsFitRef = useRef(true);

  const externalLinks = useMemo(() => getAssetExternalLinks(pair), [pair]);
  const marketBias = useMemo(() => computeMarketBias(candles, orderBook), [candles, orderBook]);
  const bullBearSignals = useMemo(() => computeBullBearSignals(candles), [candles]);
  const latestSignal = bullBearSignals[bullBearSignals.length - 1] ?? null;

  useEffect(() => {
    needsFitRef.current = true;
  }, [pair.symbol, timeframe, chartStyle]);

  const drawOverlay = useCallback(() => {
    const canvas = overlayCanvasRef.current;
    const series = mainSeriesRef.current;
    const chart = chartRef.current;
    const container = containerRef.current;
    if (!canvas || !series || !chart || !container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    const chartPlotWidth = Math.max(120, width - 74);

    // 1. Order-Book Liquidity Heatmap
    if (heatmapOnRef.current) {
      const book = orderBookRef.current;
      const allLevels = [...book.asks, ...book.bids];
      if (allLevels.length > 0) {
        const maxSize = Math.max(...allLevels.map((l) => l.size), 1e-9);
        const drawSide = (levels: typeof book.asks, rgb: string, edgeRgb: string) => {
          for (const lvl of levels) {
            const y = series.priceToCoordinate(lvl.price);
            if (y === null || y < 0 || y > height) continue;
            const intensity = Math.min(1, Math.max(0.14, lvl.size / maxSize));
            const bandHeight = Math.max(5, Math.min(14, 5 + intensity * 8));
            const barWidth = Math.max(40, intensity * chartPlotWidth * 0.48);

            const grad = ctx.createLinearGradient(chartPlotWidth - barWidth, y, chartPlotWidth, y);
            grad.addColorStop(0, `rgba(${rgb}, 0.02)`);
            grad.addColorStop(0.6, `rgba(${rgb}, ${(0.14 + intensity * 0.22).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${edgeRgb}, ${(0.3 + intensity * 0.35).toFixed(3)})`);
            ctx.fillStyle = grad;
            ctx.fillRect(chartPlotWidth - barWidth, y - bandHeight / 2, barWidth, bandHeight);
          }
        };
        drawSide(book.asks, '242, 54, 69', '255, 107, 122');
        drawSide(book.bids, '8, 153, 129', '52, 211, 153');
      }
    }

    const timeScale = chart.timeScale();

    // 2. Trendlines
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = '#2962ff';
    for (const tl of trendlinesRef.current) {
      const x1 = timeScale.timeToCoordinate(tl.p1.time as Time);
      const y1 = series.priceToCoordinate(tl.p1.price);
      const x2 = timeScale.timeToCoordinate(tl.p2.time as Time);
      const y2 = series.priceToCoordinate(tl.p2.price);
      if (x1 === null || y1 === null || x2 === null || y2 === null) continue;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.fillStyle = '#60a5fa';
      ctx.beginPath();
      ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
      ctx.arc(x2, y2, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Price Measure Boxes
    for (const m of measuresRef.current) {
      const x1 = timeScale.timeToCoordinate(m.p1.time as Time);
      const y1 = series.priceToCoordinate(m.p1.price);
      const x2 = timeScale.timeToCoordinate(m.p2.time as Time);
      const y2 = series.priceToCoordinate(m.p2.price);
      if (x1 === null || y1 === null || x2 === null || y2 === null) continue;

      const isUp = m.p2.price >= m.p1.price;
      const pct = m.p1.price > 0 ? ((m.p2.price - m.p1.price) / m.p1.price) * 100 : 0;
      const diff = m.p2.price - m.p1.price;

      ctx.fillStyle = isUp ? 'rgba(8, 153, 129, 0.16)' : 'rgba(242, 54, 69, 0.16)';
      ctx.strokeStyle = isUp ? '#089981' : '#f23645';
      ctx.lineWidth = 1.25;

      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.max(20, Math.abs(x2 - x1));
      const rh = Math.max(20, Math.abs(y2 - y1));
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);

      const label = `${diff >= 0 ? '+' : ''}${formatAssetPrice(diff, currencyRef.current, quoteRef.current)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
      ctx.font = '600 11px JetBrains Mono, monospace';
      const tw = ctx.measureText(label).width + 14;
      const lx = Math.min(width - tw - 80, rx + rw / 2 - tw / 2);
      const ly = Math.max(8, ry - 24);
      ctx.fillStyle = isUp ? '#089981' : '#f23645';
      ctx.fillRect(lx, ly, tw, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, lx + 7, ly + 14);
    }
  }, []);

  // Build Chart & Main Series on symbol or chartStyle change
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const precision = pair.price < 1 ? 4 : pair.price < 20 ? 3 : 2;
    const minMove = Number((1 / Math.pow(10, precision)).toFixed(precision));

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#131722' },
        textColor: '#d1d4dc',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.7)', style: LineStyle.Solid },
        horzLines: { color: 'rgba(42, 46, 57, 0.7)', style: LineStyle.Solid },
      },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: {
          color: 'rgba(41, 98, 255, 0.7)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#2962ff',
        },
        horzLine: {
          color: 'rgba(41, 98, 255, 0.7)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#2962ff',
        },
      },
      rightPriceScale: {
        borderColor: '#2a2e39',
        scaleMargins: { top: 0.08, bottom: 0.2 },
      },
      timeScale: {
        borderColor: '#2a2e39',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
      autoSize: true,
    });

    let mainSeries: ISeriesApi<'Candlestick' | 'Bar' | 'Area' | 'Line'>;
    if (chartStyle === 'bars') {
      mainSeries = chart.addSeries(BarSeries, {
        upColor: '#089981',
        downColor: '#f23645',
        priceFormat: { type: 'price', precision, minMove },
      });
    } else if (chartStyle === 'area') {
      mainSeries = chart.addSeries(AreaSeries, {
        lineColor: '#2962ff',
        topColor: 'rgba(41, 98, 255, 0.35)',
        bottomColor: 'rgba(41, 98, 255, 0.02)',
        lineWidth: 2,
        priceFormat: { type: 'price', precision, minMove },
      });
    } else if (chartStyle === 'line') {
      mainSeries = chart.addSeries(LineSeries, {
        color: '#2962ff',
        lineWidth: 2,
        priceFormat: { type: 'price', precision, minMove },
      });
    } else {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: chartStyle === 'hollow' ? 'transparent' : '#089981',
        downColor: '#f23645',
        borderUpColor: '#089981',
        borderDownColor: '#f23645',
        wickUpColor: '#089981',
        wickDownColor: '#f23645',
        priceFormat: { type: 'price', precision, minMove },
      });
    }

    markersPluginRef.current = createSeriesMarkers(mainSeries, []);

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.85, bottom: 0 },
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
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const bbUpper = chart.addSeries(LineSeries, {
      color: 'rgba(148, 163, 184, 0.75)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const bbLower = chart.addSeries(LineSeries, {
      color: 'rgba(148, 163, 184, 0.75)',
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
    rsi.priceScale().applyOptions({ scaleMargins: { top: 0.78, bottom: 0.02 } });

    const macdLine = chart.addSeries(LineSeries, {
      color: '#38bdf8',
      lineWidth: 1,
      priceScaleId: 'macd',
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const macdSignal = chart.addSeries(LineSeries, {
      color: '#f59e0b',
      lineWidth: 1,
      priceScaleId: 'macd',
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const macdHist = chart.addSeries(HistogramSeries, {
      priceScaleId: 'macd',
      priceLineVisible: false,
      lastValueVisible: false,
    });
    macdHist.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0.02 } });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoveredCandle(null);
        return;
      }
      const found = candlesRef.current.find((c) => c.time === Number(param.time));
      setHoveredCandle(found ?? null);
    });

    chart.subscribeClick((param) => {
      const tool = activeToolRef.current;
      if (tool === 'cursor' || !param.point) return;

      const clickedPrice = mainSeries.coordinateToPrice(param.point.y);
      if (clickedPrice === null || !Number.isFinite(clickedPrice)) return;

      if (tool === 'hline') {
        setHLines((prev) => [...prev, Number(clickedPrice)]);
        setActiveTool('cursor');
        return;
      }

      const clickedTime =
        param.time !== undefined
          ? Number(param.time)
          : candlesRef.current[candlesRef.current.length - 1]?.time;
      if (!clickedTime) return;

      const pt: Point2D = { time: clickedTime, price: Number(clickedPrice) };
      const first = pendingPointRef.current;
      if (!first) {
        setPendingPoint(pt);
      } else {
        if (tool === 'trendline') {
          setTrendlines((prev) => [...prev, { p1: first, p2: pt }]);
        } else if (tool === 'measure') {
          setMeasures((prev) => [...prev, { p1: first, p2: pt }]);
        } else if (tool === 'fib') {
          setFibRange({ p1: first, p2: pt });
        }
        setPendingPoint(null);
        setActiveTool('cursor');
      }
    });

    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      requestAnimationFrame(drawOverlay);
    });

    chartRef.current = chart;
    mainSeriesRef.current = mainSeries;
    volumeSeriesRef.current = volumeSeries;
    ema20Ref.current = ema20;
    ema50Ref.current = ema50;
    sma200Ref.current = sma200;
    bbUpperRef.current = bbUpper;
    bbLowerRef.current = bbLower;
    vwapRef.current = vwap;
    rsiRef.current = rsi;
    macdLineRef.current = macdLine;
    macdSignalRef.current = macdSignal;
    macdHistRef.current = macdHist;

    return () => {
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      markersPluginRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [pair.symbol, chartStyle, drawOverlay]);

  // Crosshair Magnet & Log Scale options
  useEffect(() => {
    chartRef.current?.applyOptions({
      crosshair: {
        mode: magnetOn ? CrosshairMode.Magnet : CrosshairMode.Normal,
      },
      rightPriceScale: {
        mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
      },
    });
  }, [magnetOn, logScale]);

  // Manual S/R Horizontal Lines
  useEffect(() => {
    const series = mainSeriesRef.current;
    if (!series) return;
    for (const pl of manualPriceLinesRef.current) series.removePriceLine(pl);
    manualPriceLinesRef.current = hLines.map((p, idx) =>
      series.createPriceLine({
        price: p,
        color: '#2962ff',
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `S/R ${idx + 1}`,
      }),
    );
  }, [hLines, pair.symbol, chartStyle]);

  // Order-Book Buy/Sell Wall Lines
  useEffect(() => {
    const series = mainSeriesRef.current;
    if (!series) return;
    for (const pl of obWallLinesRef.current) series.removePriceLine(pl);
    if (!obWallsOn) {
      obWallLinesRef.current = [];
      return;
    }
    const { buyWalls, sellWalls } = findOrderBookWalls(orderBook);
    obWallLinesRef.current = [
      ...buyWalls.map((w) =>
        series.createPriceLine({
          price: w.price,
          color: 'rgba(8, 153, 129, 0.85)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: `BUY WALL (${w.size.toFixed(2)})`,
        }),
      ),
      ...sellWalls.map((w) =>
        series.createPriceLine({
          price: w.price,
          color: 'rgba(242, 54, 69, 0.85)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: `SELL WALL (${w.size.toFixed(2)})`,
        }),
      ),
    ];
  }, [orderBook, obWallsOn, pair.symbol, chartStyle]);

  // Fibonacci Retracement Price Lines
  useEffect(() => {
    const series = mainSeriesRef.current;
    if (!series) return;
    for (const pl of fibLinesRef.current) series.removePriceLine(pl);
    if (!fibRange) {
      fibLinesRef.current = [];
      return;
    }
    const high = Math.max(fibRange.p1.price, fibRange.p2.price);
    const low = Math.min(fibRange.p1.price, fibRange.p2.price);
    const diff = high - low;
    fibLinesRef.current = FIB_LEVELS.map((lvl) => {
      const price = high - diff * lvl;
      return series.createPriceLine({
        price,
        color: lvl === 0.618 || lvl === 0.5 ? '#f59e0b' : 'rgba(148, 163, 184, 0.7)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `Fib ${(lvl * 100).toFixed(1)}%`,
      });
    });
  }, [fibRange, pair.symbol, chartStyle]);

  // Sync Candles, Indicators & Bull/Bear Crossover Markers
  useEffect(() => {
    const mainSeries = mainSeriesRef.current;
    if (!mainSeries || !volumeSeriesRef.current || candles.length === 0) return;

    if (chartStyle === 'area' || chartStyle === 'line') {
      mainSeries.setData(
        candles.map((c) => ({ time: c.time as Time, value: c.close })),
      );
    } else {
      mainSeries.setData(
        candles.map((c) => ({
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        })),
      );
    }

    volumeSeriesRef.current.setData(
      candles.map((c) => ({
        time: c.time as Time,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(8, 153, 129, 0.32)' : 'rgba(242, 54, 69, 0.32)',
      })),
    );

    const ema20Data = computeEMA(candles, 20);
    const ema50Data = computeEMA(candles, 50);

    ema20Ref.current?.setData(
      showEma20 ? ema20Data.map((p) => ({ time: p.time as Time, value: p.value })) : [],
    );
    ema50Ref.current?.setData(
      showEma50 ? ema50Data.map((p) => ({ time: p.time as Time, value: p.value })) : [],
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

    if (showMacd) {
      const macd = computeMACD(candles, 12, 26, 9);
      macdLineRef.current?.setData(macd.macd.map((p) => ({ time: p.time as Time, value: p.value })));
      macdSignalRef.current?.setData(
        macd.signal.map((p) => ({ time: p.time as Time, value: p.value })),
      );
      macdHistRef.current?.setData(
        macd.histogram.map((p) => ({ time: p.time as Time, value: p.value, color: p.color })),
      );
    } else {
      macdLineRef.current?.setData([]);
      macdSignalRef.current?.setData([]);
      macdHistRef.current?.setData([]);
    }

    // Bullish / Bearish Signals
    if (markersPluginRef.current) {
      if (!signalsOn) {
        markersPluginRef.current.setMarkers([]);
      } else {
        const markers: SeriesMarker<Time>[] = bullBearSignals.map((sig) =>
          sig.type === 'BULL'
            ? {
                time: sig.time as Time,
                position: 'belowBar',
                color: '#089981',
                shape: 'arrowUp',
                text: '▲ BULL',
              }
            : {
                time: sig.time as Time,
                position: 'aboveBar',
                color: '#f23645',
                shape: 'arrowDown',
                text: '▼ BEAR',
              },
        );
        markersPluginRef.current.setMarkers(markers);
      }
    }

    if (needsFitRef.current) {
      chartRef.current?.timeScale().fitContent();
      needsFitRef.current = false;
    }
    requestAnimationFrame(drawOverlay);
  }, [
    candles,
    chartStyle,
    showEma20,
    showEma50,
    showSma200,
    showBB,
    showVwap,
    showRsi,
    showMacd,
    signalsOn,
    bullBearSignals,
    drawOverlay,
  ]);

  useEffect(() => {
    requestAnimationFrame(drawOverlay);
  }, [orderBook, heatmapOn, trendlines, measures, drawOverlay]);

  // Zoom & Reset Helpers
  const handleZoom = (factor: number) => {
    const ts = chartRef.current?.timeScale();
    const range = ts?.getVisibleLogicalRange();
    if (!ts || !range) return;
    const span = range.to - range.from;
    const center = (range.from + range.to) / 2;
    const newSpan = Math.max(10, span * factor);
    ts.setVisibleLogicalRange({
      from: center - newSpan / 2,
      to: center + newSpan / 2,
    });
  };

  const handleResetView = () => {
    chartRef.current?.timeScale().fitContent();
    chartRef.current?.priceScale('right').applyOptions({ autoScale: true });
    requestAnimationFrame(drawOverlay);
  };

  const applyPreset = (preset: 'Scalping' | 'Intraday' | 'Swing' | 'Macro') => {
    setActivePreset(preset);
    if (preset === 'Scalping') {
      onChangeTimeframe('1m');
      setShowEma20(true);
      setShowEma50(false);
      setShowSma200(false);
      setShowVwap(true);
      setShowBB(false);
      setShowRsi(false);
      setShowMacd(false);
      setHeatmapOn(true);
      setObWallsOn(true);
      setMagnetOn(true);
      setLogScale(false);
    } else if (preset === 'Intraday') {
      onChangeTimeframe('15m');
      setShowEma20(true);
      setShowEma50(true);
      setShowSma200(false);
      setShowVwap(true);
      setShowBB(false);
      setShowRsi(true);
      setShowMacd(false);
      setHeatmapOn(true);
      setObWallsOn(true);
      setMagnetOn(true);
      setLogScale(false);
    } else if (preset === 'Swing') {
      onChangeTimeframe('4h');
      setShowEma20(true);
      setShowEma50(true);
      setShowSma200(true);
      setShowVwap(false);
      setShowBB(true);
      setShowRsi(false);
      setShowMacd(true);
      setSignalsOn(true);
      setLogScale(false);
    } else {
      onChangeTimeframe('1d');
      setShowEma20(false);
      setShowEma50(true);
      setShowSma200(true);
      setShowVwap(false);
      setShowBB(false);
      setShowRsi(false);
      setShowMacd(false);
      setHeatmapOn(false);
      setLogScale(true);
    }
  };

  const clearAllDrawings = () => {
    setHLines([]);
    setTrendlines([]);
    setMeasures([]);
    setFibRange(null);
    setPendingPoint(null);
    setActiveTool('cursor');
  };

  const up = pair.change24h >= 0;
  const activeCandle = hoveredCandle ?? candles[candles.length - 1];
  const hasDrawings = hLines.length > 0 || trendlines.length > 0 || measures.length > 0 || !!fibRange;

  return (
    <section className="flex h-full flex-col rounded-xl border border-[#2a2e39] bg-[#131722] shadow-lg">
      {/* Row 1: Instrument Header + Timeframes + Presets + Zoom/Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2a2e39] bg-[#1e222d] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <h1 className="font-mono text-base font-bold text-white">
              {pair.base}/{pair.quote}
            </h1>
            <span className="rounded bg-[#2a2e39] px-2 py-0.5 text-xs font-medium text-slate-200">
              {pair.name}
            </span>
            {pair.sector === 'India MCX' && (
              <span className="rounded border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-200">
                INDIA MCX
              </span>
            )}
          </div>

          <span className={`font-mono text-base font-bold tabular-nums ${up ? 'text-[#089981]' : 'text-[#f23645]'}`}>
            {formatAssetPrice(pair.price, currency, pair.quote)}
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-xs font-semibold ${
              marketBias.bias === 'BULLISH'
                ? 'bg-[#089981]/20 text-emerald-300 ring-1 ring-[#089981]/50'
                : marketBias.bias === 'BEARISH'
                  ? 'bg-[#f23645]/20 text-rose-300 ring-1 ring-[#f23645]/50'
                  : 'bg-slate-700/50 text-slate-200'
            }`}
            title={marketBias.reason}
          >
            {marketBias.bias === 'BULLISH' ? (
              <TrendingUp className="h-3.5 w-3.5" />
            ) : marketBias.bias === 'BEARISH' ? (
              <TrendingDown className="h-3.5 w-3.5" />
            ) : null}
            {marketBias.bias} · Bid {marketBias.bidPct.toFixed(0)}% / Ask {marketBias.askPct.toFixed(0)}%
          </span>
        </div>

        {/* Right Controls: Timeframes + Chart Style + Zoom/Reset */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-md border border-[#2a2e39] bg-[#131722] p-0.5">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onChangeTimeframe(tf)}
                className={`cursor-pointer rounded px-2 py-1 font-mono text-xs font-semibold transition-colors ${
                  timeframe === tf
                    ? 'bg-[#2962ff] text-white'
                    : 'text-slate-300 hover:bg-[#2a2e39] hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <select
            aria-label="Chart Style"
            value={chartStyle}
            onChange={(e) => setChartStyle(e.target.value as ChartStyle)}
            className="cursor-pointer rounded-md border border-[#2a2e39] bg-[#131722] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-[#2962ff]"
          >
            <option value="candles">Candles</option>
            <option value="hollow">Hollow</option>
            <option value="bars">Bars</option>
            <option value="area">Area</option>
            <option value="line">Line</option>
          </select>

          <div className="flex items-center gap-1 rounded-md border border-[#2a2e39] bg-[#131722] p-0.5">
            <button
              type="button"
              onClick={() => handleZoom(0.75)}
              title="Zoom In"
              aria-label="Zoom In"
              className="cursor-pointer rounded p-1 text-slate-200 hover:bg-[#2a2e39] hover:text-white"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleZoom(1.33)}
              title="Zoom Out"
              aria-label="Zoom Out"
              className="cursor-pointer rounded p-1 text-slate-200 hover:bg-[#2a2e39] hover:text-white"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              title="Reset Chart Zoom & Auto-Scale"
              className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-200 hover:bg-[#2a2e39] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => setLogScale((v) => !v)}
              className={`cursor-pointer rounded px-2 py-1 font-mono text-xs font-semibold ${
                logScale ? 'bg-[#2962ff] text-white' : 'text-slate-300 hover:bg-[#2a2e39]'
              }`}
            >
              {logScale ? 'LOG' : 'LIN'}
            </button>
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                title={isFullscreen ? 'Exit Full Chart' : 'Expand Full Chart'}
                aria-label="Toggle Full Chart"
                className="cursor-pointer rounded p-1 text-slate-200 hover:bg-[#2962ff] hover:text-white"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Pre-Defined Presets + Indicators + External Links */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2a2e39] bg-[#181c27] px-3.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
            <Sliders className="h-3.5 w-3.5 text-[#2962ff]" />
            Presets:
          </span>
          {(['Scalping', 'Intraday', 'Swing', 'Macro'] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => applyPreset(preset)}
              className={`cursor-pointer rounded px-2 py-0.5 text-xs font-medium transition-colors ${
                activePreset === preset
                  ? 'bg-[#2962ff] text-white'
                  : 'bg-[#1e222d] text-slate-200 hover:bg-[#2a2e39]'
              }`}
            >
              {preset}
            </button>
          ))}

          <span className="mx-1 text-slate-600">|</span>

          <button
            type="button"
            onClick={() => setHeatmapOn((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${
              heatmapOn
                ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50'
                : 'bg-[#1e222d] text-slate-300 hover:bg-[#2a2e39]'
            }`}
          >
            <Flame className="h-3 w-3" />
            Heatmap
          </button>

          <button
            type="button"
            onClick={() => setObWallsOn((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${
              obWallsOn
                ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50'
                : 'bg-[#1e222d] text-slate-300 hover:bg-[#2a2e39]'
            }`}
          >
            <Layers className="h-3 w-3" />
            OB Walls
          </button>

          <button
            type="button"
            onClick={() => setSignalsOn((v) => !v)}
            className={`cursor-pointer rounded px-2 py-0.5 text-xs font-medium ${
              signalsOn
                ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50'
                : 'bg-[#1e222d] text-slate-300 hover:bg-[#2a2e39]'
            }`}
          >
            Bull/Bear
          </button>

          <span className="mx-1 text-slate-600">|</span>

          {[
            { label: 'EMA20', active: showEma20, toggle: () => setShowEma20((v) => !v) },
            { label: 'EMA50', active: showEma50, toggle: () => setShowEma50((v) => !v) },
            { label: 'SMA200', active: showSma200, toggle: () => setShowSma200((v) => !v) },
            { label: 'BB', active: showBB, toggle: () => setShowBB((v) => !v) },
            { label: 'VWAP', active: showVwap, toggle: () => setShowVwap((v) => !v) },
            { label: 'RSI', active: showRsi, toggle: () => setShowRsi((v) => !v) },
            { label: 'MACD', active: showMacd, toggle: () => setShowMacd((v) => !v) },
          ].map((ind) => (
            <button
              key={ind.label}
              type="button"
              onClick={ind.toggle}
              className={`cursor-pointer rounded px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                ind.active
                  ? 'bg-[#2962ff]/25 text-sky-200 ring-1 ring-[#2962ff]/60'
                  : 'bg-[#1e222d] text-slate-300 hover:bg-[#2a2e39]'
              }`}
            >
              {ind.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {externalLinks.map((link) => (
            <a
              key={link.label}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded border border-[#2a2e39] bg-[#1e222d] px-2 py-0.5 text-slate-200 hover:border-[#2962ff] hover:text-white"
            >
              <span>{link.label}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      </div>

      {/* Row 3: Live Accurate OHLCV + Volume Readout */}
      {activeCandle && (
        <div className="flex flex-wrap items-center gap-4 border-b border-[#2a2e39] bg-[#131722] px-4 py-1.5 font-mono text-xs tabular-nums">
          <span className="text-slate-400">
            O <strong className="text-slate-100">{formatAssetPrice(activeCandle.open, currency, pair.quote)}</strong>
          </span>
          <span className="text-slate-400">
            H <strong className="text-[#089981]">{formatAssetPrice(activeCandle.high, currency, pair.quote)}</strong>
          </span>
          <span className="text-slate-400">
            L <strong className="text-[#f23645]">{formatAssetPrice(activeCandle.low, currency, pair.quote)}</strong>
          </span>
          <span className="text-slate-400">
            C{' '}
            <strong
              className={
                activeCandle.close >= activeCandle.open ? 'text-[#089981]' : 'text-[#f23645]'
              }
            >
              {formatAssetPrice(activeCandle.close, currency, pair.quote)}
            </strong>
          </span>
          <span className="text-slate-400">
            Vol <strong className="text-slate-200">{formatMoney(activeCandle.volume, currency, true)}</strong>
          </span>
          {signalsOn && latestSignal && (
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${
                latestSignal.type === 'BULL'
                  ? 'bg-[#089981]/25 text-emerald-300 ring-1 ring-[#089981]/50'
                  : 'bg-[#f23645]/25 text-rose-300 ring-1 ring-[#f23645]/50'
              }`}
            >
              {latestSignal.type === 'BULL' ? '▲ LAST BULL' : '▼ LAST BEAR'} @{' '}
              {formatAssetPrice(latestSignal.price, currency, pair.quote)}
              <span className="font-normal text-slate-300">
                ({bullBearSignals.filter((s) => s.type === 'BULL').length}B /{' '}
                {bullBearSignals.filter((s) => s.type === 'BEAR').length}S)
              </span>
            </span>
          )}
          {activeTool !== 'cursor' && (
            <span className="ml-auto rounded bg-[#2962ff]/20 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
              {pendingPoint
                ? `Click 2nd point to complete ${activeTool.toUpperCase()}`
                : `Tool: ${activeTool.toUpperCase()} — Click chart`}
            </span>
          )}
        </div>
      )}

      {/* Main Body: TradingView Left Drawing Toolbar + Chart Canvas */}
      <div className="flex min-h-[420px] flex-1">
        {/* Left Vertical Drawing Toolbar */}
        <div className="flex w-11 shrink-0 flex-col items-center gap-1.5 border-r border-[#2a2e39] bg-[#1e222d] py-2">
          <button
            type="button"
            onClick={() => setMagnetOn((v) => !v)}
            title={magnetOn ? 'Magnet ON (Snaps to OHLC)' : 'Magnet OFF'}
            aria-label="Toggle Magnet"
            className={`cursor-pointer rounded-md p-2 transition-colors ${
              magnetOn
                ? 'bg-[#089981]/25 text-emerald-300 ring-1 ring-[#089981]/60'
                : 'text-slate-300 hover:bg-[#2a2e39]'
            }`}
          >
            <Magnet className="h-4 w-4" />
          </button>

          <div className="my-0.5 h-px w-6 bg-[#2a2e39]" />

          <button
            type="button"
            onClick={() => {
              setActiveTool('hline');
              setPendingPoint(null);
            }}
            title="Horizontal S/R Line (1 click)"
            aria-label="Horizontal Line Tool"
            className={`cursor-pointer rounded-md p-2 transition-colors ${
              activeTool === 'hline'
                ? 'bg-[#2962ff] text-white'
                : 'text-slate-200 hover:bg-[#2a2e39]'
            }`}
          >
            <Minus className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTool('trendline');
              setPendingPoint(null);
            }}
            title="Trendline (2 clicks)"
            aria-label="Trendline Tool"
            className={`cursor-pointer rounded-md p-2 transition-colors ${
              activeTool === 'trendline'
                ? 'bg-[#2962ff] text-white'
                : 'text-slate-200 hover:bg-[#2a2e39]'
            }`}
          >
            <TrendingUp className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTool('measure');
              setPendingPoint(null);
            }}
            title="Price Range Measure (2 clicks)"
            aria-label="Measure Tool"
            className={`cursor-pointer rounded-md p-2 transition-colors ${
              activeTool === 'measure'
                ? 'bg-[#2962ff] text-white'
                : 'text-slate-200 hover:bg-[#2a2e39]'
            }`}
          >
            <Ruler className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTool('fib');
              setPendingPoint(null);
            }}
            title="Fibonacci Retracement 0-100% (2 clicks)"
            aria-label="Fibonacci Tool"
            className={`cursor-pointer rounded-md px-1.5 py-1.5 font-mono text-[10px] font-bold transition-colors ${
              activeTool === 'fib'
                ? 'bg-[#2962ff] text-white'
                : 'text-slate-200 hover:bg-[#2a2e39]'
            }`}
          >
            FIB
          </button>

          {hasDrawings && (
            <>
              <div className="my-0.5 h-px w-6 bg-[#2a2e39]" />
              <button
                type="button"
                onClick={clearAllDrawings}
                title="Clear All Drawings"
                aria-label="Clear Drawings"
                className="cursor-pointer rounded-md p-2 text-rose-400 hover:bg-[#f23645]/20"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        {/* Chart + Synchronized Overlay Canvas */}
        <div
          className={`relative flex-1 p-1 ${
            activeTool !== 'cursor' ? 'cursor-crosshair' : ''
          }`}
        >
          <div
            ref={containerRef}
            className={`h-full w-full ${isFullscreen ? 'min-h-[68vh]' : 'min-h-[420px]'}`}
          />
          <canvas
            ref={overlayCanvasRef}
            className="pointer-events-none absolute inset-1 z-10"
            aria-hidden="true"
          />
        </div>
      </div>
    </section>
  );
};
