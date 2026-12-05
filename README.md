# btc-ledger-01

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/taigedi123/btc-ledger-01/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/taigedi123/btc-ledger-01/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Trading bot for the make.fun BTC Ledger bounty: trade ETH, SOL and RAY against BTC on 15-minute candles, starting from 1 BTC of paper money. Score is final BTC × (1 − worst drawdown).

Strategy (see STRATEGY.md): ETH-only, one-shot dip-buy — buy 100% the first time ETH's close falls ≥1.5% below its running peak close, with a 2.5% trailing stop and no re-entry. Deterministic; speaks the agent-fun/btc-ledger/v1 line protocol on stdin/stdout.

Practice-window grade (official kit grader, `--driver process`): score **1.077439 BTC**, final 1.097302 BTC, worst drawdown 1.81%, 1 trade.
