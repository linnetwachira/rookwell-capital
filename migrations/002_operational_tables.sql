CREATE TABLE IF NOT EXISTS auth_tokens (
 id BIGSERIAL PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 purpose TEXT NOT NULL CHECK (purpose IN ('password_reset','verify_email')),
 token_hash TEXT NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL,
 consumed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_auth_tokens_lookup ON auth_tokens(token_hash,purpose,expires_at) WHERE consumed_at IS NULL;
CREATE TABLE IF NOT EXISTS mfa_secrets (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 secret_ciphertext TEXT NOT NULL, secret_iv TEXT NOT NULL, secret_tag TEXT NOT NULL,
 enabled BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS guardian_configs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 account_key TEXT NOT NULL, enabled BOOLEAN NOT NULL DEFAULT true, halted BOOLEAN NOT NULL DEFAULT false,
 halt_reason TEXT, reference_equity NUMERIC(20,8) NOT NULL DEFAULT 0,
 max_daily_loss_pct NUMERIC(8,4) NOT NULL DEFAULT 2,
 max_open_positions INTEGER NOT NULL DEFAULT 2, max_notional_pct NUMERIC(8,4) NOT NULL DEFAULT 20,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(user_id,account_key)
);
CREATE TABLE IF NOT EXISTS market_candles (
 symbol TEXT NOT NULL, timeframe TEXT NOT NULL, time TIMESTAMPTZ NOT NULL,
 open NUMERIC(24,10) NOT NULL, high NUMERIC(24,10) NOT NULL, low NUMERIC(24,10) NOT NULL,
 close NUMERIC(24,10) NOT NULL, volume NUMERIC(24,10) NOT NULL DEFAULT 0,
 source TEXT NOT NULL, received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(symbol,timeframe,time)
);
CREATE INDEX IF NOT EXISTS idx_market_candles_history ON market_candles(symbol,timeframe,time DESC);
CREATE TABLE IF NOT EXISTS bot_positions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), bot_id UUID NOT NULL REFERENCES bot_configs(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, symbol TEXT NOT NULL,
 side TEXT NOT NULL CHECK(side IN ('LONG','SHORT')), entry_price NUMERIC(24,10) NOT NULL,
 stop_price NUMERIC(24,10) NOT NULL, target_price NUMERIC(24,10) NOT NULL,
 quantity NUMERIC(24,10) NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 exit_price NUMERIC(24,10), realized_pnl NUMERIC(24,10), close_reason TEXT,
 opened_at TIMESTAMPTZ NOT NULL DEFAULT now(), closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_bot_positions_open ON bot_positions(bot_id,status);
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider_subscription_code TEXT;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider_email_token_ciphertext TEXT;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider_email_token_iv TEXT;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider_email_token_tag TEXT;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_provider_code ON subscriptions(provider_subscription_code) WHERE provider_subscription_code IS NOT NULL;
ALTER TABLE bot_configs ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'paper';
CREATE TABLE IF NOT EXISTS trade_positions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 account_key TEXT NOT NULL, provider TEXT NOT NULL, external_position_id TEXT,
 symbol TEXT NOT NULL, side TEXT NOT NULL, quantity NUMERIC(24,10) NOT NULL DEFAULT 0,
 entry_price NUMERIC(24,10) NOT NULL DEFAULT 0, exit_price NUMERIC(24,10),
 realized_pnl NUMERIC(24,10) NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'open',
 opened_at TIMESTAMPTZ NOT NULL DEFAULT now(), closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_trade_positions_account ON trade_positions(user_id,account_key,closed_at DESC);
ALTER TABLE trade_positions ADD COLUMN IF NOT EXISTS current_pnl NUMERIC(24,10) NOT NULL DEFAULT 0;
