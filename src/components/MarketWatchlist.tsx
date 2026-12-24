import React, { useMemo, useState } from 'react';
import { Filter, RotateCcw, Search, Star, X } from 'lucide-react';
import { DisplayCurrency, MarketFilterState, MarketPair } from '../types/trading';
import { formatAssetPrice, formatMoney } from '../services/marketData';
import { DEFAULT_MARKET_FILTERS, filterAndSortMarkets } from '../services/filters';

interface MarketWatchlistProps {
  markets: MarketPair[];
  selectedSymbol: string;
  watchlist: string[];
  currency: DisplayCurrency;
  onSelectSymbol: (symbol: string) => void;
  onToggleWatchlist: (symbol: string) => void;
  onClose?: () => void;
}

const MiniSparkline: React.FC<{ data?: number[]; up: boolean }> = ({ data, up }) => {
  if (!data || data.length < 2) return null;
  const step = Math.max(1, Math.floor(data.length / 20));
  const pts = data.filter((_, i) => i % step === 0);
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const coords = pts
    .map((v, i) => {
      const x = (i / (pts.length - 1)) * 44;
      const y = 14 - ((v - min) / range) * 12;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width="44" height="16" viewBox="0 0 44 16" className="hidden sm:block" aria-hidden="true">
      <polyline
        fill="none"
        stroke={up ? '#10b981' : '#f43f5e'}
        strokeWidth="1.25"
        points={coords}
      />
    </svg>
  );
};

export const MarketWatchlist: React.FC<MarketWatchlistProps> = ({
  markets,
  selectedSymbol,
  watchlist,
  currency,
  onSelectSymbol,
  onToggleWatchlist,
  onClose,
}) => {
  const [tab, setTab] = useState<'watchlist' | 'all'>('all');
  const [showFilters, setShowFilters] = useState(true);
  const [filters, setFilters] = useState<MarketFilterState>(DEFAULT_MARKET_FILTERS);

  const sectors = useMemo(() => {
    const set = new Set<string>(['ALL']);
    for (const m of markets) set.add(m.sector);
    return Array.from(set);
  }, [markets]);

  const filtered = useMemo(
    () => filterAndSortMarkets(markets, filters, tab === 'watchlist', watchlist),
    [markets, filters, tab, watchlist],
  );

  const hasActiveFilter =
    filters.sector !== 'ALL' ||
    filters.performance !== 'ALL' ||
    filters.capTier !== 'ALL' ||
    filters.query !== '';

  return (
    <aside className="flex h-full flex-col rounded-xl border border-[#2a2e39] bg-[#131722]">
      <div className="border-b border-[#2a2e39] bg-[#1e222d] p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white">
              Screener
            </h2>
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              title="Toggle market filters"
              aria-label="Toggle market filters"
              className={`cursor-pointer rounded p-1 transition-colors ${
                showFilters || hasActiveFilter
                  ? 'bg-[#2962ff]/25 text-sky-200'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex rounded-md border border-[#2a2e39] bg-[#131722] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('all')}
                className={`cursor-pointer rounded px-2 py-0.5 font-medium transition-colors ${
                  tab === 'all' ? 'bg-[#2962ff] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                All ({markets.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('watchlist')}
                className={`cursor-pointer rounded px-2 py-0.5 font-medium transition-colors ${
                  tab === 'watchlist'
                    ? 'bg-amber-500/25 text-amber-200'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                ★ ({watchlist.length})
              </button>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                title="Close Screener"
                aria-label="Close Screener"
                className="cursor-pointer rounded p-1 text-slate-300 hover:bg-[#2a2e39] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={filters.query}
            onChange={(e) => setFilters({ ...filters, query: e.target.value })}
            placeholder="Search symbol, name, sector..."
            aria-label="Filter markets"
            className="w-full rounded-md border border-slate-800 bg-[#06080d] py-1.5 pl-8 pr-2.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-sky-500"
          />
        </div>

        {/* Multi-Dimensional Market Filters */}
        {showFilters && (
          <div className="mt-2 space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <select
                aria-label="Filter by Sector"
                value={filters.sector}
                onChange={(e) => setFilters({ ...filters, sector: e.target.value })}
                className="rounded border border-slate-800 bg-[#06080d] px-1.5 py-1 text-[11px] text-slate-300 outline-none focus:border-sky-500"
              >
                {sectors.map((s) => (
                  <option key={s} value={s}>
                    {s === 'ALL' ? 'Sector: All' : s}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by 24h Performance"
                value={filters.performance}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    performance: e.target.value as MarketFilterState['performance'],
                  })
                }
                className="rounded border border-slate-800 bg-[#06080d] px-1.5 py-1 text-[11px] text-slate-300 outline-none focus:border-sky-500"
              >
                <option value="ALL">24h: All</option>
                <option value="GAINERS">Gainers (&gt;0%)</option>
                <option value="LOSERS">Losers (&lt;0%)</option>
                <option value="MOVERS_5">Movers (≥5%)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <select
                aria-label="Filter by Market Cap"
                value={filters.capTier}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    capTier: e.target.value as MarketFilterState['capTier'],
                  })
                }
                className="rounded border border-slate-800 bg-[#06080d] px-1.5 py-1 text-[11px] text-slate-300 outline-none focus:border-sky-500"
              >
                <option value="ALL">Cap: All</option>
                <option value="LARGE">Large (&gt;$10B)</option>
                <option value="MID">Mid ($1B–$10B)</option>
                <option value="SMALL">Small (&lt;$1B)</option>
              </select>

              <select
                aria-label="Sort Markets"
                value={`${filters.sortBy}:${filters.sortDir}`}
                onChange={(e) => {
                  const [sortBy, sortDir] = e.target.value.split(':') as [
                    MarketFilterState['sortBy'],
                    MarketFilterState['sortDir'],
                  ];
                  setFilters({ ...filters, sortBy, sortDir });
                }}
                className="rounded border border-slate-800 bg-[#06080d] px-1.5 py-1 text-[11px] text-slate-300 outline-none focus:border-sky-500"
              >
                <option value="marketCap:desc">Sort: MCap ↓</option>
                <option value="volume24h:desc">Sort: Vol ↓</option>
                <option value="change24h:desc">Sort: 24h % ↓</option>
                <option value="change24h:asc">Sort: 24h % ↑</option>
                <option value="price:desc">Sort: Price ↓</option>
              </select>
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_MARKET_FILTERS)}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded border border-slate-800 bg-[#06080d] py-1 text-[10px] text-slate-400 hover:text-sky-300"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                Reset Filters ({filtered.length} shown)
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 divide-y divide-slate-800/50 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No matching pairs for the current filters.
          </div>
        ) : (
          filtered.map((m) => {
            const isSelected = m.symbol === selectedSymbol;
            const isStarred = watchlist.includes(m.symbol);
            const up = m.change24h >= 0;

            return (
              <div
                key={m.symbol}
                onClick={() => onSelectSymbol(m.symbol)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSymbol(m.symbol);
                  }
                }}
                className={`flex cursor-pointer items-center justify-between px-2.5 py-2 transition-colors ${
                  isSelected
                    ? 'border-l-2 border-l-sky-400 bg-sky-500/10'
                    : 'border-l-2 border-l-transparent hover:bg-slate-800/40'
                }`}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={isStarred ? `Remove ${m.base} from watchlist` : `Add ${m.base} to watchlist`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleWatchlist(m.symbol);
                    }}
                    className={`cursor-pointer rounded p-0.5 transition-colors ${
                      isStarred ? 'text-amber-400 hover:text-amber-300' : 'text-slate-600 hover:text-slate-300'
                    }`}
                  >
                    <Star className="h-3 w-3" fill={isStarred ? 'currentColor' : 'none'} />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-xs font-semibold text-slate-100">
                        {m.base}
                      </span>
                      {m.marketCapRank && (
                        <span className="font-mono text-[9px] text-slate-500">
                          #{m.marketCapRank}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">
                      {m.sector}
                    </div>
                  </div>
                </div>

                <MiniSparkline data={m.sparkline7d} up={up} />

                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs font-medium text-slate-100">
                    {formatAssetPrice(m.price, currency, m.quote)}
                  </div>
                  <div className="flex items-center justify-end gap-1 text-[10px]">
                    <span className={up ? 'text-emerald-400' : 'text-rose-400'}>
                      {up ? '+' : ''}
                      {m.change24h.toFixed(2)}%
                    </span>
                    <span className="text-slate-500">
                      {formatMoney(m.volume24h, currency, true)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
