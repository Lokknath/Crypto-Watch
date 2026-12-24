export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

export type OrderSide = 'BUY' | 'SELL';

export type OrderType = 'MARKET' | 'LIMIT' | 'STOP_LIMIT';

export type OrderStatus = 'OPEN' | 'FILLED' | 'CANCELLED';

export type DisplayCurrency = 'USD' | 'EUR' | 'INR' | 'GBP';

export type FeedStatus = 'CONNECTING' | 'LIVE' | 'SIMULATED';

export interface MarketPair {
  id?: string;
  symbol: string;
  base: string;
  quote: string;
  name: string;
  sector: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  marketCap?: number;
  marketCapRank?: number;
  circulatingSupply?: number;
  ath?: number;
  sparkline7d?: number[];
  image?: string;
}

export interface GlobalMarketStats {
  totalMarketCapUsd: number;
  totalVolume24hUsd: number;
  btcDominance: number;
  ethDominance: number;
  marketCapChange24hPct: number;
  activeCryptocurrencies: number;
}

export interface FearGreedEntry {
  value: number;
  classification: string;
  timestamp: number;
}

export interface NewsArticle {
  id: string;
  title: string;
  source: string;
  url: string;
  publishedAt: number;
  categories: string[];
  body?: string;
}

export interface MarketFilterState {
  query: string;
  sector: string;
  performance: 'ALL' | 'GAINERS' | 'LOSERS' | 'MOVERS_5';
  capTier: 'ALL' | 'LARGE' | 'MID' | 'SMALL';
  sortBy: 'marketCap' | 'volume24h' | 'price' | 'change24h';
  sortDir: 'desc' | 'asc';
}

export interface ExtensionSettings {
  enableCoinGecko: boolean;
  enableFearGreed: boolean;
  enableNewsFeed: boolean;
  coinGeckoApiKey: string;
  discordWebhookUrl: string;
  telegramBotToken: string;
  telegramChatId: string;
  whatsappWebhookUrl: string;
  whatsappPhone: string;
  customWebhookUrl: string;
  notifyOnAlert: boolean;
  notifyOnOrderFill: boolean;
}

export interface Candle {
  time: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
}

export interface OrderBookSnapshot {
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  spread: number;
  spreadPct: number;
}

export interface PaperOrder {
  id: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  limitPrice: number;
  stopPrice?: number;
  triggered?: boolean;
  reservedCash: number;
  status: OrderStatus;
  createdAt: number;
  filledAt?: number;
  fillPrice?: number;
  fee: number;
  strategyTag?: string;
  note?: string;
}

export interface Position {
  symbol: string;
  base: string;
  quantity: number;
  avgEntryPrice: number;
  realizedPnl: number;
}

export interface TradeRecord {
  id: string;
  orderId: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  price: number;
  fee: number;
  total: number;
  realizedPnl: number;
  timestamp: number;
  strategyTag?: string;
  note?: string;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: 'ABOVE' | 'BELOW';
  targetPrice: number;
  active: boolean;
  createdAt: number;
  triggeredAt?: number;
}

export interface UserPreferences {
  traderName: string;
  workspaceTitle: string;
  displayCurrency: DisplayCurrency;
  defaultRiskPct: number;
  feeRateBps: number;
  initialCapital: number;
  watchlist: string[];
  layoutDensity: 'compact' | 'comfortable';
  showOrderBook: boolean;
  extensions: ExtensionSettings;
}

export interface TradingAccountState {
  cashBalance: number;
  initialCapital: number;
  positions: Record<string, Position>;
  openOrders: PaperOrder[];
  tradeHistory: TradeRecord[];
  alerts: PriceAlert[];
  preferences: UserPreferences;
}

export interface PortfolioMetrics {
  totalEquity: number;
  cashBalance: number;
  positionsValue: number;
  unrealizedPnl: number;
  realizedPnl: number;
  totalPnl: number;
  totalReturnPct: number;
  winRatePct: number;
  closedTradesCount: number;
  totalVolumeTraded: number;
  totalFeesPaid: number;
}
