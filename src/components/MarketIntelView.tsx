import React, { useMemo, useState } from 'react';
import {
  BellRing,
  ExternalLink,
  Gauge,
  Globe,
  Newspaper,
  Plug,
  Send,
} from 'lucide-react';
import {
  DisplayCurrency,
  ExtensionSettings,
  FearGreedEntry,
  GlobalMarketStats,
  NewsArticle,
} from '../types/trading';
import { formatMoney } from '../services/marketData';
import { WebhookDispatchResult, dispatchAlertsToChannels } from '../services/extensionsApi';

interface MarketIntelViewProps {
  globalStats: GlobalMarketStats;
  fearGreed: FearGreedEntry[];
  news: NewsArticle[];
  extensions: ExtensionSettings;
  currency: DisplayCurrency;
  onUpdateExtensions: (next: ExtensionSettings) => void;
}

const INSTITUTIONAL_LINKS = [
  { name: 'DeFiLlama', desc: 'TVL, stablecoins & protocol yields', url: 'https://defillama.com' },
  { name: 'Dune Analytics', desc: 'Community on-chain SQL dashboards', url: 'https://dune.com' },
  { name: 'CoinGlass', desc: 'Funding rates, OI & liquidations', url: 'https://www.coinglass.com' },
  { name: 'Glassnode Studio', desc: 'Institutional on-chain metrics', url: 'https://studio.glassnode.com' },
  { name: 'Messari Research', desc: 'Quarterly protocol & macro reports', url: 'https://messari.io' },
  { name: 'TradingView Crypto', desc: 'Multi-exchange supercharts', url: 'https://www.tradingview.com/markets/cryptocurrencies/' },
];

export const MarketIntelView: React.FC<MarketIntelViewProps> = ({
  globalStats,
  fearGreed,
  news,
  extensions,
  currency,
  onUpdateExtensions,
}) => {
  const [extForm, setExtForm] = useState<ExtensionSettings>(extensions);
  const [newsFilter, setNewsFilter] = useState('ALL');
  const [testResults, setTestResults] = useState<WebhookDispatchResult[] | null>(null);
  const [testing, setTesting] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  const currentFng = fearGreed[0] ?? { value: 50, classification: 'Neutral', timestamp: 0 };

  const fngColor =
    currentFng.value >= 60
      ? 'text-emerald-400'
      : currentFng.value >= 40
        ? 'text-amber-400'
        : 'text-rose-400';

  const newsCategories = useMemo(() => {
    const set = new Set<string>(['ALL']);
    for (const n of news) {
      for (const c of n.categories) set.add(c);
    }
    return Array.from(set).slice(0, 8);
  }, [news]);

  const filteredNews = useMemo(() => {
    if (newsFilter === 'ALL') return news;
    return news.filter((n) => n.categories.includes(newsFilter));
  }, [news, newsFilter]);

  const handleSaveExtensions = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateExtensions(extForm);
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 2500);
  };

  const handleTestWebhooks = async () => {
    setTesting(true);
    onUpdateExtensions(extForm);
    const res = await dispatchAlertsToChannels(
      extForm,
      'Test Alert from CryptoWatch Pro',
      'Your Discord / Telegram / WhatsApp / Custom webhook integration is active.',
    );
    setTestResults(res);
    setTesting(false);
  };

  return (
    <div className="space-y-4">
      {/* Global Macro Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-3.5">
          <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
            <Globe className="h-3.5 w-3.5 text-sky-400" />
            Total Market Cap
          </div>
          <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-100">
            {formatMoney(globalStats.totalMarketCapUsd, currency, true)}
          </div>
          <div
            className={`font-mono text-[11px] ${
              globalStats.marketCapChange24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {globalStats.marketCapChange24hPct >= 0 ? '+' : ''}
            {globalStats.marketCapChange24hPct.toFixed(2)}% (24h)
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-3.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            24h Global Volume
          </div>
          <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-100">
            {formatMoney(globalStats.totalVolume24hUsd, currency, true)}
          </div>
          <div className="font-mono text-[11px] text-slate-500">Spot & Derivatives</div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-3.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            BTC / ETH Dominance
          </div>
          <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-100">
            {globalStats.btcDominance.toFixed(1)}%{' '}
            <span className="text-sm font-normal text-slate-400">
              / {globalStats.ethDominance.toFixed(1)}%
            </span>
          </div>
          <div className="font-mono text-[11px] text-slate-500">
            {globalStats.activeCryptocurrencies.toLocaleString()} active assets
          </div>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-800/80 bg-[#0b101b] p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
              <Gauge className="h-3.5 w-3.5 text-amber-400" />
              Fear & Greed Index (Alternative.me)
            </div>
            <span className={`font-mono text-xs font-semibold ${fngColor}`}>
              {currentFng.value}/100 · {currentFng.classification}
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all"
              style={{ width: `${Math.min(100, Math.max(0, currentFng.value))}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-slate-500">
            {fearGreed.slice(0, 7).map((entry, idx) => (
              <span key={idx}>
                {idx === 0 ? 'Today' : `-${idx}d`}: <strong className="text-slate-300">{entry.value}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Main 2-Column Grid: News + 3rd-Party Extensions/Webhooks */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Live Crypto News Feed */}
        <section className="flex flex-col rounded-xl border border-slate-800/80 bg-[#0b101b] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-3">
            <div className="flex items-center gap-2">
              <Newspaper className="h-4 w-4 text-sky-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Live Market Intelligence & News
              </h2>
            </div>
            <div className="flex flex-wrap gap-1">
              {newsCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewsFilter(cat)}
                  className={`cursor-pointer rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                    newsFilter === cat
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'bg-[#06080d] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[540px] divide-y divide-slate-800/60 overflow-y-auto">
            {filteredNews.map((article) => (
              <a
                key={article.id}
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block px-4 py-3 transition-colors hover:bg-slate-800/30"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-medium leading-snug text-slate-100 hover:text-sky-300">
                      {article.title}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                      <span className="font-semibold text-slate-300">{article.source}</span>
                      <span>•</span>
                      <span>{new Date(article.publishedAt).toLocaleString()}</span>
                      {article.categories.map((c) => (
                        <span
                          key={c}
                          className="rounded bg-slate-800/80 px-1.5 py-0.5 text-slate-300"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                  <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                </div>
              </a>
            ))}
          </div>
        </section>

        {/* 3rd-Party API Extensions & Multi-Channel Webhook Alerts */}
        <section className="space-y-4 lg:col-span-5">
          <form
            onSubmit={handleSaveExtensions}
            className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-4"
          >
            <div className="mb-3 flex items-center gap-2">
              <Plug className="h-4 w-4 text-emerald-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                3rd-Party API Extensions & Webhook Alerts
              </h2>
            </div>

            <div className="mb-3 grid grid-cols-3 gap-2 text-[11px]">
              <label className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-800 bg-[#06080d] px-2.5 py-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={extForm.enableCoinGecko}
                  onChange={(e) => setExtForm({ ...extForm, enableCoinGecko: e.target.checked })}
                  className="accent-sky-500"
                />
                CoinGecko Top 100
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-800 bg-[#06080d] px-2.5 py-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={extForm.enableFearGreed}
                  onChange={(e) => setExtForm({ ...extForm, enableFearGreed: e.target.checked })}
                  className="accent-sky-500"
                />
                Fear & Greed
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-800 bg-[#06080d] px-2.5 py-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={extForm.enableNewsFeed}
                  onChange={(e) => setExtForm({ ...extForm, enableNewsFeed: e.target.checked })}
                  className="accent-sky-500"
                />
                News Wire
              </label>
            </div>

            <div className="space-y-2.5">
              <label className="block">
                <span className="mb-1 block text-[11px] text-slate-400">
                  CoinGecko Demo/Pro API Key (optional)
                </span>
                <input
                  type="password"
                  value={extForm.coinGeckoApiKey}
                  onChange={(e) => setExtForm({ ...extForm, coinGeckoApiKey: e.target.value })}
                  placeholder="CG-..."
                  className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
                />
              </label>

              <div className="border-t border-slate-800/70 pt-2.5">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                  <BellRing className="h-3.5 w-3.5 text-amber-400" />
                  Alert Delivery Channels (Discord · Telegram · WhatsApp)
                </div>

                <div className="space-y-2">
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] text-slate-400">
                      Discord Webhook URL
                    </span>
                    <input
                      type="url"
                      value={extForm.discordWebhookUrl}
                      onChange={(e) =>
                        setExtForm({ ...extForm, discordWebhookUrl: e.target.value })
                      }
                      placeholder="https://discord.com/api/webhooks/..."
                      className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-slate-400">
                        Telegram Bot Token
                      </span>
                      <input
                        type="password"
                        value={extForm.telegramBotToken}
                        onChange={(e) =>
                          setExtForm({ ...extForm, telegramBotToken: e.target.value })
                        }
                        placeholder="123456:ABC..."
                        className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-slate-400">
                        Telegram Chat ID
                      </span>
                      <input
                        type="text"
                        value={extForm.telegramChatId}
                        onChange={(e) =>
                          setExtForm({ ...extForm, telegramChatId: e.target.value })
                        }
                        placeholder="-100123456789"
                        className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-slate-400">
                        WhatsApp Webhook (CallMeBot / Relay)
                      </span>
                      <input
                        type="url"
                        value={extForm.whatsappWebhookUrl}
                        onChange={(e) =>
                          setExtForm({ ...extForm, whatsappWebhookUrl: e.target.value })
                        }
                        placeholder="https://api.callmebot.com/whatsapp.php?..."
                        className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-slate-400">
                        WhatsApp Number (optional)
                      </span>
                      <input
                        type="text"
                        value={extForm.whatsappPhone}
                        onChange={(e) =>
                          setExtForm({ ...extForm, whatsappPhone: e.target.value })
                        }
                        placeholder="+91..."
                        className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="mb-0.5 block text-[10px] text-slate-400">
                      Custom Webhook (Slack / n8n / Zapier)
                    </span>
                    <input
                      type="url"
                      value={extForm.customWebhookUrl}
                      onChange={(e) =>
                        setExtForm({ ...extForm, customWebhookUrl: e.target.value })
                      }
                      placeholder="https://hooks.slack.com/services/..."
                      className="w-full rounded-md border border-slate-800 bg-[#06080d] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                    />
                  </label>
                </div>

                <div className="mt-2.5 flex gap-4 text-[11px] text-slate-300">
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={extForm.notifyOnAlert}
                      onChange={(e) =>
                        setExtForm({ ...extForm, notifyOnAlert: e.target.checked })
                      }
                      className="accent-sky-500"
                    />
                    Push on Price Alert
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={extForm.notifyOnOrderFill}
                      onChange={(e) =>
                        setExtForm({ ...extForm, notifyOnOrderFill: e.target.checked })
                      }
                      className="accent-sky-500"
                    />
                    Push on Order Fill
                  </label>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="cursor-pointer rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                Save Integrations
              </button>
              <button
                type="button"
                onClick={handleTestWebhooks}
                disabled={testing}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                <Send className="h-3 w-3" />
                {testing ? 'Sending...' : 'Test Webhooks'}
              </button>
              {savedMsg && <span className="text-xs text-emerald-400">Saved!</span>}
            </div>

            {testResults && (
              <div className="mt-2.5 space-y-1 rounded-md border border-slate-800 bg-[#06080d] p-2 font-mono text-[10px]">
                {testResults.length === 0 ? (
                  <span className="text-slate-400">
                    No webhook URL or Telegram token configured yet.
                  </span>
                ) : (
                  testResults.map((r) => (
                    <div
                      key={r.channel}
                      className={r.ok ? 'text-emerald-400' : 'text-rose-400'}
                    >
                      {r.channel}: {r.ok ? 'Delivered' : 'Failed'} ({r.detail})
                    </div>
                  ))
                )}
              </div>
            )}
          </form>

          {/* Institutional Ecosystem Directory */}
          <div className="rounded-xl border border-slate-800/80 bg-[#0b101b] p-4">
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              Institutional Research & On-Chain Links
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {INSTITUTIONAL_LINKS.map((item) => (
                <a
                  key={item.name}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start justify-between rounded-lg border border-slate-800 bg-[#06080d] p-2.5 transition-colors hover:border-sky-500/40"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{item.name}</div>
                    <div className="text-[10px] text-slate-400">{item.desc}</div>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                </a>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
