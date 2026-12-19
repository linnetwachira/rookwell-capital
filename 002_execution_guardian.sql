CREATE TABLE IF NOT EXISTS guardian_configs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 account_key TEXT NOT NULL, enabled BOOLEAN NOT NULL DEFAULT true, halted BOOLEAN NOT NULL DEFAULT false,
 halt_reason TEXT, reference_equity NUMERIC(20,8) NOT NULL DEFAULT 0,
 max_daily_loss_pct NUMERIC(8,4) NOT NULL DEFAULT 2,
 max_open_positions INTEGER NOT NULL DEFAULT 2,
 max_notional_pct NUMERIC(8,4) NOT NULL DEFAULT 20,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(user_id,account_key)
);
CREATE TABLE IF NOT EXISTS market_candles (
 symbol TEXT NOT NULL, timeframe TEXT NOT NULL, time TIMESTAMPTZ NOT NULL,
 open NUMERIC(24,10) NOT NULL, high NUMERIC(24,10) NOT NULL, low NUMERIC(24,10) NOT NULL, close NUMERIC(24,10) NOT NULL,
 volume NUMERIC(24,10) NOT NULL DEFAULT 0, source TEXT NOT NULL,
 PRIMARY KEY(symbol,timeframe,time), CHECK(high>=low)
);
CREATE INDEX IF NOT EXISTS idx_market_candles_lookup ON market_candles(symbol,timeframe,time DESC);
CREATE TABLE IF NOT EXISTS bot_positions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), bot_id UUID NOT NULL REFERENCES bot_configs(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, symbol TEXT NOT NULL, side TEXT NOT NULL CHECK(side IN ('LONG','SHORT')),
 entry_price NUMERIC(24,10) NOT NULL, stop_price NUMERIC(24,10) NOT NULL, target_price NUMERIC(24,10) NOT NULL,
 quantity NUMERIC(24,10) NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 exit_price NUMERIC(24,10), realized_pnl NUMERIC(24,10), close_reason TEXT, opened_at TIMESTAMPTZ NOT NULL DEFAULT now(), closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_bot_positions_open ON bot_positions(bot_id,status);
CREATE TABLE IF NOT EXISTS trade_positions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 account_key TEXT NOT NULL, symbol TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', realized_pnl NUMERIC(24,10) NOT NULL DEFAULT 0,
 opened_at TIMESTAMPTZ NOT NULL DEFAULT now(), closed_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS auth_tokens (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 purpose TEXT NOT NULL CHECK(purpose IN ('verify_email','password_reset')), token_hash TEXT NOT NULL UNIQUE,
 expires_at TIMESTAMPTZ NOT NULL, consumed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens(user_id,purpose,expires_at DESC);
CREATE TABLE IF NOT EXISTS mfa_secrets (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, secret_ciphertext TEXT NOT NULL,
 secret_iv TEXT NOT NULL, secret_tag TEXT NOT NULL, enabled BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS plan_interval TEXT NOT NULL DEFAULT 'monthly';
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider_customer_id TEXT;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider_subscription_code TEXT;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider_email_token_ciphertext TEXT;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider_email_token_iv TEXT;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider_email_token_tag TEXT;
