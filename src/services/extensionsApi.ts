import {
  ExtensionSettings,
  FearGreedEntry,
  GlobalMarketStats,
  MarketPair,
  NewsArticle,
} from '../types/trading';

const SECTOR_MAP: Record<string, string> = {
  btc: 'Layer 1',
  eth: 'Layer 1',
  sol: 'Layer 1',
  bnb: 'Exchange',
  xrp: 'Payments',
  ada: 'Layer 1',
  avax: 'Layer 1',
  doge: 'Meme',
  shib: 'Meme',
  pepe: 'Meme',
  wif: 'Meme',
  bonk: 'Meme',
  link: 'Oracle',
  dot: 'Interop',
  atom: 'Interop',
  uni: 'DeFi',
  aave: 'DeFi',
  mkr: 'DeFi',
  crv: 'DeFi',
  ldo: 'DeFi',
  arb: 'Layer 2',
  op: 'Layer 2',
  matic: 'Layer 2',
  pol: 'Layer 2',
  sui: 'Layer 1',
  apt: 'Layer 1',
  near: 'AI / L1',
  render: 'AI',
  fet: 'AI',
  tao: 'AI',
  inj: 'DeFi',
  ltc: 'Payments',
  bch: 'Payments',
  xlm: 'Payments',
  trx: 'Layer 1',
  ton: 'Layer 1',
  hbar: 'Enterprise',
  vet: 'Enterprise',
  icp: 'Compute',
  fil: 'Storage',
  ar: 'Storage',
};

const STABLE_SYMBOLS = new Set(['USDT', 'USDC', 'FDUSD', 'DAI', 'TUSD', 'USDE', 'BUSD', 'PYUSD']);

export const FALLBACK_GLOBAL_STATS: GlobalMarketStats = {
  totalMarketCapUsd: 3_240_000_000_000,
  totalVolume24hUsd: 118_500_000_000,
  btcDominance: 57.4,
  ethDominance: 12.6,
  marketCapChange24hPct: 1.85,
  activeCryptocurrencies: 14820,
};

export const FALLBACK_FEAR_GREED: FearGreedEntry[] = [
  { value: 68, classification: 'Greed', timestamp: Math.floor(Date.now() / 1000) },
  { value: 64, classification: 'Greed', timestamp: Math.floor(Date.now() / 1000) - 86400 },
  { value: 59, classification: 'Greed', timestamp: Math.floor(Date.now() / 1000) - 172800 },
  { value: 52, classification: 'Neutral', timestamp: Math.floor(Date.now() / 1000) - 259200 },
  { value: 48, classification: 'Neutral', timestamp: Math.floor(Date.now() / 1000) - 345600 },
  { value: 55, classification: 'Greed', timestamp: Math.floor(Date.now() / 1000) - 432000 },
  { value: 61, classification: 'Greed', timestamp: Math.floor(Date.now() / 1000) - 518400 },
];

export const FALLBACK_NEWS: NewsArticle[] = [
  {
    id: 'news-1',
    title: 'Institutional Spot ETF Flows Drive Renewed Liquidity Across Major Layer-1 Pairs',
    source: 'CryptoWatch Desk',
    url: 'https://www.coingecko.com/en/news',
    publishedAt: Date.now() - 1800_000,
    categories: ['BTC', 'Macro'],
  },
  {
    id: 'news-2',
    title: 'Ethereum Layer-2 Settlement Volumes Hit New Quarterly Highs as Blob Fees Stabilize',
    source: 'DeFi Research',
    url: 'https://defillama.com/',
    publishedAt: Date.now() - 5400_000,
    categories: ['ETH', 'Layer 2', 'DeFi'],
  },
  {
    id: 'news-3',
    title: 'Decentralized Perpetual DEX Open Interest Expands Alongside On-Chain Treasury Yields',
    source: 'On-Chain Wire',
    url: 'https://dune.com/browse/dashboards',
    publishedAt: Date.now() - 9200_000,
    categories: ['DeFi', 'Trading'],
  },
];

export async function fetchGlobalMarketStats(apiKey?: string): Promise<GlobalMarketStats> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const headers: Record<string, string> = {};
    if (apiKey?.trim()) headers['x-cg-demo-api-key'] = apiKey.trim();

    const res = await fetch('https://api.coingecko.com/api/v3/global', {
      signal: controller.signal,
      headers,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const d = json?.data;
    if (!d) throw new Error('Malformed CoinGecko global response');
    return {
      totalMarketCapUsd: d.total_market_cap?.usd ?? FALLBACK_GLOBAL_STATS.totalMarketCapUsd,
      totalVolume24hUsd: d.total_volume?.usd ?? FALLBACK_GLOBAL_STATS.totalVolume24hUsd,
      btcDominance: d.market_cap_percentage?.btc ?? FALLBACK_GLOBAL_STATS.btcDominance,
      ethDominance: d.market_cap_percentage?.eth ?? FALLBACK_GLOBAL_STATS.ethDominance,
      marketCapChange24hPct:
        d.market_cap_change_percentage_24h_usd ?? FALLBACK_GLOBAL_STATS.marketCapChange24hPct,
      activeCryptocurrencies:
        d.active_cryptocurrencies ?? FALLBACK_GLOBAL_STATS.activeCryptocurrencies,
    };
  } catch {
    return FALLBACK_GLOBAL_STATS;
  }
}

interface CoinGeckoMarketRow {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  current_price: number;
  market_cap: number;
  market_cap_rank: number;
  total_volume: number;
  high_24h: number | null;
  low_24h: number | null;
  price_change_percentage_24h: number | null;
  circulating_supply: number | null;
  ath: number | null;
  sparkline_in_7d?: { price?: number[] };
}

export async function fetchTop100Markets(apiKey?: string): Promise<MarketPair[] | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const headers: Record<string, string> = {};
    if (apiKey?.trim()) headers['x-cg-demo-api-key'] = apiKey.trim();

    const url =
      'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h';
    const res = await fetch(url, { signal: controller.signal, headers });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const rows: CoinGeckoMarketRow[] = await res.json();
    const pairs: MarketPair[] = [];

    for (const row of rows) {
      const base = row.symbol.toUpperCase();
      if (STABLE_SYMBOLS.has(base)) continue;
      const price = row.current_price ?? 0;
      if (price <= 0) continue;

      pairs.push({
        id: row.id,
        symbol: `${base}USDT`,
        base,
        quote: 'USDT',
        name: row.name,
        sector: SECTOR_MAP[row.symbol.toLowerCase()] ?? 'Altcoin',
        price,
        change24h: row.price_change_percentage_24h ?? 0,
        high24h: row.high_24h ?? price * 1.02,
        low24h: row.low_24h ?? price * 0.98,
        volume24h: row.total_volume ?? 0,
        marketCap: row.market_cap ?? 0,
        marketCapRank: row.market_cap_rank,
        circulatingSupply: row.circulating_supply ?? undefined,
        ath: row.ath ?? undefined,
        sparkline7d: row.sparkline_in_7d?.price,
        image: row.image,
      });
    }

    return pairs.length > 0 ? pairs : null;
  } catch {
    return null;
  }
}

export async function fetchFearGreedIndex(): Promise<FearGreedEntry[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://api.alternative.me/fng/?limit=7', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const rows: Array<{ value: string; value_classification: string; timestamp: string }> =
      json?.data ?? [];
    if (rows.length === 0) throw new Error('Empty FnG');
    return rows.map((r) => ({
      value: parseInt(r.value, 10),
      classification: r.value_classification,
      timestamp: parseInt(r.timestamp, 10),
    }));
  } catch {
    return FALLBACK_FEAR_GREED;
  }
}

export async function fetchCryptoNews(): Promise<NewsArticle[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch('https://min-api.cryptocompare.com/data/v2/news/?lang=EN', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const rows: Array<{
      id: string;
      title: string;
      source_info?: { name?: string };
      source?: string;
      url: string;
      published_on: number;
      categories?: string;
      body?: string;
    }> = json?.Data ?? [];

    if (rows.length === 0) throw new Error('Empty news');
    return rows.slice(0, 24).map((item) => ({
      id: String(item.id),
      title: item.title,
      source: item.source_info?.name ?? item.source ?? 'Wire',
      url: item.url,
      publishedAt: item.published_on * 1000,
      categories: (item.categories ?? 'Market')
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean)
        .slice(0, 3),
      body: item.body,
    }));
  } catch {
    return FALLBACK_NEWS;
  }
}

export interface WebhookDispatchResult {
  channel: 'Discord' | 'Telegram' | 'WhatsApp' | 'Custom';
  ok: boolean;
  detail?: string;
}

export async function dispatchAlertsToChannels(
  extensions: ExtensionSettings,
  title: string,
  message: string,
): Promise<WebhookDispatchResult[]> {
  const tasks: Promise<WebhookDispatchResult>[] = [];
  const fullText = `[CryptoWatch Pro] ${title}\n${message}`;

  // 1. Discord Webhook
  if (extensions.discordWebhookUrl.trim()) {
    tasks.push(
      fetch(extensions.discordWebhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'CryptoWatch Pro',
          content: `**${title}**\n${message}`,
        }),
      })
        .then((r) => ({ channel: 'Discord' as const, ok: r.ok, detail: `HTTP ${r.status}` }))
        .catch((err) => ({ channel: 'Discord' as const, ok: false, detail: String(err) })),
    );
  }

  // 2. Telegram Bot API
  if (extensions.telegramBotToken.trim() && extensions.telegramChatId.trim()) {
    const token = extensions.telegramBotToken.trim();
    const chatId = extensions.telegramChatId.trim();
    tasks.push(
      fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: fullText,
        }),
      })
        .then((r) => ({ channel: 'Telegram' as const, ok: r.ok, detail: `HTTP ${r.status}` }))
        .catch((err) => ({ channel: 'Telegram' as const, ok: false, detail: String(err) })),
    );
  }

  // 3. WhatsApp Webhook (CallMeBot / Twilio / n8n / Cloud API relay)
  if (extensions.whatsappWebhookUrl.trim()) {
    const rawUrl = extensions.whatsappWebhookUrl.trim();
    const isCallMeBot = rawUrl.includes('callmebot.com');
    const request = isCallMeBot
      ? fetch(`${rawUrl}${rawUrl.includes('?') ? '&' : '?'}text=${encodeURIComponent(fullText)}`, {
          mode: 'no-cors',
        })
      : fetch(rawUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: 'whatsapp',
            phone: extensions.whatsappPhone.trim() || undefined,
            title,
            message,
            text: fullText,
            timestamp: new Date().toISOString(),
          }),
        });

    tasks.push(
      request
        .then(() => ({ channel: 'WhatsApp' as const, ok: true, detail: 'Dispatched' }))
        .catch((err) => ({ channel: 'WhatsApp' as const, ok: false, detail: String(err) })),
    );
  }

  // 4. Custom Generic Webhook (Slack / n8n / Zapier / Custom)
  if (extensions.customWebhookUrl.trim()) {
    tasks.push(
      fetch(extensions.customWebhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'CryptoWatch Pro',
          title,
          text: fullText,
          message,
          timestamp: new Date().toISOString(),
        }),
      })
        .then((r) => ({ channel: 'Custom' as const, ok: r.ok, detail: `HTTP ${r.status}` }))
        .catch((err) => ({ channel: 'Custom' as const, ok: false, detail: String(err) })),
    );
  }

  return Promise.all(tasks);
}

export function getAssetExternalLinks(pair: MarketPair): Array<{ label: string; url: string }> {
  const baseLower = pair.base.toLowerCase();
  const slug = pair.id ?? baseLower;
  const explorerMap: Record<string, string> = {
    BTC: 'https://www.blockchain.com/explorer',
    ETH: 'https://etherscan.io',
    SOL: 'https://solscan.io',
    BNB: 'https://bscscan.com',
    XRP: 'https://xrpscan.com',
    AVAX: 'https://snowtrace.io',
    ARB: 'https://arbiscan.io',
    OP: 'https://optimistic.etherscan.io',
    MATIC: 'https://polygonscan.com',
    POL: 'https://polygonscan.com',
    SUI: 'https://suiscan.xyz',
    TON: 'https://tonscan.org',
    ADA: 'https://cardanoscan.io',
    DOGE: 'https://dogechain.info',
  };

  return [
    {
      label: 'TradingView',
      url: `https://www.tradingview.com/chart/?symbol=BINANCE:${pair.symbol}`,
    },
    {
      label: 'CoinGecko',
      url: `https://www.coingecko.com/en/coins/${slug}`,
    },
    {
      label: 'Binance',
      url: `https://www.binance.com/en/trade/${pair.base}_USDT`,
    },
    {
      label: 'Explorer',
      url: explorerMap[pair.base] ?? `https://www.coingecko.com/en/coins/${slug}`,
    },
  ];
}
