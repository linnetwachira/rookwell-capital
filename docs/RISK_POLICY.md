# ROOKWELL Risk Policy (Research and Paper Mode)

- Default paper risk budget: 0.5% of virtual equity per position, calculated from entry-to-stop distance.
- Default notional cap: 20% of virtual equity per position.
- Maximum concurrent paper positions: 2.
- Daily paper loss circuit breaker: 2% of starting virtual balance.
- Stops and targets must be on the correct side of entry for the chosen direction.
- Stop is evaluated before target when both are crossed inside one OHLC candle. This is a conservative ambiguity rule, not a claim about actual intrabar path.
- No martingale, stake doubling, averaging down, unbounded grid or loss-recovery sizing.
- A manual emergency stop is available for study controls. It does not close or manage broker positions because live execution is not enabled.

These are conservative defaults for a teaching simulator, not universally optimal settings or personal investment advice. Before any future execution feature, add independent pre-trade validation, stale-price checks, duplicate-order protection, broker-side order reconciliation, a tested kill switch, persistent audit logs, permission separation, staged demo rollout and independent security review.
