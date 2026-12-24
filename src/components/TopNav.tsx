import React from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  CandlestickChart as ChartIcon,
  Globe,
  Layers,
  Search,
  SlidersHorizontal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  DisplayCurrency,
  FeedStatus,
  GlobalMarketStats,
  PortfolioMetrics,
  UserPreferences,
} from '../types/trading';
import { formatMoney } from '../services/marketData';

export type ActiveView = 'terminal' | 'paper' | 'portfolio' | 'intel' | 'alerts' | 'settings';

interface TopNavProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  preferences: UserPreferences;
  onChangeCurrency: (currency: DisplayCurrency) => void;
  metrics: PortfolioMetrics;
  feedStatus: FeedStatus;
  activeAlertsCount: number;
  globalStats: GlobalMarketStats;
  onOpenCommandPalette: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeView,
  onSelectView,
  preferences,
  onChangeCurrency,
  metrics,
  feedStatus,
  activeAlertsCount,
  globalStats,
  onOpenCommandPalette,
}) => {
  const navItems: { id: ActiveView; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'terminal', label: 'Markets & Chart', icon: <ChartIcon className="h-4 w-4" /> },
    { id: 'paper', label: 'Paper Trading', icon: <Layers className="h-4 w-4" /> },
    { id: 'portfolio', label: 'Portfolio & Journal', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'intel', label: 'Intel & APIs', icon: <Globe className="h-4 w-4" /> },
    {
      id: 'alerts',
      label: 'Alerts & Risk',
      icon: <Bell className="h-4 w-4" />,
      badge: activeAlertsCount > 0 ? activeAlertsCount : undefined,
    },
    { id: 'settings', label: 'Personalize', icon: <SlidersHorizontal className="h-4 w-4" /> },
  ];

  const isPositive = metrics.totalPnl >= 0;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080c14]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-3 px-4 py-2">
        {/* Brand + Workspace */}
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-400">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-slate-100">
                CryptoWatch Pro
              </span>
              <span className="hidden rounded border border-slate-700/80 bg-slate-800/60 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-slate-300 sm:inline-block">
                {preferences.workspaceTitle}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span>{preferences.traderName}</span>
              <span className="text-slate-600">•</span>
              <span
                className={`inline-flex items-center gap-1 font-mono text-[10px] font-medium ${
                  feedStatus === 'LIVE'
                    ? 'text-emerald-400'
                    : feedStatus === 'CONNECTING'
                      ? 'text-sky-400'
                      : 'text-amber-400'
                }`}
              >
                {feedStatus === 'LIVE' ? (
                  <Wifi className="h-3 w-3" />
                ) : (
                  <WifiOff className="h-3 w-3" />
                )}
                {feedStatus === 'LIVE'
                  ? 'LIVE · BINANCE'
                  : feedStatus === 'CONNECTING'
                    ? 'CONNECTING'
                    : 'SIMULATED FEED'}
              </span>
              <span className="hidden text-slate-600 xl:inline">•</span>
              <span className="hidden font-mono text-[10px] text-slate-400 xl:inline">
                MCap {formatMoney(globalStats.totalMarketCapUsd, preferences.displayCurrency, true)} · BTC.D {globalStats.btcDominance.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav
          aria-label="Primary"
          className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800/80 bg-[#0b101b] p-1"
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-sky-500/15 text-sky-300 shadow-inner ring-1 ring-sky-500/30'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="ml-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.2 font-mono text-[10px] text-amber-300">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Cmd+K Search + Live Equity + Currency */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-700/80 bg-[#0b101b] px-2.5 py-1.5 text-xs text-slate-400 transition-colors hover:border-sky-500/50 hover:text-slate-200"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Quick Search</span>
            <kbd className="rounded border border-slate-700 bg-slate-800 px-1 py-0.5 font-mono text-[10px] text-slate-300">
              ⌘K
            </kbd>
          </button>

          <div className="hidden text-right md:block">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Paper Equity
            </div>
            <div className="flex items-center gap-2 font-mono text-sm font-semibold tabular-nums text-slate-100">
              <span>{formatMoney(metrics.totalEquity, preferences.displayCurrency)}</span>
              <span className={`text-xs ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                {isPositive ? '+' : ''}
                {metrics.totalReturnPct.toFixed(2)}%
              </span>
            </div>
          </div>

          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span className="sr-only">Display Currency</span>
            <select
              aria-label="Display Currency"
              value={preferences.displayCurrency}
              onChange={(e) => onChangeCurrency(e.target.value as DisplayCurrency)}
              className="cursor-pointer rounded-md border border-slate-700/80 bg-[#0b101b] px-2 py-1.5 font-mono text-xs text-slate-200 outline-none focus:border-sky-500"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="INR">INR (₹)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </label>
        </div>
      </div>
    </header>
  );
};
