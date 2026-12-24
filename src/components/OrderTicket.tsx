import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  DisplayCurrency,
  MarketPair,
  OrderSide,
  OrderType,
  Position,
  UserPreferences,
} from '../types/trading';
import { formatMoney } from '../services/marketData';
import { PlaceOrderInput } from '../engine/paperTrading';

interface OrderTicketProps {
  pair: MarketPair;
  cashBalance: number;
  position?: Position;
  lockedSellQty: number;
  preferences: UserPreferences;
  currency: DisplayCurrency;
  externalLimitPrice?: number | null;
  onSubmitOrder: (input: PlaceOrderInput) => { error?: string; filledImmediately?: boolean };
  onClose?: () => void;
}

const STRATEGY_TAGS = ['Breakout', 'Momentum', 'Mean Reversion', 'Swing', 'Scalp', 'DCA'];

export const OrderTicket: React.FC<OrderTicketProps> = ({
  pair,
  cashBalance,
  position,
  lockedSellQty,
  preferences,
  currency,
  externalLimitPrice,
  onSubmitOrder,
  onClose,
}) => {
  const [side, setSide] = useState<OrderSide>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [quantityStr, setQuantityStr] = useState('0.1');
  const [limitPriceStr, setLimitPriceStr] = useState(pair.price.toFixed(2));
  const [stopPriceStr, setStopPriceStr] = useState('');
  const [strategyTag, setStrategyTag] = useState('Momentum');
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    setLimitPriceStr(pair.price < 10 ? pair.price.toFixed(4) : pair.price.toFixed(2));
  }, [pair.symbol]);

  useEffect(() => {
    if (externalLimitPrice && externalLimitPrice > 0) {
      setOrderType((prev) => (prev === 'MARKET' ? 'LIMIT' : prev));
      setLimitPriceStr(
        externalLimitPrice < 10 ? externalLimitPrice.toFixed(4) : externalLimitPrice.toFixed(2),
      );
    }
  }, [externalLimitPrice]);

  const availableSellQty = Math.max(0, (position?.quantity ?? 0) - lockedSellQty);
  const effectivePrice =
    orderType === 'MARKET' ? pair.price : parseFloat(limitPriceStr) || pair.price;
  const qty = parseFloat(quantityStr) || 0;
  const notional = qty * effectivePrice;
  const estFee = notional * (preferences.feeRateBps / 10_000);

  const applyPct = (pct: number) => {
    setFeedback(null);
    if (side === 'BUY') {
      const feeMultiplier = 1 + preferences.feeRateBps / 10_000;
      const maxQty = cashBalance / (effectivePrice * feeMultiplier);
      const target = maxQty * pct;
      setQuantityStr(target > 0 ? target.toFixed(6).replace(/\.?0+$/, '') : '0');
    } else {
      const target = availableSellQty * pct;
      setQuantityStr(target > 0 ? target.toFixed(6).replace(/\.?0+$/, '') : '0');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsedQty = parseFloat(quantityStr);
    const parsedLimit = parseFloat(limitPriceStr);
    const parsedStop = parseFloat(stopPriceStr);

    const result = onSubmitOrder({
      symbol: pair.symbol,
      side,
      type: orderType,
      quantity: parsedQty,
      limitPrice: orderType === 'MARKET' ? undefined : parsedLimit,
      stopPrice: orderType === 'STOP_LIMIT' ? parsedStop : undefined,
      strategyTag,
      note: note.trim() || undefined,
    });

    if (result.error) {
      setFeedback({ type: 'error', text: result.error });
    } else {
      setNote('');
      setFeedback({
        type: 'success',
        text: result.filledImmediately
          ? `${side} ${parsedQty} ${pair.base} filled at market.`
          : `${side} ${orderType} order placed in book.`,
      });
    }
  };

  return (
    <section className="flex h-full flex-col rounded-xl border border-[#2a2e39] bg-[#131722] p-3.5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wider text-white">
          Paper Execution
        </h2>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-slate-300">
            Fee: {preferences.feeRateBps} bps
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Order Ticket"
              aria-label="Close Order Ticket"
              className="cursor-pointer rounded p-1 text-slate-300 hover:bg-[#2a2e39] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Buy / Sell Toggle */}
      <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-[#06080d] p-1">
        <button
          type="button"
          onClick={() => {
            setSide('BUY');
            setFeedback(null);
          }}
          className={`cursor-pointer rounded-md py-1.5 text-xs font-semibold transition-colors ${
            side === 'BUY'
              ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          BUY {pair.base}
        </button>
        <button
          type="button"
          onClick={() => {
            setSide('SELL');
            setFeedback(null);
          }}
          className={`cursor-pointer rounded-md py-1.5 text-xs font-semibold transition-colors ${
            side === 'SELL'
              ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          SELL {pair.base}
        </button>
      </div>

      {/* Order Type */}
      <div className="mb-3 grid grid-cols-3 gap-1 rounded-md border border-slate-800 bg-[#06080d] p-0.5">
        {(['MARKET', 'LIMIT', 'STOP_LIMIT'] as OrderType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setOrderType(t)}
            className={`cursor-pointer rounded py-1 font-mono text-[10px] font-medium transition-colors ${
              orderType === t
                ? 'bg-slate-800 text-sky-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.replace('_', '-')}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-2.5">
        {/* Available Balance */}
        <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
          <span>Available</span>
          <span className="tabular-nums text-slate-200">
            {side === 'BUY'
              ? formatMoney(cashBalance, currency)
              : `${availableSellQty.toFixed(6)} ${pair.base}`}
          </span>
        </div>

        {orderType === 'STOP_LIMIT' && (
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-400">
              Stop Trigger (USD)
            </span>
            <input
              type="number"
              step="any"
              required
              value={stopPriceStr}
              onChange={(e) => setStopPriceStr(e.target.value)}
              placeholder={pair.price.toFixed(2)}
              className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
            />
          </label>
        )}

        {orderType !== 'MARKET' && (
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-400">
              Limit Price (USD)
            </span>
            <input
              type="number"
              step="any"
              required
              value={limitPriceStr}
              onChange={(e) => setLimitPriceStr(e.target.value)}
              className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
            />
          </label>
        )}

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-400">
            Quantity ({pair.base})
          </span>
          <input
            type="number"
            step="any"
            required
            value={quantityStr}
            onChange={(e) => setQuantityStr(e.target.value)}
            className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
          />
        </label>

        {/* Allocation Presets */}
        <div className="grid grid-cols-4 gap-1">
          {[0.25, 0.5, 0.75, 1].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => applyPct(pct)}
              className="cursor-pointer rounded border border-slate-800 bg-[#06080d] py-1 font-mono text-[10px] text-slate-300 hover:border-slate-700 hover:bg-slate-800/70"
            >
              {pct * 100}%
            </button>
          ))}
        </div>

        {/* Strategy & Note */}
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-[10px] font-medium text-slate-400">Strategy Tag</span>
            <select
              value={strategyTag}
              onChange={(e) => setStrategyTag(e.target.value)}
              className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2 py-1.5 text-[11px] text-slate-200 outline-none focus:border-sky-500"
            >
              {STRATEGY_TAGS.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-medium text-slate-400">Journal Note</span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Setup reason..."
              className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2 py-1.5 text-[11px] text-slate-200 placeholder-slate-600 outline-none focus:border-sky-500"
            />
          </label>
        </div>

        {/* Summary */}
        <div className="mt-auto space-y-1 rounded-lg border border-slate-800/70 bg-[#06080d] p-2.5 font-mono text-[11px]">
          <div className="flex justify-between text-slate-400">
            <span>Est. Notional</span>
            <span className="tabular-nums text-slate-200">{formatMoney(notional, currency)}</span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Est. Fee</span>
            <span className="tabular-nums text-slate-300">{formatMoney(estFee, currency)}</span>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-md border px-2.5 py-1.5 text-[11px] ${
              feedback.type === 'error'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <button
          type="submit"
          className={`w-full cursor-pointer rounded-lg py-2.5 text-xs font-semibold tracking-wide transition-colors ${
            side === 'BUY'
              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              : 'bg-rose-500 text-white hover:bg-rose-400'
          }`}
        >
          {side === 'BUY' ? `Place Paper Buy (${pair.base})` : `Place Paper Sell (${pair.base})`}
        </button>
      </form>
    </section>
  );
};
