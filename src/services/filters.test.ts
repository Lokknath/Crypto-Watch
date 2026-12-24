import { describe, expect, it } from 'vitest';
import { DEFAULT_MARKET_FILTERS, filterAndSortMarkets } from './filters';
import { MarketPair } from '../types/trading';

const SAMPLE: MarketPair[] = [
  {
    symbol: 'BTCUSDT',
    base: 'BTC',
    quote: 'USDT',
    name: 'Bitcoin',
    sector: 'Layer 1',
    price: 94000,
    change24h: 3.2,
    high24h: 95000,
    low24h: 91000,
    volume24h: 2_000_000_000,
    marketCap: 1_800_000_000_000,
  },
  {
    symbol: 'AAVEUSDT',
    base: 'AAVE',
    quote: 'USDT',
    name: 'Aave',
    sector: 'DeFi',
    price: 320,
    change24h: -2.4,
    high24h: 335,
    low24h: 310,
    volume24h: 400_000_000,
    marketCap: 4_800_000_000,
  },
  {
    symbol: 'LINKUSDT',
    base: 'LINK',
    quote: 'USDT',
    name: 'Chainlink',
    sector: 'Oracle',
    price: 24,
    change24h: 7.5,
    high24h: 25,
    low24h: 22,
    volume24h: 600_000_000,
    marketCap: 15_000_000_000,
  },
];

describe('Market Filters & Sorting', () => {
  it('filters by sector and performance', () => {
    const defi = filterAndSortMarkets(
      SAMPLE,
      { ...DEFAULT_MARKET_FILTERS, sector: 'DeFi' },
      false,
      [],
    );
    expect(defi.map((m) => m.symbol)).toEqual(['AAVEUSDT']);

    const movers5 = filterAndSortMarkets(
      SAMPLE,
      { ...DEFAULT_MARKET_FILTERS, performance: 'MOVERS_5' },
      false,
      [],
    );
    expect(movers5.map((m) => m.symbol)).toEqual(['LINKUSDT']);
  });

  it('filters by market cap tier and sorts by change24h', () => {
    const midCap = filterAndSortMarkets(
      SAMPLE,
      { ...DEFAULT_MARKET_FILTERS, capTier: 'MID' },
      false,
      [],
    );
    expect(midCap.map((m) => m.symbol)).toEqual(['AAVEUSDT']);

    const byChange = filterAndSortMarkets(
      SAMPLE,
      { ...DEFAULT_MARKET_FILTERS, sortBy: 'change24h', sortDir: 'desc' },
      false,
      [],
    );
    expect(byChange.map((m) => m.symbol)).toEqual(['LINKUSDT', 'BTCUSDT', 'AAVEUSDT']);
  });
});
