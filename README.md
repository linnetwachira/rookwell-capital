# ROOKWELL CAPITAL

Single Render Web Service containing the ROOKWELL dashboard and Deriv OAuth 2.0 server.

## Required Render settings

- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`
- Root directory: leave blank

## Required environment variables

Set these in Render, never in GitHub:

- `DERIV_CLIENT_ID`: the OAuth application's client ID / App ID issued by Deriv.
- `APP_BASE_URL`: the exact Render service origin, e.g. `https://rookwell-capital-auth.onrender.com` (no trailing slash).
- `SESSION_SECRET`: a long random secret (at least 32 random bytes, e.g. generated with `openssl rand -hex 32`).

After the first Render deployment, register this exact Redirect URL in the Deriv application:

`https://YOUR-RENDER-SERVICE.onrender.com/auth/deriv/callback`

Then set `DERIV_CLIENT_ID` in Render and redeploy.

## OAuth behavior

- Uses Deriv OAuth 2.0 Authorization Code + PKCE (S256).
- Validates per-login `state` and keeps the PKCE verifier in the server session.
- Exchanges the authorization code server-side.
- Keeps the access token server-side in an HTTP-only session; it is not returned to browser JavaScript or written to localStorage.
- Uses the OAuth `trade` scope only.
- Requests account list and authenticated WebSocket OTP server-side.

## Important limitations

This release implements the website + OAuth login/session + server-side OTP endpoint. The existing trading dashboard's old Deriv WebSocket v3 execution code has **not** been migrated to the current Deriv Options WebSocket message schema. Automated bot execution and order placement are therefore intentionally not enabled by this release. Do not enable real-money trading. Complete and test the Options API trading adapter on a Deriv virtual account before enabling orders.

The default `express-session` MemoryStore is suitable only for a short initial test. Before public production use, replace it with a persistent, secure session store, add rate limiting and monitoring, and review privacy/data-retention requirements. Render instance restarts clear in-memory sessions, requiring users to reconnect.
