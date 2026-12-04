// BTC Ledger bot: one-shot ETH dip-buy with a trailing stop.
//
// Strategy (see STRATEGY.md): ETH only. Buy 100% of total holdings the first
// time ETH's close falls at least 1.5% below its running peak close; then hold
// with a trailing stop 2.5% below the highest close seen since entry, selling
// 100% if the close stays below that level for two consecutive candles, so a
// single noisy close never exits the position. One buy at most, one sell at
// most, no re-entry.
//
// Why this shape: the score is final BTC x (1 - worst drawdown), so a win needs
// to be long through a rally while keeping the drawdown shallow. ETH is the
// least volatile of the three assets (lowest per-candle noise, shallowest
// drawdowns), so it carries the rally with the smallest drawdown penalty.
// A dip-buy enters cheaper than buying at the open; the trailing stop caps the
// loss if the window turns into a downtrend instead (it fires once and the bot
// then sits in BTC). No re-entry: re-buying every dip in a falling market is
// how dip strategies bleed out. No profit-taking: giving up final BTC to shave
// a small drawdown loses more than it saves under this score.
//
// Deterministic: every decision is a pure function of the candle lines seen so
// far. Prices are compared as BigInts (the inputs are exact integer strings in
// pBTC); no floats, no clock, no randomness.
//
// Fill tracking (per RULES.txt): an order decided on a line fills at the open
// of that asset's next candle. So on the next ETH line, if its t is exactly the
// pending order's t + 15 minutes, the order filled; if the next line is later,
// the order was rejected (no candle at the next step) and the state is reset so
// the signal can fire again. The practice data has no gaps; this only matters
// if the final window does.
//
// Protocol (agent-fun/btc-ledger/v1): one JSON object per line each way.
//   In:  {"asset":"ETH","t":<close ms>,"open":"...","high":"...","low":"...","close":"...","volume":"0"}
//   Out: {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N} (N whole, 20..100)
// Any line that cannot be read is answered with a hold, so the bot stays in
// lockstep whatever comes. It reads lines until end of input, then exits.

const STEP_MS = 15 * 60_000;
// Buy when close <= peak * (1000 - 15) / 1000, i.e. 1.5% below the running peak.
const DIP_NUM = 985n;
const DIP_DEN = 1000n;
// Sell when close <= entry-peak * (1000 - 25) / 1000, i.e. 2.5% below the
// highest close since entry (trailing stop).
const STOP_NUM = 975n;
const STOP_DEN = 1000n;
const BUY_PCT = 100;
const SELL_PCT = 100;

const HOLD = '{"action":"hold"}\n';

/**
 * Every line of stdin, split on "\n" alone and decoded as UTF-8: a "\r" stays
 * inside its line (the replay never sends one), an empty line is a line, and a
 * last line with no newline is yielded too. Each is answered before the next is
 * read on.
 */
async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

// State, ETH only (other assets are always answered hold).
let peak: bigint | null = null; // Highest ETH close seen so far.
let entryPeak: bigint | null = null; // Highest ETH close seen since entry.
let bought = false; // A buy has been decided (and filled) at most once.
let held = false; // The bot currently holds ETH.
let stopHits = 0; // Consecutive closes at or below the trailing-stop level.
let pending: { side: 'buy' | 'sell'; t: number } | null = null;

/**
 * The decision for one candle line. A line it cannot read (not JSON, a price
 * that is not a U64 decimal of at most 20 digits, a non-ETH asset) is answered
 * hold, so it stays in lockstep whatever comes.
 */
function decide(line: string): string {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  if (asset !== 'ETH') return HOLD;

  const tt = t as number;
  const cl = BigInt(close);

  // The order decided on this asset's previous line filled at this candle's
  // open only when this is the very next step; otherwise it was rejected.
  if (pending !== null) {
    if (tt === pending.t + STEP_MS) {
      if (pending.side === 'buy') held = true;
      else held = false;
    } else if (pending.side === 'buy') {
      // Buy rejected: nothing was bought, the signal may fire again.
      bought = false;
      held = false;
    } else {
      // Sell rejected: the position is still held, so the stop below
      // re-fires from a clean count instead of stranding the position.
      held = true;
      stopHits = 0;
    }
    pending = null;
  }

  if (peak === null) {
    peak = cl;
    return HOLD;
  }
  if (cl > peak) peak = cl;

  if (held) {
    if (entryPeak === null || cl > entryPeak) entryPeak = cl;
    if (cl * STOP_DEN <= entryPeak * STOP_NUM) {
      // Second consecutive close below the stop level: sell. A single
      // close below it only arms the stop, so one noisy candle never
      // exits the position; a recovery resets the count.
      stopHits++;
      if (stopHits >= 2) {
        held = false; // The sell is decided; `pending` confirms the fill.
        stopHits = 0;
        pending = { side: 'sell', t: tt };
        return `{"action":"sell","pct":${SELL_PCT}}\n`;
      }
    } else {
      stopHits = 0;
    }
    return HOLD;
  }

  if (bought) return HOLD;

  if (cl * DIP_DEN <= peak * DIP_NUM) {
    bought = true;
    entryPeak = cl;
    pending = { side: 'buy', t: tt };
    return `{"action":"buy","pct":${BUY_PCT}}\n`;
  }
  return HOLD;
}

for await (const line of stdinLines()) {
  // Wait for the pipe to take the answer before reading on: one line out per line in, in lockstep.
  if (!process.stdout.write(decide(line))) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
