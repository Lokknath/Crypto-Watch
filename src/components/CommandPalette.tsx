import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Command, Search, Sparkles } from 'lucide-react';
import { DisplayCurrency, MarketPair } from '../types/trading';
import { formatAssetPrice } from '../services/marketData';
import { ActiveView } from './TopNav';

interface CommandPaletteProps {
  open: boolean;
  markets: MarketPair[];
  currency: DisplayCurrency;
  onClose: () => void;
  onSelectSymbol: (symbol: string) => void;
  onSelectView: (view: ActiveView) => void;
  onLoadDemo: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  markets,
  currency,
  onClose,
  onSelectSymbol,
  onSelectView,
  onLoadDemo,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const actions = useMemo(
    () => [
      { id: 'view-terminal', label: 'Go to Trading Terminal', run: () => onSelectView('terminal') },
      { id: 'view-portfolio', label: 'Go to Portfolio & Trade Journal', run: () => onSelectView('portfolio') },
      { id: 'view-intel', label: 'Go to Market Intel & 3rd-Party Extensions', run: () => onSelectView('intel') },
      { id: 'view-alerts', label: 'Go to Price Alerts & Risk Calculator', run: () => onSelectView('alerts') },
      { id: 'view-settings', label: 'Go to Personalize & Workspace Backup', run: () => onSelectView('settings') },
      { id: 'load-demo', label: 'Load Sample Demo Portfolio', run: () => onLoadDemo() },
    ],
    [onSelectView, onLoadDemo],
  );

  const matchedMarkets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return markets.slice(0, 8);
    return markets
      .filter(
        (m) =>
          m.symbol.toLowerCase().includes(q) ||
          m.base.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.sector.toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [markets, query]);

  const matchedActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 4);
    return actions.filter((a) => a.label.toLowerCase().includes(q));
  }, [actions, query]);

  const totalItems = matchedMarkets.length + matchedActions.length;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (totalItems > 0 ? (prev + 1) % totalItems : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (totalItems > 0 ? (prev - 1 + totalItems) % totalItems : 0));
    } else if (e.key === 'Enter' && totalItems > 0) {
      e.preventDefault();
      if (activeIndex < matchedMarkets.length) {
        onSelectSymbol(matchedMarkets[activeIndex].symbol);
        onSelectView('terminal');
      } else {
        const act = matchedActions[activeIndex - matchedMarkets.length];
        act?.run();
      }
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global Command Search"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-700/80 bg-[#0b101b] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-3.5 py-3">
          <Search className="h-4 w-4 text-sky-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search any crypto asset, sector, or terminal command..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-500 outline-none"
          />
          <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-[400px] overflow-y-auto p-2">
          {matchedMarkets.length > 0 && (
            <div className="mb-2">
              <div className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Markets ({matchedMarkets.length})
              </div>
              {matchedMarkets.map((m, idx) => {
                const selected = idx === activeIndex;
                const up = m.change24h >= 0;
                return (
                  <button
                    key={m.symbol}
                    type="button"
                    onClick={() => {
                      onSelectSymbol(m.symbol);
                      onSelectView('terminal');
                      onClose();
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-xs ${
                      selected ? 'bg-sky-500/15 text-sky-200' : 'text-slate-200 hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-semibold">{m.base}/USDT</span>
                      <span className="text-slate-400">{m.name}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                        {m.sector}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span>{formatAssetPrice(m.price, currency)}</span>
                      <span className={up ? 'text-emerald-400' : 'text-rose-400'}>
                        {up ? '+' : ''}
                        {m.change24h.toFixed(2)}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {matchedActions.length > 0 && (
            <div>
              <div className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Quick Actions
              </div>
              {matchedActions.map((act, idx) => {
                const globalIdx = matchedMarkets.length + idx;
                const selected = globalIdx === activeIndex;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      act.run();
                      onClose();
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-xs ${
                      selected ? 'bg-sky-500/15 text-sky-200' : 'text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                      {act.label}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                  </button>
                );
              })}
            </div>
          )}

          {totalItems === 0 && (
            <div className="py-8 text-center text-xs text-slate-500">
              No matching pairs or commands found.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 bg-[#06080d] px-3.5 py-2 text-[10px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3 w-3" /> Use ↑↓ to navigate, Enter to select
          </span>
          <span>Top 100 Live Universe</span>
        </div>
      </div>
    </div>
  );
};
