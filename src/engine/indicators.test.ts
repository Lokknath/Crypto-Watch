import { describe, expect, it } from 'vitest';
import {
  computeBollingerBands,
  computeEMA,
  computeRSI,
  computeSMA,
  computeVWAP,
} from './indicators';
import { Candle } from '../types/trading';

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
});
