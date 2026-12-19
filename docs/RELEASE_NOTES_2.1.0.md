# ROOKWELL CAPITAL 2.1.0 release notes

## Added in this release

- Persistent paper-bot strategy worker using OHLC candles stored in PostgreSQL.
- Bot position open/close lifecycle, stop/target checks, event records and worker heartbeat.
- PostgreSQL advisory lock around the worker cycle to reduce duplicate processing across app instances.
- Guardian account configuration, manual emergency halt/resume, daily realized-P/L monitor and a Deriv buy gate when halted.
- Secure TOTP MFA setup, confirmation, login challenge and disable flow.
- SMTP-backed password reset and email verification flows.
- Market OHLC ingestion endpoint protected by a server-only shared key, plus candle-history query API.
- Paystack recurring plan-code configuration, subscription webhook lifecycle reconciliation and cancellation endpoint.
- Admin member listing, member suspension, audit feed and operator promotion script.
- Database migration runner and expanded Render environment configuration.

## Test results

- 17 automated tests passed.
- Server, library and script syntax checks passed.
- Inline browser JavaScript syntax check passed.
- ZIP archive integrity check passed after packaging.

## External validation still required

This release has not been deployed against the user's live PostgreSQL instance or verified end-to-end against Deriv demo, Paystack test mode, SMTP or Render. Dependencies could not be fully installed in this environment because the package registry request timed out. The database migrations have not been applied to a real database.

The bot worker is paper-only. It depends on a trusted market-data process writing valid candles to the ingestion API. Guardian does not automatically liquidate broker positions, and its realized-P/L monitor only works when trade-position records are populated. Other broker names in the registry are future adapter targets, not working integrations. Live autonomous bots remain disabled.
