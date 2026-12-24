import React from 'react';
import { X } from 'lucide-react';
import { DisplayCurrency, OrderBookSnapshot } from '../types/trading';
import { formatAssetPrice } from '../services/marketData';

interface OrderBookPanelProps {
  book: OrderBookSnapshot;
  base: string;
  quote?: string;
  midPrice: number;
  currency: DisplayCurrency;
  onSelectPrice: (price: number) => void;
  onClose?: () => void;
}

export const OrderBookPanel: React.FC<OrderBookPanelProps> = ({
  book,
  base,
  quote,
  midPrice,
  currency,
  onSelectPrice,
  onClose,
}) => {
  const maxAskTotal = book.asks.length > 0 ? Math.max(...book.asks.map((a) => a.total)) : 1;
  const maxBidTotal = book.bids.length > 0 ? Math.max(...book.bids.map((b) => b.total)) : 1;

  return (
    <section className="flex h-full flex-col rounded-xl border border-[#2a2e39] bg-[#131722]">
      <div className="flex items-center justify-between border-b border-[#2a2e39] bg-[#1e222d] px-3 py-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-white">
          Order Book
        </h2>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-slate-300">
            Spread: {book.spreadPct.toFixed(3)}%
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Order Book"
              aria-label="Close Order Book"
              className="cursor-pointer rounded p-1 text-slate-300 hover:bg-[#2a2e39] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 px-3 py-1.5 font-mono text-[10px] uppercase text-slate-500">
        <span>Price</span>
        <span className="text-right">Size ({base})</span>
        <span className="text-right">Total</span>
      </div>

      {/* Asks */}
      <div className="flex-1 space-y-0.5 overflow-hidden px-2">
        {book.asks.slice(-8).map((level, idx) => {
          const widthPct = Math.min(100, (level.total / maxAskTotal) * 100);
          return (
            <button
              key={`ask-${idx}`}
              type="button"
              onClick={() => onSelectPrice(level.price)}
              className="relative grid w-full cursor-pointer grid-cols-3 items-center rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums hover:bg-slate-800/60"
            >
              <span
                className="pointer-events-none absolute inset-y-0 right-0 rounded bg-rose-500/12"
                style={{ width: `${widthPct}%` }}
              />
              <span className="relative text-left text-rose-400">
                {formatAssetPrice(level.price, currency, quote)}
              </span>
              <span className="relative text-right text-slate-300">{level.size.toFixed(4)}</span>
              <span className="relative text-right text-slate-500">{level.total.toFixed(3)}</span>
            </button>
          );
        })}
      </div>

      {/* Mid Price */}
      <div className="my-1.5 flex items-center justify-between border-y border-slate-800/80 bg-[#06080d]/70 px-3 py-1.5 font-mono">
        <span className="text-xs font-semibold tabular-nums text-slate-100">
          {formatAssetPrice(midPrice, currency, quote)}
        </span>
        <span className="text-[10px] text-slate-400">MARK</span>
      </div>

      {/* Bids */}
      <div className="flex-1 space-y-0.5 overflow-hidden px-2 pb-2">
        {book.bids.slice(0, 8).map((level, idx) => {
          const widthPct = Math.min(100, (level.total / maxBidTotal) * 100);
          return (
            <button
              key={`bid-${idx}`}
              type="button"
              onClick={() => onSelectPrice(level.price)}
              className="relative grid w-full cursor-pointer grid-cols-3 items-center rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums hover:bg-slate-800/60"
            >
              <span
                className="pointer-events-none absolute inset-y-0 right-0 rounded bg-emerald-500/12"
                style={{ width: `${widthPct}%` }}
              />
              <span className="relative text-left text-emerald-400">
                {formatAssetPrice(level.price, currency, quote)}
              </span>
              <span className="relative text-right text-slate-300">{level.size.toFixed(4)}</span>
              <span className="relative text-right text-slate-500">{level.total.toFixed(3)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
