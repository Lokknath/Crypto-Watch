import React, { useEffect, useMemo, useState } from 'react';
import {
  Candle,
  DisplayCurrency,
  FeedStatus,
  MarketPair,
  OrderBookSnapshot,
  PriceAlert,
  Timeframe,
  TradingAccountState,
  UserPreferences,
} from './types/trading';
import {
  INITIAL_MARKETS,
  fetchCandles,
  fetchOrderBook,
  formatAssetPrice,
  formatMoney,
  generateSyntheticOrderBook,
  subscribeLiveTickers,
} from './services/marketData';
import {
  PlaceOrderInput,
  cancelOrder,
  computePortfolioMetrics,
  createInitialAccount,
  placeOrder,
  processMarketTick,
  resetPaperAccount,
} from './engine/paperTrading';
import { ActiveView, TopNav } from './components/TopNav';
import { MarketWatchlist } from './components/MarketWatchlist';
import { CandlestickChart } from './components/CandlestickChart';
import { OrderBookPanel } from './components/OrderBookPanel';
import { OrderTicket } from './components/OrderTicket';
import { PortfolioJournalView } from './components/PortfolioJournalView';
import { AlertsRiskView } from './components/AlertsRiskView';
import { PersonalizeView } from './components/PersonalizeView';

const STORAGE_KEY = 'cryptowatch_pro_account_v2';

function loadAccount(): TradingAccountState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialAccount();
    const parsed = JSON.parse(raw) as TradingAccountState;
    if (typeof parsed.cashBalance !== 'number' || !parsed.preferences) {
      return createInitialAccount();
    }
    return parsed;
  } catch {
    return createInitialAccount();
  }
}

export const App: React.FC = () => {
  const [account, setAccount] = useState<TradingAccountState>(loadAccount);
  const [markets, setMarkets] = useState<MarketPair[]>(INITIAL_MARKETS);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTCUSDT');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [orderBook, setOrderBook] = useState<OrderBookSnapshot>(() =>
    generateSyntheticOrderBook(INITIAL_MARKETS[0].price),
  );
  const [feedStatus, setFeedStatus] = useState<FeedStatus>('CONNECTING');
  const [activeView, setActiveView] = useState<ActiveView>('terminal');
  const [selectedBookPrice, setSelectedBookPrice] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Persist account state
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
    } catch {
      // Ignore storage quota errors
    }
  }, [account]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4000);
  };

  // Subscribe to live tickers
  useEffect(() => {
    const symbols = INITIAL_MARKETS.map((m) => m.symbol);
    const unsub = subscribeLiveTickers(
      symbols,
      (updates) => {
        setMarkets((prev) =>
          prev.map((m) => {
            const u = updates[m.symbol];
            if (!u) return m;
            if (u.price !== undefined) {
              return { ...m, ...u };
            }
            // Simulated random-walk tick when offline/blocked
            const drift = (Math.random() - 0.495) * 0.0022;
            const nextPrice = Math.max(m.price * 0.2, m.price * (1 + drift));
            return {
              ...m,
              price: nextPrice,
              high24h: Math.max(m.high24h, nextPrice),
              low24h: Math.min(m.low24h, nextPrice),
              change24h: u.change24h ?? m.change24h,
            };
          }),
        );
      },
      setFeedStatus,
    );
    return unsub;
  }, []);

  const selectedPair = useMemo(
    () => markets.find((m) => m.symbol === selectedSymbol) ?? markets[0],
    [markets, selectedSymbol],
  );

  const priceMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of markets) map[m.symbol] = m.price;
    return map;
  }, [markets]);

  // Process resting orders & price alerts on every price update
  useEffect(() => {
    setAccount((prev) => {
      if (prev.openOrders.length === 0 && prev.alerts.every((a) => !a.active)) {
        return prev;
      }
      const { state, triggeredAlerts, filledOrders } = processMarketTick(prev, priceMap);
      if (filledOrders.length > 0) {
        const o = filledOrders[0];
        showToast(`Order Filled: ${o.side} ${o.quantity} ${o.symbol} @ ${o.fillPrice}`);
      } else if (triggeredAlerts.length > 0) {
        const a = triggeredAlerts[0];
        showToast(`Price Alert: ${a.symbol} ${a.condition} ${a.targetPrice}`);
      }
      return state;
    });
  }, [priceMap]);

  // Load candles on pair or timeframe change
  useEffect(() => {
    let active = true;
    fetchCandles(selectedPair.symbol, timeframe, selectedPair.price).then(({ candles: data }) => {
      if (active) setCandles(data);
    });
    return () => {
      active = false;
    };
  }, [selectedPair.symbol, timeframe]);

  // Update last candle live
  useEffect(() => {
    setCandles((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      const price = selectedPair.price;
      const updated: Candle = {
        ...last,
        close: price,
        high: Math.max(last.high, price),
        low: Math.min(last.low, price),
      };
      return [...prev.slice(0, -1), updated];
    });
  }, [selectedPair.price]);

  // Poll order book
  useEffect(() => {
    let active = true;
    const loadBook = () => {
      fetchOrderBook(selectedPair.symbol, selectedPair.price).then((snap) => {
        if (active) setOrderBook(snap);
      });
    };
    loadBook();
    const timer = setInterval(loadBook, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selectedPair.symbol, selectedPair.price]);

  const metrics = useMemo(
    () => computePortfolioMetrics(account, priceMap),
    [account, priceMap],
  );

  const handlePlaceOrder = (input: PlaceOrderInput) => {
    const marketPrice = priceMap[input.symbol] ?? selectedPair.price;
    const result = placeOrder(account, input, marketPrice);
    if (!result.error) {
      setAccount(result.state);
    }
    return { error: result.error, filledImmediately: result.filledImmediately };
  };

  const handleCancelOrder = (orderId: string) => {
    setAccount((prev) => cancelOrder(prev, orderId));
  };

  const handleQuickClosePosition = (symbol: string, quantity: number) => {
    const marketPrice = priceMap[symbol];
    if (!marketPrice) return;
    const res = placeOrder(
      account,
      { symbol, side: 'SELL', type: 'MARKET', quantity, strategyTag: 'Desk Close' },
      marketPrice,
    );
    if (!res.error) {
      setAccount(res.state);
      showToast(`Closed ${symbol} position at market.`);
    }
  };

  const handleToggleWatchlist = (symbol: string) => {
    setAccount((prev) => {
      const exists = prev.preferences.watchlist.includes(symbol);
      const nextList = exists
        ? prev.preferences.watchlist.filter((s) => s !== symbol)
        : [...prev.preferences.watchlist, symbol];
      return {
        ...prev,
        preferences: { ...prev.preferences, watchlist: nextList },
      };
    });
  };

  const handleChangeCurrency = (displayCurrency: DisplayCurrency) => {
    setAccount((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, displayCurrency },
    }));
  };

  const handleSavePreferences = (nextPrefs: UserPreferences) => {
    setAccount((prev) => ({ ...prev, preferences: nextPrefs }));
  };

  const handleResetAccount = (newCapital: number) => {
    setAccount((prev) => resetPaperAccount(prev, newCapital));
    showToast(`Paper account reset to ${formatMoney(newCapital, account.preferences.displayCurrency)}`);
  };

  const handleAddAlert = (symbol: string, condition: 'ABOVE' | 'BELOW', targetPrice: number) => {
    const alert: PriceAlert = {
      id: `ALT-${Date.now().toString(36).toUpperCase()}`,
      symbol,
      condition,
      targetPrice,
      active: true,
      createdAt: Date.now(),
    };
    setAccount((prev) => ({ ...prev, alerts: [alert, ...prev.alerts] }));
  };

  const handleRemoveAlert = (id: string) => {
    setAccount((prev) => ({ ...prev, alerts: prev.alerts.filter((a) => a.id !== id) }));
  };

  const lockedSellQty = useMemo(
    () =>
      account.openOrders
        .filter((o) => o.symbol === selectedPair.symbol && o.side === 'SELL' && o.status === 'OPEN')
        .reduce((acc, o) => acc + o.quantity, 0),
    [account.openOrders, selectedPair.symbol],
  );

  const activeAlertsCount = account.alerts.filter((a) => a.active).length;

  return (
    <div className="flex min-h-screen flex-col bg-[#06080d] text-slate-100">
      <TopNav
        activeView={activeView}
        onSelectView={setActiveView}
        preferences={account.preferences}
        onChangeCurrency={handleChangeCurrency}
        metrics={metrics}
        feedStatus={feedStatus}
        activeAlertsCount={activeAlertsCount}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 rounded-lg border border-sky-500/40 bg-[#0b101b]/95 px-4 py-2.5 font-mono text-xs text-sky-200 shadow-2xl backdrop-blur"
        >
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-[1920px] flex-1 p-3 sm:p-4">
        {activeView === 'terminal' && (
          <div className="space-y-3">
            {/* Primary 4-column Institutional Terminal Grid */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              {/* Left: Watchlist & Screener */}
              <div className="lg:col-span-3 xl:col-span-2 min-h-[420px] max-h-[640px]">
                <MarketWatchlist
                  markets={markets}
                  selectedSymbol={selectedPair.symbol}
                  watchlist={account.preferences.watchlist}
                  currency={account.preferences.displayCurrency}
                  onSelectSymbol={setSelectedSymbol}
                  onToggleWatchlist={handleToggleWatchlist}
                />
              </div>

              {/* Center: Candlestick Chart */}
              <div
                className={`min-h-[420px] ${
                  account.preferences.showOrderBook
                    ? 'lg:col-span-6 xl:col-span-6'
                    : 'lg:col-span-6 xl:col-span-7'
                }`}
              >
                <CandlestickChart
                  pair={selectedPair}
                  candles={candles}
                  timeframe={timeframe}
                  currency={account.preferences.displayCurrency}
                  onChangeTimeframe={setTimeframe}
                />
              </div>

              {/* Mid-Right: L2 Order Book */}
              {account.preferences.showOrderBook && (
                <div className="lg:col-span-3 xl:col-span-2 min-h-[420px] max-h-[640px]">
                  <OrderBookPanel
                    book={orderBook}
                    base={selectedPair.base}
                    midPrice={selectedPair.price}
                    currency={account.preferences.displayCurrency}
                    onSelectPrice={(p) => setSelectedBookPrice(p)}
                  />
                </div>
              )}

              {/* Right: Paper Execution Ticket */}
              <div
                className={`min-h-[420px] ${
                  account.preferences.showOrderBook
                    ? 'lg:col-span-12 xl:col-span-2'
                    : 'lg:col-span-3 xl:col-span-3'
                }`}
              >
                <OrderTicket
                  pair={selectedPair}
                  cashBalance={account.cashBalance}
                  position={account.positions[selectedPair.symbol]}
                  lockedSellQty={lockedSellQty}
                  preferences={account.preferences}
                  currency={account.preferences.displayCurrency}
                  externalLimitPrice={selectedBookPrice}
                  onSubmitOrder={handlePlaceOrder}
                />
              </div>
            </div>

            {/* Bottom Strip: Active Positions & Resting Orders */}
            <div className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 font-mono text-xs">
                  <span className="font-semibold uppercase tracking-wider text-slate-300">
                    Desk Summary
                  </span>
                  <span className="text-slate-500">|</span>
                  <span className="text-slate-400">
                    Cash:{' '}
                    <strong className="text-slate-100">
                      {formatMoney(account.cashBalance, account.preferences.displayCurrency)}
                    </strong>
                  </span>
                  <span className="text-slate-400">
                    Unrealized:{' '}
                    <strong
                      className={
                        metrics.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }
                    >
                      {metrics.unrealizedPnl >= 0 ? '+' : ''}
                      {formatMoney(metrics.unrealizedPnl, account.preferences.displayCurrency)}
                    </strong>
                  </span>
                  <span className="text-slate-400">
                    Open Orders:{' '}
                    <strong className="text-sky-300">{account.openOrders.length}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('portfolio')}
                  className="cursor-pointer text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  Open Full Portfolio & Journal →
                </button>
              </div>

              {Object.keys(account.positions).length === 0 && account.openOrders.length === 0 ? (
                <div className="py-2 text-xs text-slate-500">
                  No active positions or resting orders. Use the Paper Execution ticket to open a trade.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {Object.values(account.positions).map((pos) => {
                    const mark = priceMap[pos.symbol] ?? pos.avgEntryPrice;
                    const uPnl = (mark - pos.avgEntryPrice) * pos.quantity;
                    return (
                      <div
                        key={pos.symbol}
                        className="flex items-center gap-3 rounded-lg border border-slate-800 bg-[#06080d] px-3 py-1.5 font-mono text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedSymbol(pos.symbol)}
                          className="cursor-pointer font-semibold text-slate-100 hover:text-sky-400"
                        >
                          {pos.base} {pos.quantity.toFixed(4)}
                        </button>
                        <span className="text-slate-400">
                          @ {formatAssetPrice(pos.avgEntryPrice, account.preferences.displayCurrency)}
                        </span>
                        <span className={uPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {uPnl >= 0 ? '+' : ''}
                          {formatMoney(uPnl, account.preferences.displayCurrency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickClosePosition(pos.symbol, pos.quantity)}
                          className="cursor-pointer rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-300 hover:bg-rose-500/25"
                        >
                          Close
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeView === 'portfolio' && (
          <PortfolioJournalView
            metrics={metrics}
            positions={account.positions}
            openOrders={account.openOrders}
            tradeHistory={account.tradeHistory}
            markets={markets}
            currency={account.preferences.displayCurrency}
            onCancelOrder={handleCancelOrder}
            onQuickClosePosition={handleQuickClosePosition}
            onSelectSymbolForChart={(sym) => {
              setSelectedSymbol(sym);
              setActiveView('terminal');
            }}
          />
        )}

        {activeView === 'alerts' && (
          <AlertsRiskView
            markets={markets}
            alerts={account.alerts}
            totalEquity={metrics.totalEquity}
            defaultRiskPct={account.preferences.defaultRiskPct}
            currency={account.preferences.displayCurrency}
            onAddAlert={handleAddAlert}
            onRemoveAlert={handleRemoveAlert}
          />
        )}

        {activeView === 'settings' && (
          <PersonalizeView
            preferences={account.preferences}
            onSavePreferences={handleSavePreferences}
            onResetAccount={handleResetAccount}
          />
        )}
      </main>
    </div>
  );
};

export default App;
