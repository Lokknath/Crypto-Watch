import {
  Candle,
  DisplayCurrency,
  FeedStatus,
  MarketPair,
  OrderBookLevel,
  OrderBookSnapshot,
  Timeframe,
} from '../types/trading';

export const CURRENCY_META: Record<
  DisplayCurrency,
  { symbol: string; rate: number; locale: string }
> = {
  USD: { symbol: '$', rate: 1, locale: 'en-US' },
  EUR: { symbol: '€', rate: 0.92, locale: 'en-US' },
  INR: { symbol: '₹', rate: 84.5, locale: 'en-IN' },
  GBP: { symbol: '£', rate: 0.79, locale: 'en-GB' },
};

export const INITIAL_MARKETS: MarketPair[] = [
  {
    symbol: 'GOLDINR',
    base: 'GOLD',
    quote: 'INR',
    name: 'India Gold 24K (10g)',
    sector: 'India MCX',
    price: 78450.0,
    change24h: 0.86,
    high24h: 78920.0,
    low24h: 77810.0,
    volume24h: 420_000_000,
    marketCap: 18_500_000_000_000,
  },
  {
    symbol: 'SILVERINR',
    base: 'SILVER',
    quote: 'INR',
    name: 'India Silver (1kg)',
    sector: 'India MCX',
    price: 92680.0,
    change24h: 1.42,
    high24h: 93400.0,
    low24h: 91250.0,
    volume24h: 215_000_000,
    marketCap: 1_900_000_000_000,
  },
  {
    symbol: 'PAXGUSDT',
    base: 'PAXG',
    quote: 'USDT',
    name: 'Gold Spot (PAXG)',
    sector: 'Commodities',
    price: 2638.5,
    change24h: 0.64,
    high24h: 2652.0,
    low24h: 2615.0,
    volume24h: 95_000_000,
    marketCap: 540_000_000,
  },
  {
    symbol: 'BTCUSDT',
    base: 'BTC',
    quote: 'USDT',
    name: 'Bitcoin',
    sector: 'Layer 1',
    price: 94280.5,
    change24h: 2.84,
    high24h: 95420.0,
    low24h: 91340.0,
    volume24h: 2_840_000_000,
  },
  {
    symbol: 'ETHUSDT',
    base: 'ETH',
    quote: 'USDT',
    name: 'Ethereum',
    sector: 'Layer 1',
    price: 3412.75,
    change24h: 1.92,
    high24h: 3488.0,
    low24h: 3325.4,
    volume24h: 1_520_000_000,
  },
  {
    symbol: 'SOLUSDT',
    base: 'SOL',
    quote: 'USDT',
    name: 'Solana',
    sector: 'Layer 1',
    price: 196.42,
    change24h: 4.61,
    high24h: 201.1,
    low24h: 184.2,
    volume24h: 780_000_000,
  },
  {
    symbol: 'BNBUSDT',
    base: 'BNB',
    quote: 'USDT',
    name: 'BNB',
    sector: 'Exchange',
    price: 688.3,
    change24h: -0.74,
    high24h: 699.0,
    low24h: 678.5,
    volume24h: 410_000_000,
  },
  {
    symbol: 'XRPUSDT',
    base: 'XRP',
    quote: 'USDT',
    name: 'XRP',
    sector: 'Payments',
    price: 2.284,
    change24h: 3.15,
    high24h: 2.34,
    low24h: 2.18,
    volume24h: 620_000_000,
  },
  {
    symbol: 'AVAXUSDT',
    base: 'AVAX',
    quote: 'USDT',
    name: 'Avalanche',
    sector: 'Layer 1',
    price: 41.86,
    change24h: -1.48,
    high24h: 43.2,
    low24h: 40.9,
    volume24h: 245_000_000,
  },
  {
    symbol: 'LINKUSDT',
    base: 'LINK',
    quote: 'USDT',
    name: 'Chainlink',
    sector: 'Oracle',
    price: 24.35,
    change24h: 5.22,
    high24h: 25.1,
    low24h: 22.8,
    volume24h: 310_000_000,
  },
  {
    symbol: 'ADAUSDT',
    base: 'ADA',
    quote: 'USDT',
    name: 'Cardano',
    sector: 'Layer 1',
    price: 0.942,
    change24h: -0.92,
    high24h: 0.975,
    low24h: 0.918,
    volume24h: 195_000_000,
  },
  {
    symbol: 'DOGEUSDT',
    base: 'DOGE',
    quote: 'USDT',
    name: 'Dogecoin',
    sector: 'Meme',
    price: 0.3285,
    change24h: 1.34,
    high24h: 0.341,
    low24h: 0.315,
    volume24h: 490_000_000,
  },
  {
    symbol: 'DOTUSDT',
    base: 'DOT',
    quote: 'USDT',
    name: 'Polkadot',
    sector: 'Interop',
    price: 7.42,
    change24h: 0.68,
    high24h: 7.68,
    low24h: 7.21,
    volume24h: 112_000_000,
  },
];

export function formatMoney(
  usdValue: number,
  currency: DisplayCurrency = 'USD',
  compact = false,
): string {
  const meta = CURRENCY_META[currency];
  const converted = usdValue * meta.rate;
  const abs = Math.abs(converted);
  const sign = converted < 0 ? '-' : '';

  if (compact) {
    if (abs >= 1e9) return `${sign}${meta.symbol}${(abs / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${sign}${meta.symbol}${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}${meta.symbol}${(abs / 1e3).toFixed(1)}K`;
  }

  let decimals = 2;
  if (abs > 0 && abs < 1) decimals = 4;
  else if (abs >= 1 && abs < 10) decimals = 3;

  return `${sign}${meta.symbol}${abs.toLocaleString(meta.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatAssetPrice(
  price: number,
  currency: DisplayCurrency = 'USD',
  quote?: string,
): string {
  if (!Number.isFinite(price)) return '—';
  if (quote === 'INR') {
    return `₹${price.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  const meta = CURRENCY_META[currency];
  const converted = price * meta.rate;
  let decimals = 2;
  if (converted < 1) decimals = 4;
  else if (converted < 20) decimals = 3;

  return `${meta.symbol}${converted.toLocaleString(meta.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

export function generateSyntheticCandles(
  basePrice: number,
  timeframe: Timeframe,
  count = 160,
): Candle[] {
  const step = TIMEFRAME_SECONDS[timeframe];
  const nowSec = Math.floor(Date.now() / 1000);
  const alignedEnd = nowSec - (nowSec % step);
  const candles: Candle[] = [];

  let price = basePrice * 0.94;
  const volScale = Math.sqrt(step / 3600) * 0.008;

  for (let i = count - 1; i >= 0; i--) {
    const time = alignedEnd - i * step;
    const drift = (basePrice - price) / (i + 12);
    const shock = (Math.sin(i * 0.43) * 0.45 + (Math.random() - 0.48)) * price * volScale;
    const open = price;
    const close = i === 0 ? basePrice : Math.max(price * 0.5, open + drift + shock);
    const wickUp = Math.abs(Math.random() * price * volScale * 0.8);
    const wickDown = Math.abs(Math.random() * price * volScale * 0.8);
    const high = Math.max(open, close) + wickUp;
    const low = Math.min(open, close) - wickDown;
    const volume = (Math.abs(close - open) / price + 0.002) * basePrice * 180;

    candles.push({ time, open, high, low, close, volume });
    price = close;
  }

  return candles;
}

export function generateSyntheticOrderBook(midPrice: number): OrderBookSnapshot {
  const tickSize = midPrice >= 1000 ? 0.5 : midPrice >= 10 ? 0.01 : 0.0001;
  const asks: OrderBookLevel[] = [];
  const bids: OrderBookLevel[] = [];

  let askCum = 0;
  let bidCum = 0;

  for (let i = 1; i <= 10; i++) {
    const askPrice = midPrice + i * tickSize * (1 + (i > 5 ? 0.5 : 0));
    const askSize = Number(((Math.random() * 2.4 + 0.15) * (1000 / Math.max(midPrice, 1))).toFixed(4));
    askCum += askSize;
    asks.push({ price: askPrice, size: askSize, total: askCum });

    const bidPrice = Math.max(tickSize, midPrice - i * tickSize * (1 + (i > 5 ? 0.5 : 0)));
    const bidSize = Number(((Math.random() * 2.4 + 0.15) * (1000 / Math.max(midPrice, 1))).toFixed(4));
    bidCum += bidSize;
    bids.push({ price: bidPrice, size: bidSize, total: bidCum });
  }

  const bestAsk = asks[0]?.price ?? midPrice;
  const bestBid = bids[0]?.price ?? midPrice;
  const spread = Math.max(0, bestAsk - bestBid);
  const spreadPct = midPrice > 0 ? (spread / midPrice) * 100 : 0;

  return {
    asks: asks.reverse(),
    bids,
    spread,
    spreadPct,
  };
}

export async function fetchCandles(
  symbol: string,
  timeframe: Timeframe,
  fallbackPrice: number,
): Promise<{ candles: Candle[]; live: boolean }> {
  if (symbol.endsWith('INR')) {
    return {
      candles: generateSyntheticCandles(fallbackPrice, timeframe, 160),
      live: false,
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${timeframe}&limit=160`,
      { signal: controller.signal },
    );
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw: Array<[number, string, string, string, string, string]> = await res.json();
    const candles: Candle[] = raw.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low: parseFloat(k[3]),
      close: parseFloat(k[4]),
      volume: parseFloat(k[5]),
    }));
    return { candles, live: true };
  } catch {
    return {
      candles: generateSyntheticCandles(fallbackPrice, timeframe, 160),
      live: false,
    };
  }
}

export async function fetchOrderBook(
  symbol: string,
  fallbackPrice: number,
): Promise<OrderBookSnapshot> {
  if (symbol.endsWith('INR')) {
    return generateSyntheticOrderBook(fallbackPrice);
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://api.binance.com/api/v3/depth?symbol=${symbol}&limit=10`,
      { signal: controller.signal },
    );
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: { bids: [string, string][]; asks: [string, string][] } = await res.json();

    let askCum = 0;
    const asks: OrderBookLevel[] = data.asks.slice(0, 10).map(([p, q]) => {
      const size = parseFloat(q);
      askCum += size;
      return { price: parseFloat(p), size, total: askCum };
    });

    let bidCum = 0;
    const bids: OrderBookLevel[] = data.bids.slice(0, 10).map(([p, q]) => {
      const size = parseFloat(q);
      bidCum += size;
      return { price: parseFloat(p), size, total: bidCum };
    });

    const bestAsk = asks[0]?.price ?? fallbackPrice;
    const bestBid = bids[0]?.price ?? fallbackPrice;
    const spread = Math.max(0, bestAsk - bestBid);
    const spreadPct = bestAsk > 0 ? (spread / bestAsk) * 100 : 0;

    return {
      asks: asks.reverse(),
      bids,
      spread,
      spreadPct,
    };
  } catch {
    return generateSyntheticOrderBook(fallbackPrice);
  }
}

export function subscribeLiveTickers(
  symbols: string[],
  onTick: (updates: Record<string, Partial<MarketPair>>) => void,
  onStatus: (status: FeedStatus) => void,
): () => void {
  let ws: WebSocket | null = null;
  let simInterval: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const startFallbackSim = () => {
    if (closed || simInterval) return;
    onStatus('SIMULATED');
    simInterval = setInterval(() => {
      const updates: Record<string, Partial<MarketPair>> = {};
      for (const sym of symbols) {
        const base = INITIAL_MARKETS.find((m) => m.symbol === sym);
        if (!base) continue;
        // Signal caller with delta factor via small random walk
        updates[sym] = {
          // handled in hook using current price
          change24h: Number((base.change24h + (Math.random() - 0.5) * 0.15).toFixed(2)),
        };
      }
      onTick(updates);
    }, 1500);
  };

  try {
    const streams = symbols.map((s) => `${s.toLowerCase()}@miniTicker`).join('/');
    ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);

    const connectTimeout = setTimeout(() => {
      if (ws && ws.readyState !== WebSocket.OPEN) {
        ws.close();
        startFallbackSim();
      }
    }, 4000);

    ws.onopen = () => {
      clearTimeout(connectTimeout);
      if (!closed) onStatus('LIVE');
    };

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const d = payload?.data;
        if (!d?.s || !d?.c) return;
        const close = parseFloat(d.c);
        const open = parseFloat(d.o);
        const change24h = open > 0 ? ((close - open) / open) * 100 : 0;
        onTick({
          [d.s]: {
            price: close,
            high24h: parseFloat(d.h),
            low24h: parseFloat(d.l),
            volume24h: parseFloat(d.q),
            change24h,
          },
        });
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onerror = () => {
      clearTimeout(connectTimeout);
      startFallbackSim();
    };

    ws.onclose = () => {
      clearTimeout(connectTimeout);
      if (!closed) startFallbackSim();
    };
  } catch {
    startFallbackSim();
  }

  return () => {
    closed = true;
    if (ws) {
      ws.onclose = null;
      ws.onerror = null;
      ws.close();
    }
    if (simInterval) clearInterval(simInterval);
  };
}
