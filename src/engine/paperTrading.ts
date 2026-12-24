import {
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
};

export function createInitialAccount(
  overrides?: Partial<UserPreferences>,
): TradingAccountState {
  const preferences: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    ...overrides,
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
