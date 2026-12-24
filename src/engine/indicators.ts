import { Candle, OrderBookSnapshot } from '../types/trading';

export interface IndicatorPoint {
  time: number;
  value: number;
}

export interface BollingerResult {
  upper: IndicatorPoint[];
  middle: IndicatorPoint[];
  lower: IndicatorPoint[];
}

export interface MACDResult {
  macd: IndicatorPoint[];
  signal: IndicatorPoint[];
  histogram: Array<{ time: number; value: number; color: string }>;
}

export interface MarketBiasSummary {
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  bidPct: number;
  askPct: number;
  reason: string;
}

export interface OrderBookWalls {
  buyWalls: Array<{ price: number; size: number }>;
  sellWalls: Array<{ price: number; size: number }>;
}

export function computeSMA(candles: Candle[], period: number): IndicatorPoint[] {
  if (period <= 0 || candles.length < period) return [];
  const result: IndicatorPoint[] = [];
  let sum = 0;

  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) {
      sum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      result.push({
        time: candles[i].time,
        value: sum / period,
      });
    }
  }
  return result;
}

export function computeEMA(candles: Candle[], period: number): IndicatorPoint[] {
  if (period <= 0 || candles.length < period) return [];
  const result: IndicatorPoint[] = [];
  const k = 2 / (period + 1);

  let initialSum = 0;
  for (let i = 0; i < period; i++) {
    initialSum += candles[i].close;
  }
  let ema = initialSum / period;
  result.push({ time: candles[period - 1].time, value: ema });

  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    result.push({ time: candles[i].time, value: ema });
  }
  return result;
}

export function computeBollingerBands(
  candles: Candle[],
  period = 20,
  stdDevMult = 2,
): BollingerResult {
  if (period <= 0 || candles.length < period) {
    return { upper: [], middle: [], lower: [] };
  }
  const upper: IndicatorPoint[] = [];
  const middle: IndicatorPoint[] = [];
  const lower: IndicatorPoint[] = [];

  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += candles[j].close;
    }
    const mean = sum / period;
    let sqSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = candles[j].close - mean;
      sqSum += diff * diff;
    }
    const std = Math.sqrt(sqSum / period);
    const time = candles[i].time;
    middle.push({ time, value: mean });
    upper.push({ time, value: mean + std * stdDevMult });
    lower.push({ time, value: mean - std * stdDevMult });
  }

  return { upper, middle, lower };
}

export function computeVWAP(candles: Candle[]): IndicatorPoint[] {
  if (candles.length === 0) return [];
  const result: IndicatorPoint[] = [];
  let cumPV = 0;
  let cumVol = 0;

  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    const vol = Math.max(c.volume, 1e-8);
    cumPV += typical * vol;
    cumVol += vol;
    result.push({
      time: c.time,
      value: cumPV / cumVol,
    });
  }
  return result;
}

export function computeRSI(candles: Candle[], period = 14): IndicatorPoint[] {
  if (period <= 0 || candles.length <= period) return [];
  const result: IndicatorPoint[] = [];

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const delta = candles[i].close - candles[i - 1].close;
    if (delta >= 0) gainSum += delta;
    else lossSum += Math.abs(delta);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  const firstRs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result.push({
    time: candles[period].time,
    value: avgLoss === 0 ? 100 : 100 - 100 / (1 + firstRs),
  });

  for (let i = period + 1; i < candles.length; i++) {
    const delta = candles[i].close - candles[i - 1].close;
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? Math.abs(delta) : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    result.push({
      time: candles[i].time,
      value: avgLoss === 0 ? 100 : 100 - 100 / (1 + rs),
    });
  }

  return result;
}

function emaFromValues(
  points: Array<{ time: number; value: number }>,
  period: number,
): IndicatorPoint[] {
  if (period <= 0 || points.length < period) return [];
  const res: IndicatorPoint[] = [];
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += points[i].value;
  let ema = sum / period;
  res.push({ time: points[period - 1].time, value: ema });
  for (let i = period; i < points.length; i++) {
    ema = points[i].value * k + ema * (1 - k);
    res.push({ time: points[i].time, value: ema });
  }
  return res;
}

export function computeMACD(
  candles: Candle[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9,
): MACDResult {
  if (candles.length < slowPeriod + signalPeriod) {
    return { macd: [], signal: [], histogram: [] };
  }
  const fastEma = computeEMA(candles, fastPeriod);
  const slowEma = computeEMA(candles, slowPeriod);
  const fastMap = new Map(fastEma.map((p) => [p.time, p.value]));

  const macdLine: IndicatorPoint[] = [];
  for (const s of slowEma) {
    const f = fastMap.get(s.time);
    if (f !== undefined) {
      macdLine.push({ time: s.time, value: f - s.value });
    }
  }

  const signalLine = emaFromValues(macdLine, signalPeriod);
  const signalMap = new Map(signalLine.map((p) => [p.time, p.value]));

  const histogram: Array<{ time: number; value: number; color: string }> = [];
  for (const m of macdLine) {
    const sig = signalMap.get(m.time);
    if (sig !== undefined) {
      const diff = m.value - sig;
      histogram.push({
        time: m.time,
        value: diff,
        color: diff >= 0 ? 'rgba(8, 153, 129, 0.7)' : 'rgba(242, 54, 69, 0.7)',
      });
    }
  }

  return { macd: macdLine, signal: signalLine, histogram };
}

export function findOrderBookWalls(orderBook: OrderBookSnapshot): OrderBookWalls {
  const buyWalls = [...orderBook.bids]
    .sort((a, b) => b.size - a.size)
    .slice(0, 2)
    .map((b) => ({ price: b.price, size: b.size }));

  const sellWalls = [...orderBook.asks]
    .sort((a, b) => b.size - a.size)
    .slice(0, 2)
    .map((a) => ({ price: a.price, size: a.size }));

  return { buyWalls, sellWalls };
}

export function computeMarketBias(
  candles: Candle[],
  orderBook: OrderBookSnapshot,
): MarketBiasSummary {
  const bidVol = orderBook.bids.reduce((s, b) => s + b.size, 0);
  const askVol = orderBook.asks.reduce((s, a) => s + a.size, 0);
  const totalVol = bidVol + askVol || 1;
  const bidPct = (bidVol / totalVol) * 100;
  const askPct = 100 - bidPct;

  if (candles.length < 25) {
    return {
      bias: bidPct >= 55 ? 'BULLISH' : askPct >= 55 ? 'BEARISH' : 'NEUTRAL',
      bidPct,
      askPct,
      reason: 'Order-book imbalance',
    };
  }

  const ema20 = computeEMA(candles, 20);
  const vwap = computeVWAP(candles);
  const lastClose = candles[candles.length - 1].close;
  const lastEma20 = ema20[ema20.length - 1]?.value ?? lastClose;
  const lastVwap = vwap[vwap.length - 1]?.value ?? lastClose;

  let score = 0;
  if (lastClose > lastEma20) score += 1;
  else if (lastClose < lastEma20) score -= 1;

  if (lastClose > lastVwap) score += 1;
  else if (lastClose < lastVwap) score -= 1;

  if (bidPct > 54) score += 1;
  else if (askPct > 54) score -= 1;

  const bias = score >= 1 ? 'BULLISH' : score <= -1 ? 'BEARISH' : 'NEUTRAL';
  const reason =
    bias === 'BULLISH'
      ? 'Price > EMA20/VWAP & Bid Depth'
      : bias === 'BEARISH'
        ? 'Price < EMA20/VWAP & Ask Pressure'
        : 'Balanced Trend & Order Book';

  return { bias, bidPct, askPct, reason };
}

export interface BullBearSignal {
  time: number;
  type: 'BULL' | 'BEAR';
  price: number;
  label: string;
}

export function computeBullBearSignals(candles: Candle[]): BullBearSignal[] {
  if (candles.length < 25) return [];
  const ema9 = computeEMA(candles, 9);
  const ema21 = computeEMA(candles, 21);
  const e21Map = new Map(ema21.map((p) => [p.time, p.value]));
  const candleMap = new Map(candles.map((c) => [c.time, c]));

  const signals: BullBearSignal[] = [];
  let prevDiff: number | null = null;

  for (const p9 of ema9) {
    const p21 = e21Map.get(p9.time);
    if (p21 === undefined) continue;
    const diff = p9.value - p21;
    const candle = candleMap.get(p9.time);
    if (prevDiff !== null && candle) {
      if (prevDiff <= 0 && diff > 0) {
        signals.push({
          time: p9.time,
          type: 'BULL',
          price: candle.close,
          label: 'BULL',
        });
      } else if (prevDiff >= 0 && diff < 0) {
        signals.push({
          time: p9.time,
          type: 'BEAR',
          price: candle.close,
          label: 'BEAR',
        });
      }
    }
    prevDiff = diff;
  }

  // Fallback to 5-bar swing momentum if fewer than 2 EMA crossovers occurred in window
  if (signals.length < 2) {
    const seen = new Set(signals.map((s) => s.time));
    for (let i = 5; i < candles.length - 2; i++) {
      const c = candles[i];
      if (seen.has(c.time)) continue;
      const isSwingLow =
        c.low < candles[i - 1].low &&
        c.low < candles[i - 2].low &&
        c.low < candles[i + 1].low &&
        candles[i + 1].close > c.close;
      const isSwingHigh =
        c.high > candles[i - 1].high &&
        c.high > candles[i - 2].high &&
        c.high > candles[i + 1].high &&
        candles[i + 1].close < c.close;

      if (isSwingLow) {
        signals.push({ time: c.time, type: 'BULL', price: c.close, label: 'BULL' });
      } else if (isSwingHigh) {
        signals.push({ time: c.time, type: 'BEAR', price: c.close, label: 'BEAR' });
      }
    }
  }

  return signals.sort((a, b) => a.time - b.time);
}
