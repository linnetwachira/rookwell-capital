# ROOKWELL CAPITAL

A Node/Express-hosted trading education and Deriv account monitoring workspace. The interface includes a beginner academy, strategy study tools, a live public market feed, OAuth account discovery, and authenticated account balance monitoring.

## Included

- `public/index.html` — ROOKWELL dark/gold web application.
- `server.js` — Express server, Deriv OAuth 2.0 PKCE callback, server-side token session, account discovery, account ownership check, OTP generation, basic security headers and rate limits.
- `package.json` — runtime dependencies and scripts.
- `.env.example` — required environment variable names.

## Important capability boundary

This release supports learning, public live price monitoring, Deriv OAuth, and authenticated account balance monitoring. **Trade placement and automated bots are deliberately disabled.** The original dashboard's order flow was written against an older/different WebSocket message contract and must not be enabled until every supported contract type, proposal, purchase, open-contract update, expiry, error and duplicate-order case has been validated against the current Deriv Options API using a demo account. Real-account connections are read-only in this release.

The dashboard's paper/simulation tools are educational only. Simulated results are not broker results and must never be represented as actual performance.

## Local setup

Requires Node.js 20 or newer.

1. Copy `.env.example` to `.env`.
2. Set `SESSION_SECRET` to a long random value. Never commit `.env`.
3. Set `APP_BASE_URL` to your exact HTTPS public service URL.
4. Set `DERIV_CLIENT_ID` to your Deriv OAuth app ID.
5. In the Deriv app settings, register this exact redirect URL: `${APP_BASE_URL}/auth/deriv/callback`.
6. Run `npm install` then `npm start`.
7. Open `http://localhost:3000` for local UI testing. OAuth requires the registered HTTPS callback URL to match the deployed service.

## Render deployment

- Create a Node Web Service connected to the GitHub repository.
- Build command: `npm install`
- Start command: `npm start`
- Add `SESSION_SECRET`, `APP_BASE_URL`, and `DERIV_CLIENT_ID` in Render Environment.
- Keep the Deriv redirect URL registered exactly as above.

## Production readiness still required

The default Express MemoryStore is intentionally retained so this package can run without another paid service, but it is not suitable for a multi-instance or production deployment. Before public multi-user launch, configure a persistent shared session store (Redis or equivalent), verify session expiry/revocation, add operational monitoring and backups, and conduct an independent security review. Render free instances can sleep and lose in-memory sessions.

Do not ask members for Deriv passwords or ask them to paste access tokens into the site. OAuth credentials remain server-side.
