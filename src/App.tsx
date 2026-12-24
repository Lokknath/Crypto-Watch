import React, { useEffect, useMemo, useState } from 'react';
import {
  Candle,
  DisplayCurrency,
  ExtensionSettings,
  FearGreedEntry,
  FeedStatus,
  GlobalMarketStats,
  MarketPair,
  NewsArticle,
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
  FALLBACK_FEAR_GREED,
  FALLBACK_GLOBAL_STATS,
  FALLBACK_NEWS,
  dispatchAlertsToChannels,
  fetchCryptoNews,
  fetchFearGreedIndex,
  fetchGlobalMarketStats,
  fetchTop100Markets,
} from './services/extensionsApi';
import {
  DEFAULT_EXTENSION_SETTINGS,
  PlaceOrderInput,
  cancelOrder,
  computePortfolioMetrics,
  createDemoPortfolio,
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
import { MarketIntelView } from './components/MarketIntelView';
import { CommandPalette } from './components/CommandPalette';

const STORAGE_KEY = 'cryptowatch_pro_account_v2';

function loadAccount(): TradingAccountState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialAccount();
    const parsed = JSON.parse(raw) as TradingAccountState;
    if (typeof parsed.cashBalance !== 'number' || !parsed.preferences) {
      return createInitialAccount();
    }
    return {
      ...parsed,
      preferences: {
        ...parsed.preferences,
        extensions: {
          ...DEFAULT_EXTENSION_SETTINGS,
          ...(parsed.preferences.extensions ?? {}),
        },
      },
    };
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
  const [commandOpen, setCommandOpen] = useState(false);

  const [showScreener, setShowScreener] = useState(true);
  const [showOrderBookPanel, setShowOrderBookPanel] = useState(true);
  const [showOrderTicket, setShowOrderTicket] = useState(true);
  const [chartFullscreen, setChartFullscreen] = useState(false);

  const [globalStats, setGlobalStats] = useState<GlobalMarketStats>(FALLBACK_GLOBAL_STATS);
  const [fearGreed, setFearGreed] = useState<FearGreedEntry[]>(FALLBACK_FEAR_GREED);
  const [news, setNews] = useState<NewsArticle[]>(FALLBACK_NEWS);

  // Persist account state
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
    } catch {
      // Ignore storage quota errors
    }
  }, [account]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4000);
  };

  // Load 3rd-party extensions data (CoinGecko Top 100, Global Macro, Fear & Greed, News)
  useEffect(() => {
    const ext = account.preferences.extensions;
    if (ext.enableCoinGecko) {
      fetchGlobalMarketStats(ext.coinGeckoApiKey).then(setGlobalStats);
      fetchTop100Markets(ext.coinGeckoApiKey).then((top100) => {
        if (!top100) return;
        setMarkets((prev) => {
          const prevMap = new Map(prev.map((m) => [m.symbol, m]));
          const inrMetals = INITIAL_MARKETS.filter((m) => m.quote === 'INR').map(
            (m) => prevMap.get(m.symbol) ?? m,
          );
          const mergedTop = top100.map((item) => {
            const existing = prevMap.get(item.symbol);
            return existing ? { ...item, price: existing.price } : item;
          });
          return [...inrMetals, ...mergedTop];
        });
      });
    }
    if (ext.enableFearGreed) {
      fetchFearGreedIndex().then(setFearGreed);
    }
    if (ext.enableNewsFeed) {
      fetchCryptoNews().then(setNews);
    }
  }, [
    account.preferences.extensions.enableCoinGecko,
    account.preferences.extensions.enableFearGreed,
    account.preferences.extensions.enableNewsFeed,
    account.preferences.extensions.coinGeckoApiKey,
  ]);

  // Subscribe to live Binance tickers for core + watchlist pairs
  const streamSymbolsKey = useMemo(() => {
    const set = new Set<string>([
      ...INITIAL_MARKETS.map((m) => m.symbol),
      ...account.preferences.watchlist,
      selectedSymbol,
    ]);
    return Array.from(set).slice(0, 30).join(',');
  }, [account.preferences.watchlist, selectedSymbol]);

  useEffect(() => {
    const symbols = streamSymbolsKey.split(',').filter(Boolean);
    const unsub = subscribeLiveTickers(
      symbols,
      (updates) => {
        setMarkets((prev) =>
          prev.map((m) => {
            if (m.quote === 'INR') {
              const drift = (Math.random() - 0.495) * 0.0012;
              const nextPrice = Math.max(m.price * 0.5, m.price * (1 + drift));
              return {
                ...m,
                price: nextPrice,
                high24h: Math.max(m.high24h, nextPrice),
                low24h: Math.min(m.low24h, nextPrice),
              };
            }
            const u = updates[m.symbol];
            if (!u) {
              // Gentle simulated tick for non-streamed pairs when in SIMULATED mode
              return m;
            }
            if (u.price !== undefined) {
              return { ...m, ...u };
            }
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
  }, [streamSymbolsKey]);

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
        const msg = `${o.side} ${o.quantity} ${o.symbol} @ ${o.fillPrice}`;
        showToast(`Order Filled: ${msg}`);
        if (prev.preferences.extensions.notifyOnOrderFill) {
          dispatchAlertsToChannels(prev.preferences.extensions, 'Paper Order Filled', msg);
        }
      } else if (triggeredAlerts.length > 0) {
        const a = triggeredAlerts[0];
        const msg = `${a.symbol} crossed ${a.condition} ${a.targetPrice}`;
        showToast(`Price Alert: ${msg}`);
        if (prev.preferences.extensions.notifyOnAlert) {
          dispatchAlertsToChannels(prev.preferences.extensions, 'Price Alert Triggered', msg);
        }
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
      if (result.filledImmediately && account.preferences.extensions.notifyOnOrderFill) {
        dispatchAlertsToChannels(
          account.preferences.extensions,
          'Paper Order Executed',
          `${input.side} ${input.quantity} ${input.symbol} @ ${marketPrice}`,
        );
      }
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

  const handleUpdateExtensions = (extensions: ExtensionSettings) => {
    setAccount((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, extensions },
    }));
  };

  const handleResetAccount = (newCapital: number) => {
    setAccount((prev) => resetPaperAccount(prev, newCapital));
    showToast(`Paper account reset to ${formatMoney(newCapital, account.preferences.displayCurrency)}`);
  };

  const handleLoadDemoPortfolio = () => {
    setAccount((prev) => createDemoPortfolio(prev.preferences, priceMap));
    showToast('Loaded sample multi-asset demo portfolio.');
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
  const effectiveScreener = !chartFullscreen && showScreener;
  const effectiveOrderBook =
    !chartFullscreen && account.preferences.showOrderBook && showOrderBookPanel;
  const effectiveOrderTicket = !chartFullscreen && showOrderTicket;

  const terminalChartSpan = (() => {
    if (effectiveScreener && effectiveOrderBook) return 'lg:col-span-6 xl:col-span-7';
    if (effectiveScreener && !effectiveOrderBook) return 'lg:col-span-9 xl:col-span-9';
    if (!effectiveScreener && effectiveOrderBook) return 'lg:col-span-9 xl:col-span-10';
    return 'lg:col-span-12 xl:col-span-12';
  })();

  const paperChartSpan = (() => {
    const used =
      (effectiveScreener ? 2 : 0) +
      (effectiveOrderBook ? 2 : 0) +
      (effectiveOrderTicket ? 2 : 0);
    const rem = 12 - used;
    if (rem === 12) return 'lg:col-span-12';
    if (rem === 10) return 'lg:col-span-9 xl:col-span-10';
    if (rem === 8) return 'lg:col-span-6 xl:col-span-8';
    return 'lg:col-span-6 xl:col-span-6';
  })();

  return (
    <div className="flex min-h-screen flex-col bg-[#0e1118] text-[#f1f5f9]">
      <TopNav
        activeView={activeView}
        onSelectView={setActiveView}
        preferences={account.preferences}
        onChangeCurrency={handleChangeCurrency}
        metrics={metrics}
        feedStatus={feedStatus}
        activeAlertsCount={activeAlertsCount}
        globalStats={globalStats}
        onOpenCommandPalette={() => setCommandOpen(true)}
      />

      <CommandPalette
        open={commandOpen}
        markets={markets}
        currency={account.preferences.displayCurrency}
        onClose={() => setCommandOpen(false)}
        onSelectSymbol={setSelectedSymbol}
        onSelectView={setActiveView}
        onLoadDemo={handleLoadDemoPortfolio}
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
            {/* Quick Commodities & Panel Controls Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2a2e39] bg-[#1e222d] px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Quick:
                </span>
                {['GOLDINR', 'SILVERINR', 'PAXGUSDT', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT'].map((sym) => {
                  const p = markets.find((m) => m.symbol === sym);
                  if (!p) return null;
                  const active = p.symbol === selectedPair.symbol;
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => setSelectedSymbol(sym)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 transition-colors ${
                        active
                          ? 'border-[#2962ff] bg-[#2962ff]/25 text-white'
                          : 'border-[#2a2e39] bg-[#131722] text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      <span className="font-bold">{p.base}</span>
                      <span className="text-slate-300">
                        {formatAssetPrice(p.price, account.preferences.displayCurrency, p.quote)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setChartFullscreen(false);
                    setShowScreener((v) => !v);
                  }}
                  className={`cursor-pointer rounded border px-2.5 py-1 font-medium ${
                    effectiveScreener
                      ? 'border-[#2962ff]/60 bg-[#2962ff]/20 text-sky-200'
                      : 'border-[#2a2e39] bg-[#131722] text-slate-300 hover:text-white'
                  }`}
                >
                  Screener {effectiveScreener ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChartFullscreen(false);
                    setShowOrderBookPanel((v) => !v);
                  }}
                  className={`cursor-pointer rounded border px-2.5 py-1 font-medium ${
                    effectiveOrderBook
                      ? 'border-[#2962ff]/60 bg-[#2962ff]/20 text-sky-200'
                      : 'border-[#2a2e39] bg-[#131722] text-slate-300 hover:text-white'
                  }`}
                >
                  Order Book {effectiveOrderBook ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setChartFullscreen((v) => !v)}
                  className={`cursor-pointer rounded border px-2.5 py-1 font-semibold ${
                    chartFullscreen
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                      : 'border-[#2a2e39] bg-[#131722] text-slate-200 hover:border-[#2962ff]'
                  }`}
                >
                  {chartFullscreen ? 'Restore Panels' : 'Full Chart'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('paper')}
                  className="cursor-pointer rounded-md bg-[#089981] px-3 py-1 font-semibold text-white hover:bg-emerald-500"
                >
                  Trade {selectedPair.base} →
                </button>
              </div>
            </div>

            {/* Markets & Chart Workspace */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              {effectiveScreener && (
                <div className="min-h-[540px] max-h-[740px] lg:col-span-3 xl:col-span-3">
                  <MarketWatchlist
                    markets={markets}
                    selectedSymbol={selectedPair.symbol}
                    watchlist={account.preferences.watchlist}
                    currency={account.preferences.displayCurrency}
                    onSelectSymbol={setSelectedSymbol}
                    onToggleWatchlist={handleToggleWatchlist}
                    onClose={() => setShowScreener(false)}
                  />
                </div>
              )}

              <div className={`min-h-[540px] ${terminalChartSpan}`}>
                <CandlestickChart
                  pair={selectedPair}
                  candles={candles}
                  orderBook={orderBook}
                  timeframe={timeframe}
                  currency={account.preferences.displayCurrency}
                  isFullscreen={chartFullscreen}
                  onToggleFullscreen={() => setChartFullscreen((v) => !v)}
                  onChangeTimeframe={setTimeframe}
                />
              </div>

              {effectiveOrderBook && (
                <div className="min-h-[540px] max-h-[740px] lg:col-span-3 xl:col-span-2">
                  <OrderBookPanel
                    book={orderBook}
                    base={selectedPair.base}
                    quote={selectedPair.quote}
                    midPrice={selectedPair.price}
                    currency={account.preferences.displayCurrency}
                    onSelectPrice={(p) => setSelectedBookPrice(p)}
                    onClose={() => setShowOrderBookPanel(false)}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {activeView === 'paper' && (
          <div className="space-y-3">
            {/* Paper Tab Panel Layout Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2a2e39] bg-[#1e222d] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <span className="font-bold uppercase tracking-wider text-white">
                  Paper Trading Desk
                </span>
                <span className="text-slate-500">|</span>
                <span className="text-slate-300">
                  {selectedPair.base}/{selectedPair.quote}:{' '}
                  <strong className="text-white">
                    {formatAssetPrice(selectedPair.price, account.preferences.displayCurrency, selectedPair.quote)}
                  </strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setChartFullscreen(false);
                    setShowScreener((v) => !v);
                  }}
                  className={`cursor-pointer rounded border px-2.5 py-1 font-medium ${
                    effectiveScreener
                      ? 'border-[#2962ff]/60 bg-[#2962ff]/20 text-sky-200'
                      : 'border-[#2a2e39] bg-[#131722] text-slate-300 hover:text-white'
                  }`}
                >
                  Screener {effectiveScreener ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChartFullscreen(false);
                    setShowOrderBookPanel((v) => !v);
                  }}
                  className={`cursor-pointer rounded border px-2.5 py-1 font-medium ${
                    effectiveOrderBook
                      ? 'border-[#2962ff]/60 bg-[#2962ff]/20 text-sky-200'
                      : 'border-[#2a2e39] bg-[#131722] text-slate-300 hover:text-white'
                  }`}
                >
                  Order Book {effectiveOrderBook ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChartFullscreen(false);
                    setShowOrderTicket((v) => !v);
                  }}
                  className={`cursor-pointer rounded border px-2.5 py-1 font-medium ${
                    effectiveOrderTicket
                      ? 'border-[#2962ff]/60 bg-[#2962ff]/20 text-sky-200'
                      : 'border-[#2a2e39] bg-[#131722] text-slate-300 hover:text-white'
                  }`}
                >
                  Order Ticket {effectiveOrderTicket ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setChartFullscreen((v) => !v)}
                  className={`cursor-pointer rounded border px-2.5 py-1 font-semibold ${
                    chartFullscreen
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                      : 'border-[#2a2e39] bg-[#131722] text-slate-200 hover:border-[#2962ff]'
                  }`}
                >
                  {chartFullscreen ? 'Restore Panels' : 'Full Chart'}
                </button>
              </div>
            </div>

            {/* Full-Screen Paper Trading Terminal */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              {effectiveScreener && (
                <div className="min-h-[520px] max-h-[720px] lg:col-span-3 xl:col-span-2">
                  <MarketWatchlist
                    markets={markets}
                    selectedSymbol={selectedPair.symbol}
                    watchlist={account.preferences.watchlist}
                    currency={account.preferences.displayCurrency}
                    onSelectSymbol={setSelectedSymbol}
                    onToggleWatchlist={handleToggleWatchlist}
                    onClose={() => setShowScreener(false)}
                  />
                </div>
              )}

              <div className={`min-h-[520px] ${paperChartSpan}`}>
                <CandlestickChart
                  pair={selectedPair}
                  candles={candles}
                  orderBook={orderBook}
                  timeframe={timeframe}
                  currency={account.preferences.displayCurrency}
                  isFullscreen={chartFullscreen}
                  onToggleFullscreen={() => setChartFullscreen((v) => !v)}
                  onChangeTimeframe={setTimeframe}
                />
              </div>

              {effectiveOrderBook && (
                <div className="min-h-[520px] max-h-[720px] lg:col-span-3 xl:col-span-2">
                  <OrderBookPanel
                    book={orderBook}
                    base={selectedPair.base}
                    quote={selectedPair.quote}
                    midPrice={selectedPair.price}
                    currency={account.preferences.displayCurrency}
                    onSelectPrice={(p) => setSelectedBookPrice(p)}
                    onClose={() => setShowOrderBookPanel(false)}
                  />
                </div>
              )}

              {effectiveOrderTicket && (
                <div className="min-h-[520px] lg:col-span-12 xl:col-span-2">
                  <OrderTicket
                    pair={selectedPair}
                    cashBalance={account.cashBalance}
                    position={account.positions[selectedPair.symbol]}
                    lockedSellQty={lockedSellQty}
                    preferences={account.preferences}
                    currency={account.preferences.displayCurrency}
                    externalLimitPrice={selectedBookPrice}
                    onSubmitOrder={handlePlaceOrder}
                    onClose={() => setShowOrderTicket(false)}
                  />
                </div>
              )}
            </div>

            {/* Bottom Strip: Active Positions & Resting Orders */}
            <div className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                  <span className="font-semibold uppercase tracking-wider text-slate-300">
                    Paper Desk Summary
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
                <div className="flex flex-wrap items-center justify-between gap-2 py-1 text-xs text-slate-500">
                  <span>
                    No active positions or resting orders. Use Paper Execution or load a sample portfolio.
                  </span>
                  <button
                    type="button"
                    onClick={handleLoadDemoPortfolio}
                    className="cursor-pointer rounded border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/20"
                  >
                    Load Demo Portfolio
                  </button>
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
            onLoadDemoPortfolio={handleLoadDemoPortfolio}
            onResetAccount={handleResetAccount}
          />
        )}

        {activeView === 'intel' && (
          <MarketIntelView
            globalStats={globalStats}
            fearGreed={fearGreed}
            news={news}
            extensions={account.preferences.extensions}
            currency={account.preferences.displayCurrency}
            onUpdateExtensions={handleUpdateExtensions}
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
            account={account}
            preferences={account.preferences}
            onSavePreferences={handleSavePreferences}
            onResetAccount={handleResetAccount}
            onLoadDemoPortfolio={handleLoadDemoPortfolio}
            onImportAccount={(imported) => {
              setAccount(imported);
              showToast('Workspace restored from JSON backup.');
            }}
          />
        )}
      </main>
    </div>
  );
};

export default App;
