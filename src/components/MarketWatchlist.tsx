import React, { useMemo, useState } from 'react';
import { Search, Star } from 'lucide-react';
import { DisplayCurrency, MarketPair } from '../types/trading';
import { formatAssetPrice, formatMoney } from '../services/marketData';

interface MarketWatchlistProps {
  markets: MarketPair[];
  selectedSymbol: string;
  watchlist: string[];
  currency: DisplayCurrency;
  onSelectSymbol: (symbol: string) => void;
  onToggleWatchlist: (symbol: string) => void;
}

export const MarketWatchlist: React.FC<MarketWatchlistProps> = ({
  markets,
  selectedSymbol,
  watchlist,
  currency,
  onSelectSymbol,
  onToggleWatchlist,
}) => {
  const [tab, setTab] = useState<'watchlist' | 'all'>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return markets.filter((m) => {
      if (tab === 'watchlist' && !watchlist.includes(m.symbol)) return false;
      if (!q) return true;
      return (
        m.symbol.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.sector.toLowerCase().includes(q)
      );
    });
  }, [markets, tab, watchlist, query]);

  return (
    <aside className="flex h-full flex-col rounded-xl border border-slate-800/80 bg-[#0b101b]">
      <div className="border-b border-slate-800/80 p-3">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Market Screener
          </h2>
          <div className="flex rounded-md border border-slate-800 bg-[#06080d] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`cursor-pointer rounded px-2 py-0.5 font-medium transition-colors ${
                tab === 'all' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({markets.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('watchlist')}
              className={`cursor-pointer rounded px-2 py-0.5 font-medium transition-colors ${
                tab === 'watchlist'
                  ? 'bg-slate-800 text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Watchlist ({watchlist.length})
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter pair, asset, sector..."
            aria-label="Filter markets"
            className="w-full rounded-md border border-slate-800 bg-[#06080d] py-1.5 pl-8 pr-2.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-sky-500"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/50">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No matching pairs in {tab === 'watchlist' ? 'your watchlist' : 'markets'}.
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
                className={`flex cursor-pointer items-center justify-between px-3 py-2.5 transition-colors ${
                  isSelected
                    ? 'bg-sky-500/10 border-l-2 border-l-sky-400'
                    : 'hover:bg-slate-800/40 border-l-2 border-l-transparent'
                }`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={isStarred ? `Remove ${m.base} from watchlist` : `Add ${m.base} to watchlist`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleWatchlist(m.symbol);
                    }}
                    className={`cursor-pointer rounded p-1 transition-colors ${
                      isStarred ? 'text-amber-400 hover:text-amber-300' : 'text-slate-600 hover:text-slate-300'
                    }`}
                  >
                    <Star className="h-3.5 w-3.5" fill={isStarred ? 'currentColor' : 'none'} />
                  </button>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-slate-100">
                        {m.base}
                      </span>
                      <span className="text-[10px] text-slate-500">/ {m.quote}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {m.name} · <span className="text-slate-500">{m.sector}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs font-medium text-slate-100">
                    {formatAssetPrice(m.price, currency)}
                  </div>
                  <div className="flex items-center justify-end gap-1.5 text-[10px]">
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
