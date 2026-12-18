# ROOKWELL CAPITAL 1.1

A trading education, market-monitoring, strategy-research, historical-backtesting and paper-practice workspace. This release deliberately separates research from broker execution.

## Included

- `public/index.html`: ROOKWELL web application, live public Deriv market feed, learning content, paper journal, read-only Deriv account monitor and CSV backtesting interface.
- `server.js`: Express application, secure Deriv OAuth 2.0 PKCE flow, account discovery, one-use WebSocket OTP endpoint, rate limits, health/status endpoints and research API.
- `lib/indicators.js`: SMA, EMA, Wilder-style RSI, ATR, Bollinger Bands and Donchian channels.
- `lib/strategies.js`: EMA trend-transition, RSI extreme-watch and Donchian breakout signals. Signals are educational, not orders.
- `lib/backtest.js`: OHLC validation, next-bar entries, stop/target handling, fees/slippage assumptions, equity/drawdown metrics and chronological in/out-of-sample split.
- `lib/risk.js`: fixed-fractional position sizing, notional cap, open-position cap and daily loss circuit breaker.
- `lib/paper-engine.js`: virtual account, position opening, marking, closing and daily stop logic.
- `test/`: automated tests using Node's built-in test runner.

## Safety boundaries

**No real-money orders or autonomous live bots are enabled.** The Deriv connection is for account discovery and read-only monitoring. The browser's existing paper journal is local to that browser/device. The standalone paper engine is a tested simulation module, not a cloud-synchronised member ledger. The three strategy families are research candidates, not proven profitable systems.

Backtests are only as reliable as the data and assumptions supplied. The included model cannot fully reproduce broker payout curves, contract settlement, liquidity, financing, market impact, rejected orders, price gaps or all instrument-specific rules. The simple OHLC stop/target model resolves same-candle stop/target ambiguity conservatively by checking the stop first. A positive historical result is not evidence of future profitability. Avoid martingale, loss-chasing and unbounded grid systems.

## Run locally

Requires Node.js 20 or newer.

1. Extract the project folder.
2. Copy `.env.example` to `.env`.
3. Set `SESSION_SECRET` to a random value of at least 32 characters.
4. For Deriv OAuth, set `APP_BASE_URL` to the exact public HTTPS URL and `DERIV_CLIENT_ID` to your Deriv OAuth application ID. Register `${APP_BASE_URL}/auth/deriv/callback` in the Deriv app.
5. Run `npm install`, then `npm start`.
6. Open `http://localhost:3000`.
7. Run checks with `npm test` and `npm run check`.

## Render deployment

- Root directory: repository root.
- Build: `npm install`
- Start: `npm start`
- Health check: `/health`
- Environment variables: `SESSION_SECRET`, `APP_BASE_URL`, `DERIV_CLIENT_ID`, `NODE_ENV=production`.
- The redirect URL in Deriv must exactly match `${APP_BASE_URL}/auth/deriv/callback`.

## Before inviting real customers

The default Express session store is in-memory and is not production-grade. Sessions may disappear on restart/sleep and are not shared across instances. Before a public multi-user commercial launch, implement a persistent shared session store and database, user identity/consent, server-side audit logs, backups, account export/deletion, monitoring, incident response, load testing and an independent security review. Do not store broker passwords or expose OAuth access tokens to the browser.

ROOKWELL is an education and research product in this release, not a broker, custodian, money manager or investment adviser. Obtain Kenyan legal/regulatory advice before offering execution, paid signals, copy trading, managed accounts or personalised investment recommendations, and verify each broker/intermediary's licensing status.

## Example data

`examples/synthetic-demo.csv` is generated synthetic data for learning the CSV format and checking that the Backtesting Lab runs. It is **not real market history** and must never be used to judge strategy performance.

Additional design notes are in `docs/STRATEGY_PLAYBOOK.md` and `docs/RISK_POLICY.md`.
