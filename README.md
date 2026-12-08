# BTC Ledger Bot

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/HAERYIDONGWUDAO/btc-ledger-bot/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/HAERYIDONGWUDAO/btc-ledger-bot/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

A deterministic trading bot for the [make.fun](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) "BTC Ledger: Trade 3 Assets, Keep the Most BTC" bounty. It trades ETH, SOL and RAY priced in BTC from a 1 BTC paper start, using slow per-asset trend following: buy 33% when 24h momentum reaches +0.1%, sell in full when it falls to -0.5%, with a 12h cooldown after each exit. On the kit's practice window it scores 1.054929 BTC (final 1.076063 BTC, worst drawdown 1.96%, 7 trades). See STRATEGY.md for the full rationale and validation.

## Run

The bot reads JSON lines (candles and state) on stdin and writes one action per line on stdout:

```sh
node main.ts < candles.jsonl
```

No network access, no dependencies beyond Node 22. MIT licensed.
