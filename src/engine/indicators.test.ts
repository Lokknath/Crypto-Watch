import { describe, expect, it } from 'vitest';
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
} from './indicators';
import { Candle, OrderBookSnapshot } from '../types/trading';

function makeCandles(closes: number[]): Candle[] {
  return closes.map((c, i) => ({
    time: 1700000000 + i * 60,
    open: c,
    high: c,
    low: c,
    close: c,
    volume: 100,
  }));
}

describe('Technical Indicators', () => {
  it('computes SMA accurately', () => {
    const candles = makeCandles([10, 20, 30, 40, 50]);
    const sma = computeSMA(candles, 3);
    expect(sma).toHaveLength(3);
    expect(sma[0].value).toBeCloseTo(20, 6);
    expect(sma[1].value).toBeCloseTo(30, 6);
    expect(sma[2].value).toBeCloseTo(40, 6);
  });

  it('computes EMA accurately', () => {
    const candles = makeCandles([10, 20, 30, 40, 50]);
    const ema = computeEMA(candles, 3);
    expect(ema).toHaveLength(3);
    // First EMA = SMA(10,20,30) = 20; k = 0.5
    // Next = 40*0.5 + 20*0.5 = 30; Next = 50*0.5 + 30*0.5 = 40
    expect(ema[0].value).toBeCloseTo(20, 6);
    expect(ema[1].value).toBeCloseTo(30, 6);
    expect(ema[2].value).toBeCloseTo(40, 6);
  });

  it('computes Bollinger Bands, VWAP, and RSI', () => {
    const closes = Array.from({ length: 25 }, (_, i) => 100 + i * 2);
    const candles = makeCandles(closes);

    const bb = computeBollingerBands(candles, 20, 2);
    expect(bb.middle).toHaveLength(6);
    expect(bb.upper[0].value).toBeGreaterThan(bb.middle[0].value);
    expect(bb.lower[0].value).toBeLessThan(bb.middle[0].value);

    const vwap = computeVWAP(candles);
    expect(vwap).toHaveLength(25);
    expect(vwap[24].value).toBeGreaterThan(100);

    const rsi = computeRSI(candles, 14);
    expect(rsi).toHaveLength(11);
    expect(rsi[0].value).toBeCloseTo(100, 4);
  });

  it('computes MACD, Order Book Walls, and Market Bias', () => {
    const closes = Array.from({ length: 45 }, (_, i) => 100 + i * 1.5);
    const candles = makeCandles(closes);
    const macd = computeMACD(candles, 12, 26, 9);
    expect(macd.macd.length).toBeGreaterThan(0);
    expect(macd.signal.length).toBeGreaterThan(0);
    expect(macd.histogram.length).toBeGreaterThan(0);

    const book: OrderBookSnapshot = {
      bids: [
        { price: 160, size: 12, total: 12 },
        { price: 159, size: 4, total: 16 },
        { price: 158, size: 9, total: 25 },
      ],
      asks: [
        { price: 161, size: 2, total: 2 },
        { price: 162, size: 5, total: 7 },
      ],
      spread: 1,
      spreadPct: 0.6,
    };

    const walls = findOrderBookWalls(book);
    expect(walls.buyWalls[0].price).toBe(160);
    expect(walls.sellWalls[0].price).toBe(162);

    const bias = computeMarketBias(candles, book);
    expect(bias.bias).toBe('BULLISH');
    expect(bias.bidPct).toBeGreaterThan(70);

    // Oscillating series should produce both BULL and BEAR signals sorted by time
    const wave = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i * 0.35) * 15);
    const waveCandles = makeCandles(wave);
    const signals = computeBullBearSignals(waveCandles);
    expect(signals.length).toBeGreaterThanOrEqual(2);
    expect(signals.some((s) => s.type === 'BULL')).toBe(true);
    expect(signals.some((s) => s.type === 'BEAR')).toBe(true);
    for (let i = 1; i < signals.length; i++) {
      expect(signals[i].time).toBeGreaterThan(signals[i - 1].time);
    }
  });
});
