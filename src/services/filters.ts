import { MarketFilterState, MarketPair } from '../types/trading';

export const DEFAULT_MARKET_FILTERS: MarketFilterState = {
  query: '',
  sector: 'ALL',
  performance: 'ALL',
  capTier: 'ALL',
  sortBy: 'marketCap',
  sortDir: 'desc',
};

export function filterAndSortMarkets(
  markets: MarketPair[],
  filters: MarketFilterState,
  watchlistOnly: boolean,
  watchlist: string[],
): MarketPair[] {
  const q = filters.query.trim().toLowerCase();

  const filtered = markets.filter((m) => {
    if (watchlistOnly && !watchlist.includes(m.symbol)) return false;

    if (q) {
      const match =
        m.symbol.toLowerCase().includes(q) ||
        m.base.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.sector.toLowerCase().includes(q);
      if (!match) return false;
    }

    if (filters.sector !== 'ALL' && m.sector !== filters.sector) return false;

    if (filters.performance === 'GAINERS' && m.change24h <= 0) return false;
    if (filters.performance === 'LOSERS' && m.change24h >= 0) return false;
    if (filters.performance === 'MOVERS_5' && Math.abs(m.change24h) < 5) return false;

    if (filters.capTier !== 'ALL') {
      const cap = m.marketCap ?? 0;
      if (filters.capTier === 'LARGE' && cap < 10_000_000_000) return false;
      if (filters.capTier === 'MID' && (cap < 1_000_000_000 || cap >= 10_000_000_000)) return false;
      if (filters.capTier === 'SMALL' && cap >= 1_000_000_000) return false;
    }

    return true;
  });

  const dir = filters.sortDir === 'asc' ? 1 : -1;

  return [...filtered].sort((a, b) => {
    let valA = 0;
    let valB = 0;
    switch (filters.sortBy) {
      case 'marketCap':
        valA = a.marketCap ?? a.volume24h;
        valB = b.marketCap ?? b.volume24h;
        break;
      case 'volume24h':
        valA = a.volume24h;
        valB = b.volume24h;
        break;
      case 'price':
        valA = a.price;
        valB = b.price;
        break;
      case 'change24h':
        valA = a.change24h;
        valB = b.change24h;
        break;
    }
    return (valA - valB) * dir;
  });
}
