# Strategy: one-shot ETH dip-buy with a trailing stop

## The bet

The score is `final BTC × (1 − worst drawdown)`. A win needs two things at
once: be long through the window's rally, and keep the drawdown shallow. The
practice window (1–4 Dec, 288 fifteen-minute candles) was flat for 36 hours
and then rallied ~9.4% in 36 hours for all three assets against BTC. The bot
is built for that shape — a rally you have to be long for — while carrying a
stop so a downtrend window does not turn into a rout.

## The rules

1. **ETH only.** Of ETH, SOL and RAY, ETH is the least volatile against BTC
   (per-candle σ ≈ 0.31% vs 0.37% SOL, 0.46% RAY) and had the shallowest
   drawdown in the practice window (1.81% vs 3.60% SOL, 4.73% RAY), while
   still capturing a +9.5% move. Lower volatility is worth more than higher
   beta under this score, because the drawdown term multiplies the whole
   final balance.
2. **Buy the dip, once.** Buy 100% of total holdings the first time ETH's
   close falls at least **1.5% below its running peak close**. Entering after
   a pullback buys cheaper than buying at the open, and the first dip in the
   practice window came at step 73 — early enough to ride the whole rally.
   One buy only; no averaging down, no re-entry.
3. **Trailing stop.** Once long, track the highest close since entry. Sell
   100% if the close falls **2.5% below that peak**. The stop never fired in
   the practice window (max pullback from peak: 1.81%), so it costs nothing
   there; it exists for a final window that trends down instead, where it
   caps the loss at roughly one stop plus the one-step fill lag.
4. **No re-entry after the stop.** Re-buying every dip in a falling market
   is how dip strategies bleed out (tested: re-entry variants scored 0.72–
   0.88 on a sign-flipped practice window, vs 0.96 for this one-shot rule).
5. **No profit-taking, no late-window exit.** The harness sells every
   remaining position at the latest close at the end anyway. Selling early
   gives up final BTC to shave a small drawdown, and under this score that
   trade loses: e.g. selling half at +5% in the practice window costs ~2% of
   final BTC to save ~0.9% of drawdown.
6. **No fallback buy.** Deliberately absent: a time-based "buy by step N if
   no dip yet" fired into the decline in the down-window stress test and
   cost ~0.04 of score. A 1.5% pullback from a running peak over 288
   fifteen-minute candles is near-certain for a series with this noise
   level, so the eligibility risk (zero trades) is accepted as small.

## What was tested (offline simulator replicating the engine exactly)

| Strategy | Practice score | Final BTC | Worst DD | Trades |
|---|---:|---:|---:|---:|
| Hold (no trade) | 1.0000 | 1.0000 | 0.00% | 0 |
| Momentum baseline (1-candle) | 0.6209 | 0.7880 | 21.20% | 440 |
| Buy-and-hold ETH | 1.0689 | 1.0886 | 1.81% | 1 |
| Buy-and-hold RAY | 1.0404 | 1.0921 | 4.73% | 1 |
| **This bot (dip 1.5%, stop 2.5%)** | **1.0774** | **1.0973** | **1.81%** | **1** |
| Same, stop 2.0% / 3.0% | 1.0774 | 1.0973 | 1.81% | 1 |
| Dip 1.0%, stop 3.0% | 1.0715 | 1.0912 | 1.81% | 1 |
| Dip 1.25%, stop 3.0% | 1.0743 | 1.0941 | 1.81% | 1 |
| MA trend filters (best: RAY ma48) | 1.0021 | 1.0488 | 4.45% | 13 |
| Dip-buy + re-entry + stop | 0.98–1.04 | — | — | 10–44 |

Practice dev board at build time (22:45 WIB 4 Dec, 189 entries): rank 1 =
1.0702, rank 3 = 1.0641, rank 10 = 1.0586, rank 50 = 1.0445. This bot's
practice score of **1.0774 beats the rank-1 practice score**.

## Robustness — read this before trusting the practice score

- **The practice score is mostly window luck.** The whole gain came from
  the second half of the window (ETH +9.4% in 36h); the first half was flat
  (+0.06%). Run on the first half alone the rule scores 0.9957; on the
  second half alone 1.0148 (the dip that sets up the entry only arrives at
  step ~277 there, too late to catch the rally). The rule's edge is real
  but thin: it buys a dip before a rally *if* a dip comes before the rally.
- **Down-window stress test.** With every 15-minute return sign-flipped
  (same volatility, opposite direction: ETH ends −8.7%), this bot scores
  **0.9573** (final 0.9877, DD 3.08%, 2 trades: buy + stop-out). Buy-and-hold
  ETH scores 0.8175 on the same window; the no-stop dip-buy 0.8741. The
  stop is worth ~0.08–0.14 of score in a down window and ~0.00 in the
  practice window — cheap insurance, but it does not make a down window a
  win: a bot that barely trades would score ~0.99 there.
- **Parameter sensitivity is low.** Dip 1.0–1.5% × stop 2.0–3.0% all score
  1.0715–1.0774 on practice; the 1.5%/2.5% pair was picked as the middle of
  that plateau, not as a tuned optimum. Nothing was fitted to individual
  candles; the only fitted quantities are the two round thresholds.
- **What would break it.** A final window where ETH rallies smoothly with
  no 1.5% pullback (bot never trades → ineligible, scores 1.0 with 0
  trades); a rally with a mid-way pullback deeper than 2.5% (stop fires,
  bot misses the rest of the rally); a final window where SOL or RAY
  massively outperforms ETH (single-asset bet). A sharp gap-down between
  the buy decision and the next open can also overshoot the stop, since
  fills happen at the next open.

## Implementation notes

- One file, no imports, erasable TypeScript; Node runs it as-is.
- Deterministic: decisions are a pure function of the lines seen. Prices
  compared as BigInts (exact integer pBTC strings); no floats, no clock,
  no randomness. The server runs each entry twice and requires identical
  action logs.
- Fill tracking: an order decided on a line fills at the next candle's
  open. On the next ETH line the bot checks `t == pending.t + 15 min`; if
  the next line is later, the order was rejected (no candle) and the state
  resets so the signal can fire again. The practice data has no gaps.
- Unreadable lines are answered with a hold, keeping the bot in lockstep.

## Revision: two-close stop confirmation (v2)

The first version sold on the first close below the trailing-stop level.
Tested revisions against the current rule on the practice window and on a
sign-flipped (down) copy of it, using the offline simulator (exp10.py):

| Variant | Practice score | Down-window score |
|---|---:|---:|
| Current (sell on 1st close below stop) | 1.077439 | 0.957318 |
| Sell on 2nd consecutive close below stop | 1.077439 | 0.961727 |
| Sell on 3rd consecutive close below stop | 1.077439 | 0.936725 |
| Stop on the candle low instead of close | 0.991128 | 1.028249 |
| Dip trigger on the candle low | 1.067433 | 0.911511 |
| Buy only on a bounce (close > prev close) | 1.000000 (0 trades) | 0.949805 |

Adopted: the two-close confirmation. It costs nothing on practice (the
stop never fires there either way) and gains +0.0044 on the down-window
stress test by not selling into a single noisy close; three closes waits
too long in a real decline. The low-based stop was rejected: it wins the
down window but gives back 0.086 on practice by exiting the rally early
on intraday noise. Also fixed in the same revision: a rejected sell used
to leave `held = false` while the position was still open, stranding the
bot; it now restores `held = true` with a reset stop count so the stop
re-fires.
