import React, { useState } from 'react';
import { BellPlus, Calculator, CheckCircle2, Trash2 } from 'lucide-react';
import { DisplayCurrency, MarketPair, PriceAlert } from '../types/trading';
import { formatAssetPrice, formatMoney } from '../services/marketData';

interface AlertsRiskViewProps {
  markets: MarketPair[];
  alerts: PriceAlert[];
  totalEquity: number;
  defaultRiskPct: number;
  currency: DisplayCurrency;
  onAddAlert: (symbol: string, condition: 'ABOVE' | 'BELOW', targetPrice: number) => void;
  onRemoveAlert: (id: string) => void;
}

export const AlertsRiskView: React.FC<AlertsRiskViewProps> = ({
  markets,
  alerts,
  totalEquity,
  defaultRiskPct,
  currency,
  onAddAlert,
  onRemoveAlert,
}) => {
  const [symbol, setSymbol] = useState(markets[0]?.symbol ?? 'BTCUSDT');
  const [condition, setCondition] = useState<'ABOVE' | 'BELOW'>('ABOVE');
  const [targetPriceStr, setTargetPriceStr] = useState('95000');

  // Position Sizing Calculator State
  const [riskPctStr, setRiskPctStr] = useState(String(defaultRiskPct));
  const [entryStr, setEntryStr] = useState(String(markets[0]?.price ?? 94000));
  const [stopStr, setStopStr] = useState(String(((markets[0]?.price ?? 94000) * 0.97).toFixed(2)));
  const [takeProfitStr, setTakeProfitStr] = useState(
    String(((markets[0]?.price ?? 94000) * 1.06).toFixed(2)),
  );

  const riskPct = parseFloat(riskPctStr) || 0;
  const entry = parseFloat(entryStr) || 0;
  const stop = parseFloat(stopStr) || 0;
  const tp = parseFloat(takeProfitStr) || 0;

  const riskUsd = totalEquity * (riskPct / 100);
  const stopDist = Math.abs(entry - stop);
  const recommendedQty = stopDist > 0 ? riskUsd / stopDist : 0;
  const positionNotional = recommendedQty * entry;
  const rewardDist = Math.abs(tp - entry);
  const rrRatio = stopDist > 0 ? rewardDist / stopDist : 0;

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetPriceStr);
    if (!Number.isFinite(target) || target <= 0) return;
    onAddAlert(symbol, condition, target);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Price Alerts */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-4">
        <div className="mb-3 flex items-center gap-2">
          <BellPlus className="h-4 w-4 text-sky-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Real-Time Price Alerts
          </h2>
        </div>

        <form onSubmit={handleCreateAlert} className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            aria-label="Alert Pair"
            className="rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-2 font-mono text-xs text-slate-200 outline-none focus:border-sky-500"
          >
            {markets.map((m) => (
              <option key={m.symbol} value={m.symbol}>
                {m.base}/USDT
              </option>
            ))}
          </select>

          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as 'ABOVE' | 'BELOW')}
            aria-label="Alert Condition"
            className="rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-2 font-mono text-xs text-slate-200 outline-none focus:border-sky-500"
          >
            <option value="ABOVE">Crosses Above</option>
            <option value="BELOW">Crosses Below</option>
          </select>

          <input
            type="number"
            step="any"
            required
            value={targetPriceStr}
            onChange={(e) => setTargetPriceStr(e.target.value)}
            placeholder="Target USD"
            aria-label="Alert Target Price"
            className="rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
          />

          <button
            type="submit"
            className="cursor-pointer rounded-md bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            Add Alert
          </button>
        </form>

        <div className="divide-y divide-slate-800/60">
          {alerts.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No price alerts configured. Alerts trigger automatically on live market ticks.
            </p>
          ) : (
            alerts.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2.5 font-mono text-xs">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      a.active
                        ? 'bg-sky-500/15 text-sky-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {a.active ? 'ACTIVE' : 'TRIGGERED'}
                  </span>
                  <span className="font-semibold text-slate-100">{a.symbol}</span>
                  <span className="text-slate-400">
                    {a.condition === 'ABOVE' ? '≥' : '≤'}{' '}
                    {formatAssetPrice(a.targetPrice, currency)}
                  </span>
                  {a.triggeredAt && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" />
                      {new Date(a.triggeredAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveAlert(a.id)}
                  aria-label="Delete alert"
                  className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Institutional Position Sizing & Risk Calculator */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Calculator className="h-4 w-4 text-emerald-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Institutional Position Sizing & Risk Calculator
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-[11px] text-slate-400">Risk per Trade (%)</span>
            <input
              type="number"
              step="0.1"
              value={riskPctStr}
              onChange={(e) => setRiskPctStr(e.target.value)}
              className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] text-slate-400">Entry Price (USD)</span>
            <input
              type="number"
              step="any"
              value={entryStr}
              onChange={(e) => setEntryStr(e.target.value)}
              className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] text-slate-400">Stop-Loss Price (USD)</span>
            <input
              type="number"
              step="any"
              value={stopStr}
              onChange={(e) => setStopStr(e.target.value)}
              className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] text-slate-400">Take-Profit Target (USD)</span>
            <input
              type="number"
              step="any"
              value={takeProfitStr}
              onChange={(e) => setTakeProfitStr(e.target.value)}
              className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
            />
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-800/80 bg-[#06080d] p-3 font-mono text-xs tabular-nums">
          <div>
            <span className="block text-[10px] text-slate-500">Max Capital at Risk</span>
            <span className="text-sm font-semibold text-rose-400">
              {formatMoney(riskUsd, currency)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">Optimal Position Size</span>
            <span className="text-sm font-semibold text-sky-400">
              {recommendedQty.toFixed(4)} units
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">Position Notional</span>
            <span className="text-sm font-semibold text-slate-200">
              {formatMoney(positionNotional, currency)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">Reward : Risk Ratio</span>
            <span
              className={`text-sm font-semibold ${
                rrRatio >= 2 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {rrRatio.toFixed(2)}R
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
