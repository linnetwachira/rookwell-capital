# ROOKWELL CAPITAL 1.0

ROOKWELL CAPITAL is a trading education, public market-monitoring, paper-practice and historical strategy-research workspace. It is designed to separate learning and research from broker execution.

## Included in this release

- Responsive dark/gold workspace with Overview, Markets, Paper Terminal, Strategy Lab, Backtesting, Risk Centre, Academy, Trade Journal and Deriv Connection.
- Read-only Deriv public price feed with an explicitly labelled simulated fallback.
- Local paper account with position sizing limits, stop-loss/take-profit exits, P&L, trade journal and CSV export.
- EMA 9/21, RSI 14 and Donchian 20 strategy signals for study. Signals do not execute orders.
- OHLC CSV backtesting with next-bar entries, stop/target exits, capped notional, estimated fees and slippage, and a chronological out-of-sample segment compared with a simple buy-and-hold baseline.
- Deriv OAuth 2.0 PKCE, server-side token handling, account discovery and one-use authenticated WebSocket OTP for read-only balance monitoring.
- Rate limits, Helmet security headers, health endpoint and Node built-in tests.

## Important boundaries

**This release does not place Deriv orders and does not run automated live bots.** Real accounts are read-only. The paper terminal is a price-movement teaching model, not a replica of Deriv options, CFDs, Forex margin, or exchange fills. The paper account and journal are stored in the user's browser on that device. They are not cloud-synchronised and clearing browser storage can erase them.

The backtester is a research tool, not proof of an edge. It does not fully model market impact, broker-specific contract settlement, financing, gaps, liquidity, rejected orders or all historical corporate actions. Repeated tuning can overfit. Validate any candidate on separate data and forward demo observations. No strategy or bot can promise profit.

## Local run

Requires Node.js 20+.

1. Copy `.env.example` to `.env`.
2. Set `SESSION_SECRET` to a long random secret.
3. Set `APP_BASE_URL` to the exact public HTTPS origin if using OAuth.
4. Set `DERIV_CLIENT_ID` to the Deriv OAuth app ID.
5. Register `${APP_BASE_URL}/auth/deriv/callback` in the Deriv application settings.
6. Run `npm install`, then `npm start`.
7. Open `http://localhost:3000`.

Run automated checks with `npm test` and `npm run check`.

## Render deployment

- Root directory: repository root.
- Build command: `npm install`.
- Start command: `npm start`.
- Health check path: `/health`.
- Environment variables: `SESSION_SECRET`, `APP_BASE_URL`, `DERIV_CLIENT_ID`, `NODE_ENV=production`.
- Keep the Deriv redirect URL exactly matched to `${APP_BASE_URL}/auth/deriv/callback`.

Do not commit `.env` or publish access tokens.

## Deployment limitations before public multi-user launch

The included Express session store is the default in-memory store. It is acceptable only for a single-instance prototype and is not production-grade: sessions can disappear on restart or sleep, and it is not shared across instances. Before onboarding members, add a persistent shared session store, a managed database for user accounts and server-side journals, backups, account deletion/export flows, audit logging, monitoring, independent security review and load testing. The current browser-local paper ledger is not a multi-user financial record system.

## Product and regulatory boundary

ROOKWELL is currently an educational and research product, not a broker, custodian, money manager or investment adviser. Obtain Kenyan legal and regulatory advice before offering execution, paid signals, copy trading, managed accounts or personalised investment recommendations. Confirm the licensing status of every broker/intermediary users may connect to.

## Architecture

- `server.js`: Express server, security middleware, health/status, backtest endpoint and Deriv OAuth.
- `lib/engine.js`: pure indicator and historical backtesting functions, testable with Node's built-in test runner.
- `public/index.html`: application structure.
- `public/styles.css`: responsive visual system.
- `public/engine.js`: browser-side indicator calculations.
- `public/app.js`: market feed, paper ledger, chart, academy, backtest interface and read-only Deriv monitoring.
- `test/engine.test.js`: engine tests.
