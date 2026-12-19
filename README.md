# ROOKWELL CAPITAL 2.2.0

A dark, premium trading workspace with platform accounts, Deriv OAuth, a broker-token vault, continuous Deriv public market-data ingestion, OHLC history, research/backtesting, paper strategy workers, Guardian controls and a visual administration console. Paystack remains disabled unless credentials are deliberately configured.

## Important product boundaries

- ROOKWELL is software, not a broker, exchange, custodian or money manager.
- Deriv is the only provider adapter currently wired for account discovery and supported contract execution. OANDA, Alpaca, Binance and Interactive Brokers are listed as adapter targets only; they are **not connected**.
- The automated bot worker is **paper-only**. The server can subscribe to Deriv public ticks, backfill one-minute candles and persist OHLC data for enabled symbols. Paper bots read those candles and manage simulated positions. No autonomous live bot execution is enabled.
- Guardian monitors recorded realized P/L, blocks new Deriv buys when an account is halted and pauses ROOKWELL bots. An explicitly confirmed emergency liquidation endpoint is available for Deriv contracts, but it is not an autonomous stop-loss guarantee. Always verify positions in Deriv.
- Paystack is out of scope and should remain unconfigured for this release. Billing routes are dormant unless a secret key is supplied; do not add a live Paystack key until the product owner reactivates billing.
- Email verification and password-reset email require SMTP. MFA is TOTP-based and compatible with authenticator apps.
- No live trading is enabled by default. Keep `LIVE_TRADING_ENABLED=false` until the full operational and legal review is complete.

## Requirements

- Node.js 20+
- PostgreSQL 14+
- A public HTTPS deployment for OAuth and payment webhooks
- Deriv OAuth application credentials for Deriv connection
- A 32+ character session secret and a 32-byte hex token-encryption key

## Local setup

1. Copy `.env.example` to `.env` and fill the values.
2. Install dependencies: `npm install --no-audit --no-fund --fetch-retries=5 --fetch-timeout=180000`. The included `.npmrc` sets the official npm registry and retry policy.
3. Apply database migrations: `npm run migrate`.
4. Start: `npm start`.
5. Create a member through the registration endpoint, then promote the intended operator using `ADMIN_EMAIL=<member-email> npm run promote-admin`.

Never commit `.env`, broker tokens, Paystack secrets or SMTP credentials.

## Render deployment

- Build command: `npm install --no-audit --no-fund --fetch-retries=5 --fetch-timeout=180000`
- Start command: `npm start`
- Add a managed PostgreSQL database and set `DATABASE_URL`.
- Add all required environment variables from `.env.example` in the Render dashboard.
- Run `npm run migrate` once after deployment (or from a one-off shell), then create your first member and promote that account with `ADMIN_EMAIL=you@example.com npm run promote-admin`. Verify `/health` reports `database: ok`; open `/admin.html` to use the administrator console.
- Configure the Deriv callback exactly as `https://YOUR_HOST/auth/deriv/callback` in the Deriv app settings.
- Configure Paystack webhook to `https://YOUR_HOST/api/payments/paystack-webhook`.
- Configure SMTP before enabling email verification/password recovery.
- The service starts its Deriv public market feed when PostgreSQL is configured. It requests active symbols, historical one-minute candles and live ticks, and persists OHLC data. Configure `DERIV_MARKET_SYMBOLS` with supported Deriv symbols. Never expose broker tokens to browsers.

## Security operations

- `SESSION_SECRET`: use a cryptographically random value of at least 32 characters.
- `TOKEN_ENCRYPTION_KEY`: exactly 64 hexadecimal characters (32 random bytes). Generate with `openssl rand -hex 32`.
- `MARKET_INGEST_KEY`: use a separate random secret. Rotate it if exposed.
- Enable PostgreSQL backups and point-in-time recovery.
- Use HTTPS only, least-privilege database credentials, rate-limited provider endpoints and monitored webhook delivery.
- Assign admin privileges only with the promotion script and protect the admin mailbox with MFA.
- Test all execution paths on Deriv demo accounts before any live account access. Do not enable live trading merely because an API request succeeds.

## Key API routes

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `POST /api/auth/password-reset/request`, `POST /api/auth/password-reset/complete`
- `POST /api/auth/email-verification/request`, `POST /api/auth/email-verification/confirm`
- `POST /api/auth/mfa/setup`, `POST /api/auth/mfa/confirm`, `POST /api/auth/mfa/verify-login`, `POST /api/auth/mfa/disable`
- `GET /api/brokers`, `GET /auth/deriv/start`, `POST /api/brokers/deriv/accounts`
- `POST /api/deriv/proposal`, `POST /api/deriv/buy`, `POST /api/deriv/sell`
- `GET /api/market/candles`, `POST /api/internal/market-candles`
- `GET /api/guardian`, `PUT /api/guardian/:accountKey`, `POST /api/guardian/:accountKey/halt`, `POST /api/guardian/:accountKey/resume`
- `POST /api/bots`, `GET /api/bots`, `PATCH /api/bots/:id`
- `POST /api/payments/initialize`, `POST /api/payments/paystack-webhook`, `GET /api/subscription`
- Admin console: `/admin.html`; APIs: `GET /api/admin/overview`, `GET /api/admin/users`, `GET /api/admin/audit`, `POST /api/admin/users/:id/status`

## Verification

`npm test` runs the existing unit tests. `npm run check` validates server, library and script syntax. These checks do not replace integration tests against PostgreSQL, Deriv demo, Paystack test mode, SMTP or the deployed Render service.
