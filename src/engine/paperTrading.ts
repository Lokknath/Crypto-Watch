import {
  ExtensionSettings,
  OrderSide,
  OrderType,
  PaperOrder,
  PortfolioMetrics,
  Position,
  PriceAlert,
  TradeRecord,
  TradingAccountState,
  UserPreferences,
} from '../types/trading';

export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
  enableCoinGecko: true,
  enableFearGreed: true,
  enableNewsFeed: true,
  coinGeckoApiKey: '',
  discordWebhookUrl: '',
  telegramBotToken: '',
  telegramChatId: '',
  whatsappWebhookUrl: '',
  whatsappPhone: '',
  customWebhookUrl: '',
  notifyOnAlert: true,
  notifyOnOrderFill: true,
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  traderName: 'Loknath Surabhi',
  workspaceTitle: 'QUANT DESK // PAPER',
  displayCurrency: 'USD',
  defaultRiskPct: 2.0,
  feeRateBps: 10, // 0.10% institutional taker fee
  initialCapital: 100_000,
  watchlist: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'AVAXUSDT', 'LINKUSDT'],
  layoutDensity: 'compact',
  showOrderBook: true,
  extensions: DEFAULT_EXTENSION_SETTINGS,
};

export function createInitialAccount(
  overrides?: Partial<UserPreferences>,
): TradingAccountState {
  const preferences: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    ...overrides,
    extensions: {
      ...DEFAULT_EXTENSION_SETTINGS,
      ...(overrides?.extensions ?? {}),
    },
  };
  return {
    cashBalance: preferences.initialCapital,
    initialCapital: preferences.initialCapital,
    positions: {},
    openOrders: [],
    tradeHistory: [],
    alerts: [],
    preferences,
  };
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export interface PlaceOrderInput {
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  limitPrice?: number;
  stopPrice?: number;
  strategyTag?: string;
  note?: string;
}

export interface PlaceOrderResult {
  state: TradingAccountState;
  error?: string;
  filledImmediately?: boolean;
  order?: PaperOrder;
}

function getLockedSellQuantity(openOrders: PaperOrder[], symbol: string): number {
  return openOrders
    .filter((o) => o.symbol === symbol && o.side === 'SELL' && o.status === 'OPEN')
    .reduce((acc, o) => acc + o.quantity, 0);
}

function applyFill(
  state: TradingAccountState,
  params: {
    orderId: string;
    symbol: string;
    side: OrderSide;
    type: OrderType;
    quantity: number;
    fillPrice: number;
    reservedCash: number;
    strategyTag?: string;
    note?: string;
  },
): TradingAccountState {
  const { orderId, symbol, side, type, quantity, fillPrice, reservedCash, strategyTag, note } = params;
  const feeRate = state.preferences.feeRateBps / 10_000;
  const notional = quantity * fillPrice;
  const fee = notional * feeRate;
  const base = symbol.replace(/USDT$/, '');

  const existingPos: Position = state.positions[symbol] ?? {
    symbol,
    base,
    quantity: 0,
    avgEntryPrice: 0,
    realizedPnl: 0,
  };

  let nextCash = state.cashBalance + reservedCash;
  let realizedPnl = 0;
  const nextPositions = { ...state.positions };

  if (side === 'BUY') {
    const totalCost = notional + fee;
    nextCash -= totalCost;
    const newQty = existingPos.quantity + quantity;
    const weightedAvg =
      newQty > 0
        ? (existingPos.quantity * existingPos.avgEntryPrice + notional) / newQty
        : 0;
    nextPositions[symbol] = {
      ...existingPos,
      quantity: newQty,
      avgEntryPrice: weightedAvg,
    };
  } else {
    const proceeds = notional - fee;
    nextCash += proceeds;
    realizedPnl = (fillPrice - existingPos.avgEntryPrice) * quantity - fee;
    const remainingQty = Math.max(0, existingPos.quantity - quantity);
    if (remainingQty <= 1e-10) {
      delete nextPositions[symbol];
    } else {
      nextPositions[symbol] = {
        ...existingPos,
        quantity: remainingQty,
        realizedPnl: existingPos.realizedPnl + realizedPnl,
      };
    }
  }

  const trade: TradeRecord = {
    id: generateId('TRD'),
    orderId,
    symbol,
    side,
    type,
    quantity,
    price: fillPrice,
    fee,
    total: notional,
    realizedPnl,
    timestamp: Date.now(),
    strategyTag,
    note,
  };

  return {
    ...state,
    cashBalance: nextCash,
    positions: nextPositions,
    tradeHistory: [trade, ...state.tradeHistory],
  };
}

export function placeOrder(
  state: TradingAccountState,
  input: PlaceOrderInput,
  currentMarketPrice: number,
): PlaceOrderResult {
  const { symbol, side, type, quantity, limitPrice, stopPrice, strategyTag, note } = input;

  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { state, error: 'Order quantity must be greater than zero.' };
  }
  if (!Number.isFinite(currentMarketPrice) || currentMarketPrice <= 0) {
    return { state, error: 'Market price is unavailable for this pair.' };
  }

  const feeRate = state.preferences.feeRateBps / 10_000;
  const effectivePrice =
    type === 'MARKET' ? currentMarketPrice : (limitPrice ?? currentMarketPrice);

  if (!Number.isFinite(effectivePrice) || effectivePrice <= 0) {
    return { state, error: 'Limit price must be greater than zero.' };
  }
  if (type === 'STOP_LIMIT' && (!stopPrice || stopPrice <= 0)) {
    return { state, error: 'Stop trigger price must be greater than zero.' };
  }

  if (side === 'BUY') {
    const requiredCash = quantity * effectivePrice * (1 + feeRate);
    if (requiredCash > state.cashBalance + 1e-8) {
      return {
        state,
        error: `Insufficient cash balance. Required $${requiredCash.toFixed(2)}, available $${state.cashBalance.toFixed(2)}.`,
      };
    }
  } else {
    const held = state.positions[symbol]?.quantity ?? 0;
    const locked = getLockedSellQuantity(state.openOrders, symbol);
    const available = held - locked;
    if (quantity > available + 1e-8) {
      return {
        state,
        error: `Insufficient ${symbol.replace(/USDT$/, '')} position. Available: ${available.toFixed(6)}.`,
      };
    }
  }

  const orderId = generateId('ORD');

  const isImmediateLimitFill =
    type === 'LIMIT' &&
    ((side === 'BUY' && currentMarketPrice <= effectivePrice) ||
      (side === 'SELL' && currentMarketPrice >= effectivePrice));

  if (type === 'MARKET' || isImmediateLimitFill) {
    const fillPrice = currentMarketPrice;
    const filledOrder: PaperOrder = {
      id: orderId,
      symbol,
      side,
      type,
      quantity,
      limitPrice: effectivePrice,
      stopPrice,
      reservedCash: 0,
      status: 'FILLED',
      createdAt: Date.now(),
      filledAt: Date.now(),
      fillPrice,
      fee: quantity * fillPrice * feeRate,
      strategyTag,
      note,
    };

    const nextState = applyFill(state, {
      orderId,
      symbol,
      side,
      type,
      quantity,
      fillPrice,
      reservedCash: 0,
      strategyTag,
      note,
    });

    return { state: nextState, filledImmediately: true, order: filledOrder };
  }

  // Open resting order
  const reservedCash = side === 'BUY' ? quantity * effectivePrice * (1 + feeRate) : 0;
  const openOrder: PaperOrder = {
    id: orderId,
    symbol,
    side,
    type,
    quantity,
    limitPrice: effectivePrice,
    stopPrice,
    triggered: type !== 'STOP_LIMIT',
    reservedCash,
    status: 'OPEN',
    createdAt: Date.now(),
    fee: 0,
    strategyTag,
    note,
  };

  return {
    state: {
      ...state,
      cashBalance: state.cashBalance - reservedCash,
      openOrders: [openOrder, ...state.openOrders],
    },
    filledImmediately: false,
    order: openOrder,
  };
}

export function cancelOrder(
  state: TradingAccountState,
  orderId: string,
): TradingAccountState {
  const target = state.openOrders.find((o) => o.id === orderId && o.status === 'OPEN');
  if (!target) return state;

  return {
    ...state,
    cashBalance: state.cashBalance + target.reservedCash,
    openOrders: state.openOrders.filter((o) => o.id !== orderId),
  };
}

export function processMarketTick(
  state: TradingAccountState,
  prices: Record<string, number>,
): { state: TradingAccountState; triggeredAlerts: PriceAlert[]; filledOrders: PaperOrder[] } {
  let nextState = state;
  const filledOrders: PaperOrder[] = [];
  const remainingOrders: PaperOrder[] = [];

  for (const order of state.openOrders) {
    const marketPrice = prices[order.symbol];
    if (!marketPrice || order.status !== 'OPEN') {
      remainingOrders.push(order);
      continue;
    }

    let isTriggered = order.triggered ?? true;
    if (order.type === 'STOP_LIMIT' && !isTriggered && order.stopPrice) {
      if (
        (order.side === 'BUY' && marketPrice >= order.stopPrice) ||
        (order.side === 'SELL' && marketPrice <= order.stopPrice)
      ) {
        isTriggered = true;
      }
    }

    const shouldFill =
      isTriggered &&
      ((order.side === 'BUY' && marketPrice <= order.limitPrice) ||
        (order.side === 'SELL' && marketPrice >= order.limitPrice));

    if (shouldFill) {
      nextState = applyFill(nextState, {
        orderId: order.id,
        symbol: order.symbol,
        side: order.side,
        type: order.type,
        quantity: order.quantity,
        fillPrice: order.limitPrice,
        reservedCash: order.reservedCash,
        strategyTag: order.strategyTag,
        note: order.note,
      });
      filledOrders.push({
        ...order,
        status: 'FILLED',
        filledAt: Date.now(),
        fillPrice: order.limitPrice,
      });
    } else {
      remainingOrders.push({ ...order, triggered: isTriggered });
    }
  }

  if (filledOrders.length > 0 || remainingOrders.some((o, i) => o.triggered !== state.openOrders[i]?.triggered)) {
    nextState = {
      ...nextState,
      openOrders: remainingOrders,
    };
  }

  const triggeredAlerts: PriceAlert[] = [];
  const nextAlerts = nextState.alerts.map((alert) => {
    if (!alert.active) return alert;
    const price = prices[alert.symbol];
    if (!price) return alert;
    const hit =
      (alert.condition === 'ABOVE' && price >= alert.targetPrice) ||
      (alert.condition === 'BELOW' && price <= alert.targetPrice);
    if (hit) {
      const updated: PriceAlert = { ...alert, active: false, triggeredAt: Date.now() };
      triggeredAlerts.push(updated);
      return updated;
    }
    return alert;
  });

  if (triggeredAlerts.length > 0) {
    nextState = { ...nextState, alerts: nextAlerts };
  }

  return { state: nextState, triggeredAlerts, filledOrders };
}

export function computePortfolioMetrics(
  state: TradingAccountState,
  prices: Record<string, number>,
): PortfolioMetrics {
  const lockedOrderCash = state.openOrders
    .filter((o) => o.status === 'OPEN')
    .reduce((sum, o) => sum + o.reservedCash, 0);

  let positionsValue = 0;
  let unrealizedPnl = 0;

  for (const pos of Object.values(state.positions)) {
    const markPrice = prices[pos.symbol] ?? pos.avgEntryPrice;
    positionsValue += pos.quantity * markPrice;
    unrealizedPnl += (markPrice - pos.avgEntryPrice) * pos.quantity;
  }

  const totalCashAndReserved = state.cashBalance + lockedOrderCash;
  const totalEquity = totalCashAndReserved + positionsValue;

  const sellTrades = state.tradeHistory.filter((t) => t.side === 'SELL');
  const winningSells = sellTrades.filter((t) => t.realizedPnl > 0);
  const winRatePct = sellTrades.length > 0 ? (winningSells.length / sellTrades.length) * 100 : 0;

  const realizedPnl = state.tradeHistory.reduce((sum, t) => sum + t.realizedPnl, 0);
  const totalPnl = totalEquity - state.initialCapital;
  const totalReturnPct = state.initialCapital > 0 ? (totalPnl / state.initialCapital) * 100 : 0;
  const totalVolumeTraded = state.tradeHistory.reduce((sum, t) => sum + t.total, 0);
  const totalFeesPaid = state.tradeHistory.reduce((sum, t) => sum + t.fee, 0);

  return {
    totalEquity,
    cashBalance: state.cashBalance,
    positionsValue,
    unrealizedPnl,
    realizedPnl,
    totalPnl,
    totalReturnPct,
    winRatePct,
    closedTradesCount: sellTrades.length,
    totalVolumeTraded,
    totalFeesPaid,
  };
}

export function resetPaperAccount(
  state: TradingAccountState,
  newCapital?: number,
): TradingAccountState {
  const capital = newCapital ?? state.preferences.initialCapital;
  return {
    ...state,
    cashBalance: capital,
    initialCapital: capital,
    positions: {},
    openOrders: [],
    tradeHistory: [],
    preferences: {
      ...state.preferences,
      initialCapital: capital,
    },
  };
}

export function createDemoPortfolio(
  preferences: UserPreferences,
  prices: Record<string, number>,
): TradingAccountState {
  const btcPrice = prices.BTCUSDT ?? 94000;
  const ethPrice = prices.ETHUSDT ?? 3400;
  const solPrice = prices.SOLUSDT ?? 195;
  const linkPrice = prices.LINKUSDT ?? 24;

  const btcEntry = btcPrice * 0.94;
  const ethEntry = ethPrice * 0.96;
  const solEntry = solPrice * 0.91;
  const now = Date.now();

  return {
    cashBalance: 38_420,
    initialCapital: 100_000,
    positions: {
      BTCUSDT: {
        symbol: 'BTCUSDT',
        base: 'BTC',
        quantity: 0.35,
        avgEntryPrice: btcEntry,
        realizedPnl: 0,
      },
      ETHUSDT: {
        symbol: 'ETHUSDT',
        base: 'ETH',
        quantity: 5.5,
        avgEntryPrice: ethEntry,
        realizedPnl: 0,
      },
      SOLUSDT: {
        symbol: 'SOLUSDT',
        base: 'SOL',
        quantity: 60,
        avgEntryPrice: solEntry,
        realizedPnl: 0,
      },
    },
    openOrders: [
      {
        id: 'ORD-DEMO-1',
        symbol: 'LINKUSDT',
        side: 'BUY',
        type: 'LIMIT',
        quantity: 200,
        limitPrice: Number((linkPrice * 0.92).toFixed(2)),
        triggered: true,
        reservedCash: Number((200 * linkPrice * 0.92 * 1.001).toFixed(2)),
        status: 'OPEN',
        createdAt: now - 3600_000,
        fee: 0,
        strategyTag: 'DCA',
        note: 'Accumulation bid at 8% pullback',
      },
    ],
    tradeHistory: [
      {
        id: 'TRD-DEMO-4',
        orderId: 'ORD-DEMO-4',
        symbol: 'SOLUSDT',
        side: 'BUY',
        type: 'MARKET',
        quantity: 60,
        price: solEntry,
        fee: 60 * solEntry * 0.001,
        total: 60 * solEntry,
        realizedPnl: 0,
        timestamp: now - 86400_000 * 1,
        strategyTag: 'Momentum',
        note: 'L1 relative strength breakout',
      },
      {
        id: 'TRD-DEMO-3',
        orderId: 'ORD-DEMO-3',
        symbol: 'AVAXUSDT',
        side: 'SELL',
        type: 'MARKET',
        quantity: 120,
        price: 42.5,
        fee: 5.1,
        total: 5100,
        realizedPnl: 614.9,
        timestamp: now - 86400_000 * 2,
        strategyTag: 'Swing',
        note: 'Took profit at weekly resistance',
      },
      {
        id: 'TRD-DEMO-2',
        orderId: 'ORD-DEMO-2',
        symbol: 'ETHUSDT',
        side: 'BUY',
        type: 'MARKET',
        quantity: 5.5,
        price: ethEntry,
        fee: 5.5 * ethEntry * 0.001,
        total: 5.5 * ethEntry,
        realizedPnl: 0,
        timestamp: now - 86400_000 * 4,
        strategyTag: 'Breakout',
        note: 'Reclaimed 20-EMA on 4h',
      },
      {
        id: 'TRD-DEMO-1',
        orderId: 'ORD-DEMO-1',
        symbol: 'BTCUSDT',
        side: 'BUY',
        type: 'MARKET',
        quantity: 0.35,
        price: btcEntry,
        fee: 0.35 * btcEntry * 0.001,
        total: 0.35 * btcEntry,
        realizedPnl: 0,
        timestamp: now - 86400_000 * 6,
        strategyTag: 'DCA',
        note: 'Core macro allocation',
      },
    ],
    alerts: [
      {
        id: 'ALT-DEMO-1',
        symbol: 'BTCUSDT',
        condition: 'ABOVE',
        targetPrice: Math.round(btcPrice * 1.05),
        active: true,
        createdAt: now - 7200_000,
      },
      {
        id: 'ALT-DEMO-2',
        symbol: 'ETHUSDT',
        condition: 'BELOW',
        targetPrice: Math.round(ethPrice * 0.95),
        active: true,
        createdAt: now - 7200_000,
      },
    ],
    preferences,
  };
}
