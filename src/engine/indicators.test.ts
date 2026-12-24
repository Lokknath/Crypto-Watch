import { describe, expect, it } from 'vitest';
import { computeEMA, computeSMA } from './indicators';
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
});
