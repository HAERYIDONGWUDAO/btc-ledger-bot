# Strategy

A slow trend follower for the BTC-quoted 15-minute candles of ETH, SOL and RAY. The score is
final BTC multiplied by one minus the worst drawdown, so the bot's job is to be long while an
asset trends up against BTC, be in BTC the rest of the time, and trade as rarely as that
allows: every fill pays 0.3%, and every needless round trip is pure drawdown.

## Signal

Per asset, independently, the bot keeps that asset's closes and computes 24-hour momentum:
`close / close 96 steps ago - 1` (96 steps = 24 hours of 15-minute candles). No other input is
used: no volume (the feed has none), no high/low, no cross-asset information.

## Rules

- **Enter.** While flat, if momentum is at least +0.1%, buy with `pct = 33` (33% of total
  holdings). With three assets in the universe this invests up to roughly the whole account
  when all three trend up, and a third of it when only one does. The order fills at the next
  candle's open, as the protocol prescribes.
- **Exit.** While holding, if momentum falls to -0.5% or below, sell with `pct = 100` (the
  whole position). The half-percent band below zero is the whipsaw guard: a position is not
  dropped for merely stalling, only for a confirmed turn down.
- **Cooldown.** After a sell fills, the asset is not bought again for 48 steps (12 hours),
  even if momentum recovers sooner. In choppy, downward markets this is what keeps the bot
  from paying the 0.3% fee over and over on fake recoveries; it is the single biggest
  robustness lever in testing on inverted and time-reversed copies of the practice window.
- **Nothing else.** No stop-loss, no take-profit, no position adds, no re-entry pyramiding.
  Positions still open at the end are closed by the harness at the last close.

## Position and order tracking

The bot tracks each asset as flat or held, with one pending order. An order decided on a
candle is taken as filled at the next candle's open exactly when that asset's next candle
closes one step (15 minutes) later; if the asset's next candle arrives later than that, the
order was rejected for want of a candle and the tracked state is left unchanged. This mirrors
the replay's own rules, so the bot's view of its positions matches the ledger's.

## Why these parameters

The parameters were tuned on the practice window with the kit's own ledger engine, then
chosen from the middle of a wide plateau rather than at the peak: lookbacks of 64-128 steps,
entry thresholds of 0-0.6% and position sizes of 33-50% all score within a few percent of each
other there. On the practice window this configuration scores about 1.055 BTC (final BTC about
1.076, worst drawdown about 2.0%, 7 filled trades), against 0.621 for the kit's candle-momentum
baseline, which trades 440 times and pays about 0.23 BTC in fees. On inverted and
time-reversed copies of the same window (bear-market stand-ins) it keeps 0.9607 BTC on the
inverted copy and 0.9595 BTC on the time-reversed copy: it cannot make money in a falling
market, it can only refuse to lose much of it, which is what the drawdown multiplier rewards.

## Local validation

Verified with the kit's own CLI on the practice window (2026-12-01T00:15Z – 2026-12-04T00:00Z, 288 steps), `node cli/makefun.mjs grade-local --kit . --bot <repo> --driver process`:

- Score: 1,054,928,945,847 pBTC (≈ 1.054929 BTC)
- Final BTC: 1.076063; worst drawdown: 1.96%
- Filled trades: 7; total fees paid: 0.0102 BTC
- Decisions: 864, rejected: 0
- Determinism: two runs over the same candles give byte-identical output (same action_log_sha256); the CLI's L1 regrade reproduces the score exactly.

For comparison, the kit's own momentum baseline scores 0.620892 BTC with 440 trades and a 21.20% drawdown, and a pure hold scores exactly 1.000000 BTC with no trades (and no prize eligibility).

## Risks and limits

- The practice window is not the final window. The ranking window (2026-12-11T12:15Z – 2026-12-14T12:00Z) is unseen; the 1.055 BTC practice score does not transfer by itself.
- The bot is long-only and never shorts: in a falling final window the best it can do is sit in BTC. Bear-market stand-ins: 0.9607 BTC on the mirrored window, 0.9595 BTC on the time-reversed window.
- Only 7 filled trades decide the practice score, so the result is path-sensitive: one mistimed entry or exit moves the score by more than the whole edge over holding.
- The exit band is the main fragility: momentum must fall to −0.5% before selling, so a fast drop can cost several percent before the exit fires, and the 48-step cooldown then blocks re-entry for 12 hours even if the drop reverses.

## Determinism

The bot is a pure function of the lines it has read: integer prices are converted once to
float64 ratios, there is no randomness, no clock and no state outside its per-asset close
history. Two runs over the same candles give byte-identical answers.
