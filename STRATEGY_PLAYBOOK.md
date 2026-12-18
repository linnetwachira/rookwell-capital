# ROOKWELL Strategy Playbook

These are transparent research templates. None is represented as profitable or suitable for every market.

## 1. EMA 9/21 trend transition

- Inputs: closing prices; EMA 9 and EMA 21.
- Long signal: EMA 9 crosses from at/below EMA 21 to above it.
- Short signal: EMA 9 crosses from at/above EMA 21 to below it.
- Typical failure mode: sideways markets create repeated false transitions (whipsaws).
- Research questions: Does a volatility filter help? Does a higher-timeframe trend filter reduce churn without removing too many trades? Are results robust to nearby EMA lengths?

## 2. RSI 14 extreme watch

- Inputs: Wilder-style RSI 14.
- Below 30: watch for a possible oversold condition. Above 70: watch for a possible overbought condition.
- The backtest treats these watch conditions as contrarian entries for comparison only. A strong trend can remain overbought or oversold for a long time.
- Research questions: Does price confirmation improve results? Do thresholds 25/75 or 20/80 change the outcome? Does the edge disappear after costs?

## 3. Donchian 20 breakout

- Inputs: prior 20-candle high and low.
- Long signal: close breaks above the prior channel high. Short signal: close breaks below the prior channel low.
- Typical failure mode: false breaks and volatility spikes that reverse quickly.
- Research questions: Does an ATR-based stop behave more consistently? What happens when the market is range-bound? How sensitive are results to channel length?

## Backtest discipline

1. Obtain timestamped, correctly ordered OHLC candles for the exact instrument and timeframe.
2. Remove duplicate timestamps and malformed bars. Never shuffle time-series rows.
3. Keep a final chronological holdout untouched during strategy design.
4. Include spread/fees/slippage and use conservative fill assumptions.
5. Record every tested parameter set, including failed experiments, to expose selection bias.
6. Run walk-forward or rolling out-of-sample tests, then observe the strategy on a broker demo feed.
7. Compare net expectancy, profit factor, max drawdown, trade count, tail losses and stability across market regimes. Win rate alone is not enough.
8. Reject a strategy whose results depend on one narrow parameter setting or one exceptional period.

## Why ROOKWELL does not ship a profit claim

A historical backtest can be overfit, use poor data, omit execution costs or fail when market conditions change. No indicator, bot, AI model or broker API removes market risk. The system therefore presents strategies as hypotheses and keeps live order execution disabled.
