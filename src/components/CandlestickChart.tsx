import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  IChartApi,
  ISeriesApi,
  LineSeries,
  Time,
  createChart,
} from 'lightweight-charts';
import { ExternalLink } from 'lucide-react';
import { Candle, DisplayCurrency, MarketPair, Timeframe } from '../types/trading';
import { formatAssetPrice, formatMoney } from '../services/marketData';
import { getAssetExternalLinks } from '../services/extensionsApi';
import { computeEMA, computeSMA } from '../engine/indicators';

interface CandlestickChartProps {
  pair: MarketPair;
  candles: Candle[];
  timeframe: Timeframe;
  currency: DisplayCurrency;
  onChangeTimeframe: (tf: Timeframe) => void;
}

const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d'];

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  pair,
  candles,
  timeframe,
  currency,
  onChangeTimeframe,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const ema20Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema50Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const sma200Ref = useRef<ISeriesApi<'Line'> | null>(null);

  const [showEma20, setShowEma20] = useState(true);
  const [showEma50, setShowEma50] = useState(false);
  const [showSma200, setShowSma200] = useState(false);

  const externalLinks = useMemo(() => getAssetExternalLinks(pair), [pair]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#0b101b' },
        textColor: '#94a3b8',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(30, 41, 59, 0.45)' },
        horzLines: { color: 'rgba(30, 41, 59, 0.45)' },
      },
      crosshair: {
        vertLine: { color: 'rgba(56, 189, 248, 0.45)', labelBackgroundColor: '#0f172a' },
        horzLine: { color: 'rgba(56, 189, 248, 0.45)', labelBackgroundColor: '#0f172a' },
      },
      rightPriceScale: {
        borderColor: 'rgba(30, 41, 59, 0.8)',
      },
      timeScale: {
        borderColor: 'rgba(30, 41, 59, 0.8)',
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
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });

    volumeSeries.priceScale().applyOptions({
      scaleMargins: {
        top: 0.82,
        bottom: 0,
      },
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

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    ema20Ref.current = ema20;
    ema50Ref.current = ema50;
    sma200Ref.current = sma200;

    return () => {
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      ema20Ref.current = null;
      ema50Ref.current = null;
      sma200Ref.current = null;
    };
  }, []);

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
        color: c.close >= c.open ? 'rgba(16, 185, 129, 0.28)' : 'rgba(244, 63, 94, 0.28)',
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

    chartRef.current?.timeScale().fitContent();
  }, [candles, showEma20, showEma50, showSma200]);

  const up = pair.change24h >= 0;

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
              {pair.marketCapRank && (
                <span className="rounded border border-slate-700/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                  Rank #{pair.marketCapRank}
                </span>
              )}
            </div>
          </div>

          <div className="font-mono tabular-nums">
            <span className={`text-base font-bold ${up ? 'text-emerald-400' : 'text-rose-400'}`}>
              {formatAssetPrice(pair.price, currency)}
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
              <span className="text-slate-200">{formatAssetPrice(pair.high24h, currency)}</span>
            </div>
            <div>
              <span className="block text-[10px] text-slate-500">Low</span>
              <span className="text-slate-200">{formatAssetPrice(pair.low24h, currency)}</span>
            </div>
            <div>
              <span className="block text-[10px] text-slate-500">Vol 24h</span>
              <span className="text-slate-200">{formatMoney(pair.volume24h, currency, true)}</span>
            </div>
            {pair.marketCap && (
              <div>
                <span className="block text-[10px] text-slate-500">MCap</span>
                <span className="text-slate-200">{formatMoney(pair.marketCap, currency, true)}</span>
              </div>
            )}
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

      {/* Indicator Overlays & External Ecosystem Links */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 bg-[#080c14] px-4 py-1.5">
        <div className="flex items-center gap-1.5 font-mono text-[10px]">
          <span className="text-slate-500">Indicators:</span>
          <button
            type="button"
            onClick={() => setShowEma20((v) => !v)}
            className={`cursor-pointer rounded px-2 py-0.5 transition-colors ${
              showEma20
                ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/40'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            EMA 20
          </button>
          <button
            type="button"
            onClick={() => setShowEma50((v) => !v)}
            className={`cursor-pointer rounded px-2 py-0.5 transition-colors ${
              showEma50
                ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            EMA 50
          </button>
          <button
            type="button"
            onClick={() => setShowSma200((v) => !v)}
            className={`cursor-pointer rounded px-2 py-0.5 transition-colors ${
              showSma200
                ? 'bg-purple-500/15 text-purple-300 ring-1 ring-purple-500/40'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            SMA 200
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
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

      {/* Chart Canvas */}
      <div className="relative min-h-[340px] flex-1 p-1">
        <div ref={containerRef} className="h-full min-h-[340px] w-full" />
      </div>
    </section>
  );
};
