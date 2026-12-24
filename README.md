# CryptoWatch Pro

Institutional-grade digital asset market terminal, paper trading simulator, and personal trade journal built with React, TypeScript, Tailwind CSS, and TradingView Lightweight Charts.

## Key Capabilities

- **Live Market Terminal**: Real-time Binance WebSocket ticker & L2 order book depth with automatic offline/sandbox fallback simulation.
- **Interactive Candlestick Charts**: Powered by `lightweight-charts` with `1m`, `5m`, `15m`, `1h`, `4h`, and `1d` timeframes plus volume histograms.
- **Paper Trading Execution Engine**: Supports `MARKET`, `LIMIT`, and `STOP-LIMIT` orders with configurable taker fees (bps), cash reservation, and instant fill/cancel lifecycle.
- **Portfolio & Trade Journal**: Tracks live unrealized/realized PnL, win rate, open positions, resting orders, strategy tags, trade notes, and one-click CSV export.
- **Alerts & Risk Calculator**: Real-time price alerts (`ABOVE` / `BELOW`) and an institutional position-sizing & R:R calculator.
- **Workspace Personalization**: Custom trader/desk name, workspace badge, starred watchlist, multi-currency display (`USD`, `EUR`, `INR`, `GBP`), and configurable paper capital reset.

## Local Development

```bash
npm install
npm run dev
```

## Testing & Production Build

```bash
npm test
npm run build
```
