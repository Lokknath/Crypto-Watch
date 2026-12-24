import React, { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { DisplayCurrency, UserPreferences } from '../types/trading';

interface PersonalizeViewProps {
  preferences: UserPreferences;
  onSavePreferences: (next: UserPreferences) => void;
  onResetAccount: (newCapital: number) => void;
}

export const PersonalizeView: React.FC<PersonalizeViewProps> = ({
  preferences,
  onSavePreferences,
  onResetAccount,
}) => {
  const [form, setForm] = useState<UserPreferences>(preferences);
  const [resetCapitalStr, setResetCapitalStr] = useState(String(preferences.initialCapital));
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePreferences(form);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleReset = () => {
    const cap = parseFloat(resetCapitalStr);
    if (!Number.isFinite(cap) || cap <= 0) return;
    onResetAccount(cap);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Personalization & Desk Preferences */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-5">
        <h2 className="mb-1 text-sm font-semibold text-slate-100">
          Desk Personalization & Execution Settings
        </h2>
        <p className="mb-4 text-xs text-slate-400">
          Customize your trading desk identity, base display currency, fee tier, and terminal layout. All settings persist locally.
        </p>

        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Trader / Desk Name</span>
              <input
                type="text"
                value={form.traderName}
                onChange={(e) => setForm({ ...form, traderName: e.target.value })}
                className="w-full rounded-md border border-slate-800 bg-[#06080d] px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-500"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Workspace Badge</span>
              <input
                type="text"
                value={form.workspaceTitle}
                onChange={(e) => setForm({ ...form, workspaceTitle: e.target.value })}
                className="w-full rounded-md border border-slate-800 bg-[#06080d] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Display Currency</span>
              <select
                value={form.displayCurrency}
                onChange={(e) =>
                  setForm({ ...form, displayCurrency: e.target.value as DisplayCurrency })
                }
                className="w-full rounded-md border border-slate-800 bg-[#06080d] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="INR">INR (₹)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Default Risk (%)</span>
              <input
                type="number"
                step="0.25"
                min="0.1"
                max="25"
                value={form.defaultRiskPct}
                onChange={(e) =>
                  setForm({ ...form, defaultRiskPct: parseFloat(e.target.value) || 1 })
                }
                className="w-full rounded-md border border-slate-800 bg-[#06080d] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Taker Fee (bps)</span>
              <input
                type="number"
                step="1"
                min="0"
                max="100"
                value={form.feeRateBps}
                onChange={(e) =>
                  setForm({ ...form, feeRateBps: parseFloat(e.target.value) || 0 })
                }
                className="w-full rounded-md border border-slate-800 bg-[#06080d] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
              />
            </label>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#06080d] px-3 py-2.5">
            <div>
              <div className="text-xs font-medium text-slate-200">Show L2 Order Book</div>
              <div className="text-[11px] text-slate-500">
                Display depth ladder beside the candlestick chart
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.showOrderBook}
              onChange={(e) => setForm({ ...form, showOrderBook: e.target.checked })}
              className="h-4 w-4 cursor-pointer accent-sky-500"
            />
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              <Save className="h-3.5 w-3.5" />
              Save Preferences
            </button>
            {savedNotice && (
              <span className="text-xs text-emerald-400">Preferences saved to workspace.</span>
            )}
          </div>
        </form>
      </section>

      {/* Paper Account Capital & Reset */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-5">
        <h2 className="mb-1 text-sm font-semibold text-slate-100">
          Paper Capital & Account Reset
        </h2>
        <p className="mb-4 text-xs text-slate-400">
          Reset your simulated portfolio balance, open orders, and trade history while keeping your watchlist and desk preferences.
        </p>

        <div className="mb-3 grid grid-cols-4 gap-2">
          {[10_000, 100_000, 250_000, 1_000_000].map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setResetCapitalStr(String(amt))}
              className="cursor-pointer rounded-md border border-slate-800 bg-[#06080d] py-2 font-mono text-xs text-slate-200 hover:border-sky-500/50 hover:text-sky-300"
            >
              ${(amt / 1000).toLocaleString()}K
            </button>
          ))}
        </div>

        <label className="mb-4 block">
          <span className="mb-1 block text-xs text-slate-400">Starting Paper Capital (USD)</span>
          <input
            type="number"
            min="100"
            step="100"
            value={resetCapitalStr}
            onChange={(e) => setResetCapitalStr(e.target.value)}
            className="w-full rounded-md border border-slate-800 bg-[#06080d] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
          />
        </label>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Paper Portfolio
        </button>
      </section>
    </div>
  );
};
