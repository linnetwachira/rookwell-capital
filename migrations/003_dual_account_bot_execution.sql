
-- ROOKWELL 2.3.5: account-scoped Deriv bot execution ledger

ALTER TABLE bot_configs
ADD COLUMN IF NOT EXISTS live_approved BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE bot_configs
ADD COLUMN IF NOT EXISTS live_approved_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS bot_execution_trades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    bot_id UUID NOT NULL
        REFERENCES bot_configs(id) ON DELETE CASCADE,

    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    connection_id UUID NOT NULL
        REFERENCES broker_connections(id) ON DELETE RESTRICT,

    account_id TEXT NOT NULL,

    account_type TEXT NOT NULL
        CHECK (account_type IN ('demo', 'real')),

    symbol TEXT NOT NULL,

    side TEXT NOT NULL
        CHECK (side IN ('LONG', 'SHORT')),

    contract_type TEXT NOT NULL,

    signal_time TIMESTAMPTZ NOT NULL,

    contract_id TEXT,
    proposal_id TEXT,

    stake NUMERIC(20,8) NOT NULL,
    buy_price NUMERIC(20,8),
    payout NUMERIC(20,8),

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'pending',
                'open',
                'won',
                'lost',
                'sold',
                'rejected',
                'unknown'
            )
        ),

    profit NUMERIC(20,8),

    currency TEXT NOT NULL,
    error_message TEXT,

    opened_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    last_checked_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (bot_id, signal_time),
    UNIQUE (account_id, contract_id)
);

CREATE INDEX IF NOT EXISTS idx_bot_execution_open
ON bot_execution_trades(account_id, status)
WHERE status IN ('pending', 'open', 'unknown');

CREATE INDEX IF NOT EXISTS idx_bot_execution_user_day
ON bot_execution_trades(user_id, account_id, created_at DESC);
