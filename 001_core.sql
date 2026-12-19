CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL, display_name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member','admin')),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','pending')),
 email_verified_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS broker_connections (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 provider TEXT NOT NULL, provider_user_id TEXT, account_id TEXT, account_type TEXT,
 token_ciphertext TEXT NOT NULL, token_iv TEXT NOT NULL, token_tag TEXT NOT NULL,
 token_expires_at TIMESTAMPTZ, status TEXT NOT NULL DEFAULT 'connected', created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(user_id,provider,account_id)
);
CREATE TABLE IF NOT EXISTS audit_events (
 id BIGSERIAL PRIMARY KEY, user_id UUID REFERENCES users(id) ON DELETE SET NULL,
 actor_role TEXT, event_type TEXT NOT NULL, entity_type TEXT, entity_id TEXT,
 ip_hash TEXT, details JSONB NOT NULL DEFAULT '{}'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS bot_configs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL, provider TEXT NOT NULL, connection_id UUID REFERENCES broker_connections(id) ON DELETE SET NULL,
 account_id TEXT, symbol TEXT NOT NULL, strategy TEXT NOT NULL, parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
 risk_config JSONB NOT NULL DEFAULT '{}'::jsonb, mode TEXT NOT NULL DEFAULT 'paper' CHECK(mode IN ('paper','demo','live')),
 status TEXT NOT NULL DEFAULT 'stopped' CHECK(status IN ('stopped','running','paused','error')),
 last_heartbeat TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS bot_events (
 id BIGSERIAL PRIMARY KEY, bot_id UUID NOT NULL REFERENCES bot_configs(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL, payload JSONB NOT NULL DEFAULT '{}'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS subscriptions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 provider TEXT NOT NULL DEFAULT 'paystack', provider_reference TEXT UNIQUE, plan_code TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending', amount_minor INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'KES',
 period_end TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payment_events (
 id BIGSERIAL PRIMARY KEY, provider TEXT NOT NULL, event_id TEXT UNIQUE, reference TEXT,
 signature_valid BOOLEAN NOT NULL, payload JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_user_created ON audit_events(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bots_status ON bot_configs(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id,status);
