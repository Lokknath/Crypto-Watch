import { describe, expect, it } from 'vitest';
import {
  cancelOrder,
  computePortfolioMetrics,
  createInitialAccount,
  placeOrder,
  processMarketTick,
  resetPaperAccount,
} from './paperTrading';

describe('Paper Trading Engine', () => {
  it('executes a MARKET BUY and updates cash, position, and trade history', () => {
    const account = createInitialAccount({ initialCapital: 100_000, feeRateBps: 10 });
    const res = placeOrder(
      account,
      { symbol: 'BTCUSDT', side: 'BUY', type: 'MARKET', quantity: 0.5, strategyTag: 'Breakout' },
      80_000,
    );

    expect(res.error).toBeUndefined();
    expect(res.filledImmediately).toBe(true);
    // 0.5 * 80,000 = 40,000; 10 bps fee = 40
    expect(res.state.cashBalance).toBeCloseTo(100_000 - 40_040, 6);
    expect(res.state.positions.BTCUSDT.quantity).toBeCloseTo(0.5, 6);
    expect(res.state.positions.BTCUSDT.avgEntryPrice).toBeCloseTo(80_000, 6);
    expect(res.state.tradeHistory).toHaveLength(1);
    expect(res.state.tradeHistory[0].strategyTag).toBe('Breakout');
  });

  it('executes a MARKET SELL and calculates realized PnL', () => {
    let account = createInitialAccount({ initialCapital: 100_000, feeRateBps: 10 });
    account = placeOrder(
      account,
      { symbol: 'ETHUSDT', side: 'BUY', type: 'MARKET', quantity: 10 },
      3_000,
    ).state;

    const sellRes = placeOrder(
      account,
      { symbol: 'ETHUSDT', side: 'SELL', type: 'MARKET', quantity: 10 },
      3_500,
    );

    expect(sellRes.error).toBeUndefined();
    expect(sellRes.state.positions.ETHUSDT).toBeUndefined();
    // Gross profit = 5,000; buy fee = 30, sell fee = 35 => net equity = 104,935
    expect(sellRes.state.cashBalance).toBeCloseTo(104_935, 6);
    expect(sellRes.state.tradeHistory[0].realizedPnl).toBeCloseTo(5_000 - 35, 6);
  });

  it('rejects orders exceeding cash or available position', () => {
    const account = createInitialAccount({ initialCapital: 1_000 });
    const buyFail = placeOrder(
      account,
      { symbol: 'BTCUSDT', side: 'BUY', type: 'MARKET', quantity: 1 },
      80_000,
    );
    expect(buyFail.error).toContain('Insufficient cash balance');

    const sellFail = placeOrder(
      account,
      { symbol: 'BTCUSDT', side: 'SELL', type: 'MARKET', quantity: 0.1 },
      80_000,
    );
    expect(sellFail.error).toContain('Insufficient BTC position');
  });

  it('reserves cash for LIMIT BUY, fills on tick, and refunds on cancel', () => {
    const account = createInitialAccount({ initialCapital: 50_000, feeRateBps: 10 });
    const limitRes = placeOrder(
      account,
      { symbol: 'SOLUSDT', side: 'BUY', type: 'LIMIT', quantity: 100, limitPrice: 150 },
      180,
    );

    expect(limitRes.filledImmediately).toBe(false);
    expect(limitRes.state.openOrders).toHaveLength(1);
    // Reserved = 15,000 * 1.001 = 15,015
    expect(limitRes.state.cashBalance).toBeCloseTo(50_000 - 15_015, 6);

    // Cancel refunds full reserved cash
    const cancelled = cancelOrder(limitRes.state, limitRes.order!.id);
    expect(cancelled.openOrders).toHaveLength(0);
    expect(cancelled.cashBalance).toBeCloseTo(50_000, 6);

    // Tick fills when price drops to limitPrice
    const ticked = processMarketTick(limitRes.state, { SOLUSDT: 149 });
    expect(ticked.filledOrders).toHaveLength(1);
    expect(ticked.state.openOrders).toHaveLength(0);
    expect(ticked.state.positions.SOLUSDT.quantity).toBeCloseTo(100, 6);
  });

  it('computes portfolio metrics and resets cleanly while keeping preferences', () => {
    let account = createInitialAccount({ initialCapital: 100_000, traderName: 'Desk Alpha' });
    account = placeOrder(
      account,
      { symbol: 'BTCUSDT', side: 'BUY', type: 'MARKET', quantity: 1 },
      80_000,
    ).state;

    const metrics = computePortfolioMetrics(account, { BTCUSDT: 85_000 });
    expect(metrics.unrealizedPnl).toBeCloseTo(5_000, 4);
    expect(metrics.totalEquity).toBeCloseTo(104_920, 4); // 100k - 80k - 80 fee + 85k

    const reset = resetPaperAccount(account, 250_000);
    expect(reset.cashBalance).toBe(250_000);
    expect(reset.tradeHistory).toHaveLength(0);
    expect(reset.preferences.traderName).toBe('Desk Alpha');
  });
});
