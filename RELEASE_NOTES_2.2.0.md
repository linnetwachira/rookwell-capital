# ROOKWELL CAPITAL 2.2.0

- Added a Deriv public WebSocket market-data service. It requests active symbols, historical one-minute candles and tick subscriptions, persists OHLC candles and reconnects with exponential backoff.
- Added a visual administrator console at `/admin.html` with overview metrics, member activation/suspension, audit activity and service health.
- Added migration 002 for authentication tokens, MFA secrets, Guardian settings, market candles, paper-bot positions, account position records and Paystack subscription metadata required by the backend.
- Added a Deriv contract sell operation and an explicitly confirmed Guardian emergency liquidation endpoint. This is not autonomous liquidation and must be validated on demo accounts.
- Added npm registry retry and timeout configuration. Render installs server dependencies during its build step.
- Paystack remains disabled unless a secret key is explicitly configured.

## Validation

- `npm test`: 17 passing unit tests.
- `npm run check`: JavaScript syntax checks pass.
- `npm install` could not complete in the isolated build environment because the npm registry connection timed out. The deployment build command now retries registry requests; dependencies must be installed by Render during deployment and verified in its build log.
- PostgreSQL migrations and live Deriv WebSocket sessions have not been run against production credentials in this environment.
