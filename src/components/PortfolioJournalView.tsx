import React, { useMemo, useState } from 'react';
import { Download, RotateCcw, Sparkles, Trash2, XCircle } from 'lucide-react';
import {
  DisplayCurrency,
  MarketPair,
  PaperOrder,
  PortfolioMetrics,
  Position,
  TradeRecord,
} from '../types/trading';
import { formatAssetPrice, formatMoney } from '../services/marketData';

interface PortfolioJournalViewProps {
  metrics: PortfolioMetrics;
  positions: Record<string, Position>;
  openOrders: PaperOrder[];
  tradeHistory: TradeRecord[];
  markets: MarketPair[];
  currency: DisplayCurrency;
  onCancelOrder: (orderId: string) => void;
  onQuickClosePosition: (symbol: string, quantity: number) => void;
  onSelectSymbolForChart: (symbol: string) => void;
  onLoadDemoPortfolio: () => void;
  onResetAccount: (capital: number) => void;
}

export const PortfolioJournalView: React.FC<PortfolioJournalViewProps> = ({
  metrics,
  positions,
  openOrders,
  tradeHistory,
  markets,
  currency,
  onCancelOrder,
  onQuickClosePosition,
  onSelectSymbolForChart,
  onLoadDemoPortfolio,
  onResetAccount,
}) => {
  const [filterText, setFilterText] = useState('');
  const [resetCapStr, setResetCapStr] = useState('100000');

  const priceMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of markets) map[m.symbol] = m.price;
    return map;
  }, [markets]);

  const positionList = Object.values(positions);

  const filteredTrades = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return tradeHistory;
    return tradeHistory.filter(
      (t) =>
        t.symbol.toLowerCase().includes(q) ||
        (t.strategyTag?.toLowerCase().includes(q) ?? false) ||
        (t.note?.toLowerCase().includes(q) ?? false),
    );
  }, [tradeHistory, filterText]);

  const exportCsv = () => {
    const header = 'TradeID,Timestamp,Symbol,Side,Type,Quantity,PriceUSD,FeeUSD,TotalUSD,RealizedPnL,Strategy,Note';
    const rows = tradeHistory.map((t) =>
      [
        t.id,
        new Date(t.timestamp).toISOString(),
        t.symbol,
        t.side,
        t.type,
        t.quantity,
        t.price,
        t.fee.toFixed(4),
        t.total.toFixed(2),
        t.realizedPnl.toFixed(2),
        `"${t.strategyTag ?? ''}"`,
        `"${(t.note ?? '').replace(/"/g, '""')}"`,
      ].join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cryptowatch-journal-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kpis = [
    {
      label: 'Total Equity',
      value: formatMoney(metrics.totalEquity, currency),
      sub: `${metrics.totalReturnPct >= 0 ? '+' : ''}${metrics.totalReturnPct.toFixed(2)}% vs Initial`,
      positive: metrics.totalReturnPct >= 0,
    },
    {
      label: 'Available Cash',
      value: formatMoney(metrics.cashBalance, currency),
      sub: `Positions: ${formatMoney(metrics.positionsValue, currency)}`,
      positive: true,
    },
    {
      label: 'Unrealized PnL',
      value: formatMoney(metrics.unrealizedPnl, currency),
      sub: `Realized: ${formatMoney(metrics.realizedPnl, currency)}`,
      positive: metrics.unrealizedPnl >= 0,
    },
    {
      label: 'Win Rate / Volume',
      value: `${metrics.winRatePct.toFixed(1)}%`,
      sub: `${metrics.closedTradesCount} exits · ${formatMoney(metrics.totalVolumeTraded, currency, true)} vol`,
      positive: metrics.winRatePct >= 50,
    },
  ];

  const allocationSlices = useMemo(() => {
    const total = Math.max(1, metrics.totalEquity);
    const colors = ['bg-sky-500', 'bg-emerald-500', 'bg-amber-500', 'bg-purple-500', 'bg-rose-500'];
    const slices = positionList.map((pos, idx) => {
      const val = pos.quantity * (priceMap[pos.symbol] ?? pos.avgEntryPrice);
      return {
        label: pos.base,
        value: val,
        pct: (val / total) * 100,
        color: colors[idx % colors.length],
      };
    });
    slices.push({
      label: 'Cash',
      value: metrics.cashBalance,
      pct: (metrics.cashBalance / total) * 100,
      color: 'bg-slate-600',
    });
    return slices.filter((s) => s.pct > 0.1);
  }, [positionList, priceMap, metrics]);

  const strategyStats = useMemo(() => {
    const map: Record<string, { trades: number; volume: number; realizedPnl: number }> = {};
    for (const t of tradeHistory) {
      const tag = t.strategyTag || 'Untagged';
      if (!map[tag]) map[tag] = { trades: 0, volume: 0, realizedPnl: 0 };
      map[tag].trades += 1;
      map[tag].volume += t.total;
      map[tag].realizedPnl += t.realizedPnl;
    }
    return Object.entries(map);
  }, [tradeHistory]);

  return (
    <div className="space-y-4">
      {/* Portfolio Reset & Demo Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2a2e39] bg-[#1e222d] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Portfolio Reset:
          </span>
          {[10_000, 100_000, 250_000, 1_000_000].map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setResetCapStr(String(amt))}
              className={`cursor-pointer rounded border px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                Number(resetCapStr) === amt
                  ? 'border-[#2962ff] bg-[#2962ff]/20 text-white'
                  : 'border-[#2a2e39] bg-[#131722] text-slate-200 hover:border-slate-500'
              }`}
            >
              ${(amt / 1000).toLocaleString()}K
            </button>
          ))}
          <input
            type="number"
            min="100"
            step="100"
            value={resetCapStr}
            onChange={(e) => setResetCapStr(e.target.value)}
            aria-label="Custom Reset Capital"
            className="w-28 rounded border border-[#2a2e39] bg-[#131722] px-2.5 py-1 font-mono text-xs text-white outline-none focus:border-[#2962ff]"
          />
          <button
            type="button"
            onClick={() => {
              const cap = parseFloat(resetCapStr);
              if (Number.isFinite(cap) && cap > 0) onResetAccount(cap);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#f23645]/50 bg-[#f23645]/20 px-3 py-1 text-xs font-semibold text-rose-200 hover:bg-[#f23645]/30"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Portfolio
          </button>
        </div>

        <button
          type="button"
          onClick={onLoadDemoPortfolio}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2962ff] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Load Demo Portfolio
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-4"
          >
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {kpi.label}
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-100">
              {kpi.value}
            </div>
            <div
              className={`mt-1 font-mono text-xs tabular-nums ${
                kpi.positive ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Allocation & Strategy Analytics */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-4">
          <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
            Portfolio Allocation
          </h2>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-800">
            {allocationSlices.map((s) => (
              <div
                key={s.label}
                className={s.color}
                style={{ width: `${s.pct}%` }}
                title={`${s.label}: ${s.pct.toFixed(1)}%`}
              />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 font-mono text-xs">
            {allocationSlices.map((s) => (
              <div key={s.label} className="flex items-center gap-1.5">
                <span className={`inline-block h-2.5 w-2.5 rounded-sm ${s.color}`} />
                <span className="text-slate-200">{s.label}</span>
                <span className="text-slate-400">{s.pct.toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-4">
          <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
            Strategy Breakdown
          </h2>
          {strategyStats.length === 0 ? (
            <p className="text-xs text-slate-500">
              Tag your trades in the Paper Execution ticket to compare strategy performance.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {strategyStats.map(([tag, st]) => (
                <div
                  key={tag}
                  className="rounded-lg border border-slate-800 bg-[#06080d] px-3 py-2 font-mono text-xs"
                >
                  <div className="font-sans text-[11px] font-semibold text-sky-300">{tag}</div>
                  <div className="mt-0.5 text-slate-300">{st.trades} trades</div>
                  <div className={st.realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {st.realizedPnl >= 0 ? '+' : ''}
                    {formatMoney(st.realizedPnl, currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Open Positions */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0b101b]">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Open Positions ({positionList.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-slate-800/70 bg-[#06080d]/50 text-[10px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Asset</th>
                <th className="px-4 py-2.5 text-right">Quantity</th>
                <th className="px-4 py-2.5 text-right">Avg Entry</th>
                <th className="px-4 py-2.5 text-right">Mark Price</th>
                <th className="px-4 py-2.5 text-right">Market Value</th>
                <th className="px-4 py-2.5 text-right">Unrealized PnL</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 tabular-nums">
              {positionList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center font-sans text-xs text-slate-500">
                    No open positions. Place a paper trade in the Terminal tab to track live PnL.
                  </td>
                </tr>
              ) : (
                positionList.map((pos) => {
                  const mark = priceMap[pos.symbol] ?? pos.avgEntryPrice;
                  const value = pos.quantity * mark;
                  const uPnl = (mark - pos.avgEntryPrice) * pos.quantity;
                  const uPnlPct =
                    pos.avgEntryPrice > 0 ? ((mark - pos.avgEntryPrice) / pos.avgEntryPrice) * 100 : 0;

                  return (
                    <tr key={pos.symbol} className="hover:bg-slate-800/30">
                      <td className="px-4 py-2.5 font-semibold text-slate-100">
                        <button
                          type="button"
                          onClick={() => onSelectSymbolForChart(pos.symbol)}
                          className="cursor-pointer hover:text-sky-400"
                        >
                          {pos.base}/USDT
                        </button>
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-200">
                        {pos.quantity.toFixed(6)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-300">
                        {formatAssetPrice(pos.avgEntryPrice, currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-200">
                        {formatAssetPrice(mark, currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-100">
                        {formatMoney(value, currency)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right ${
                          uPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {uPnl >= 0 ? '+' : ''}
                        {formatMoney(uPnl, currency)} ({uPnlPct.toFixed(2)}%)
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onQuickClosePosition(pos.symbol, pos.quantity)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[10px] font-medium text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3 w-3" />
                          Close Market
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Open Orders */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0b101b]">
        <div className="border-b border-slate-800/80 px-4 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Open Resting Orders ({openOrders.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-slate-800/70 bg-[#06080d]/50 text-[10px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Time</th>
                <th className="px-4 py-2.5">Pair</th>
                <th className="px-4 py-2.5">Side / Type</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5 text-right">Limit Price</th>
                <th className="px-4 py-2.5 text-right">Stop Price</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 tabular-nums">
              {openOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-5 text-center font-sans text-xs text-slate-500">
                    No open limit or stop-limit orders.
                  </td>
                </tr>
              ) : (
                openOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 text-slate-400">
                      {new Date(ord.createdAt).toLocaleTimeString()}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-100">{ord.symbol}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={ord.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}
                      >
                        {ord.side}
                      </span>{' '}
                      <span className="text-slate-400">{ord.type}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-200">{ord.quantity}</td>
                    <td className="px-4 py-2.5 text-right text-slate-200">
                      {formatAssetPrice(ord.limitPrice, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-400">
                      {ord.stopPrice ? formatAssetPrice(ord.stopPrice, currency) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onCancelOrder(ord.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 bg-slate-800/70 px-2 py-1 text-[10px] text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <XCircle className="h-3 w-3" />
                        Cancel
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Trade Journal */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0b101b]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Execution History & Trade Journal ({filteredTrades.length})
          </h2>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Search pair, tag, note..."
              className="rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={exportCsv}
              disabled={tradeHistory.length === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/60 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-slate-800/70 bg-[#06080d]/50 text-[10px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Pair</th>
                <th className="px-4 py-2.5">Side</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5 text-right">Fill Price</th>
                <th className="px-4 py-2.5 text-right">Fee</th>
                <th className="px-4 py-2.5 text-right">Realized PnL</th>
                <th className="px-4 py-2.5">Strategy / Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 tabular-nums">
              {filteredTrades.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center font-sans text-xs text-slate-500">
                    No executed trades recorded yet.
                  </td>
                </tr>
              ) : (
                filteredTrades.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 text-slate-400">
                      {new Date(t.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-100">{t.symbol}</td>
                    <td
                      className={`px-4 py-2.5 font-semibold ${
                        t.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {t.side}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-200">
                      {t.quantity.toFixed(6)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-200">
                      {formatAssetPrice(t.price, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-400">
                      {formatMoney(t.fee, currency)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right ${
                        t.side === 'BUY'
                          ? 'text-slate-500'
                          : t.realizedPnl >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {t.side === 'BUY'
                        ? '—'
                        : `${t.realizedPnl >= 0 ? '+' : ''}${formatMoney(t.realizedPnl, currency)}`}
                    </td>
                    <td className="px-4 py-2.5 font-sans text-slate-300">
                      {t.strategyTag && (
                        <span className="mr-1.5 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                          {t.strategyTag}
                        </span>
                      )}
                      <span className="text-slate-400">{t.note ?? ''}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
