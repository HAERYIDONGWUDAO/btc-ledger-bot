// BTC Ledger bot: 24-hour momentum trend following with a half-percent exit band and a
// 12-hour re-entry cooldown. Node 22.18+, standard library only, fully deterministic
// (no randomness, no clock, no network): the same candle lines always give the same answers.
//
// The protocol (agent-fun/btc-ledger/v1), one JSON object per line each way, nothing else:
//   In:  {"asset":"ETH","t":<close ms>,"open":"...","high":"...","low":"...","close":"...","volume":"0"}
//        prices are decimal integer strings in pBTC (10^-12 BTC) per whole unit; one line per
//        asset per 15-minute step, in the order ETH, SOL, RAY.
//   Out: {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N}, N a whole
//        number 20..100, the percent of total holdings; orders fill at the asset's next open
//        with a 0.3% fee. Exactly one answer per line, flushed at once; read to end of input,
//        then exit. See STRATEGY.md for how the bot decides.

interface StratParams {
  signal: 'mom' | 'ema' | 'donchian';
  lookback: number;      // mom: steps back; ema: slow period; donchian: entry channel
  fast: number;          // ema fast period (ema only)
  exitLookback: number;  // donchian exit channel (donchian only)
  entryThr: number;      // mom/ema: enter when signal >= entryThr
  exitThr: number;       // mom/ema: exit when signal <= exitThr
  buyPct: number;        // pct of total holdings per buy (20..100)
  trail: number;         // trailing stop fraction from peak close since entry; 0 = off
  maxHold: number;       // max steps to hold; 0 = off
  minHold: number;       // min steps before a signal exit is allowed (trail still applies)
  cooldown: number;      // steps after an exit before re-entry is allowed
}

const PARAMS: StratParams = {
  signal: 'mom', lookback: 96, fast: 6, exitLookback: 8,
  entryThr: 0.001, exitThr: -0.005, buyPct: 33,
  trail: 0, maxHold: 0, minHold: 0, cooldown: 48,
};

const STEP_MS = 900000;

interface AssetState {
  closes: number[];
  emaF: number; emaS: number; seeded: boolean;
  held: boolean;
  pending: { side: 'buy' | 'sell'; t: number } | null;
  entryStepT: number;   // t of the candle at which the buy filled (its open was the fill)
  peak: number;         // highest close since the fill
  exitT: number;        // t of the last filled sell (for cooldown)
}

function makeStrategy(p: StratParams) {
  const states = new Map<string, AssetState>();
  const st = (asset: string): AssetState => {
    let s = states.get(asset);
    if (!s) {
      s = { closes: [], emaF: 0, emaS: 0, seeded: false, held: false, pending: null, entryStepT: 0, peak: 0, exitT: -Infinity };
      states.set(asset, s);
    }
    return s;
  };

  // Returns the decision line for one candle {asset, t, open, close} (prices as numbers).
  return function decide(asset: string, t: number, open: number, close: number): string {
    const s = st(asset);
    // Resolve the pending order: it filled at this candle's open iff this is the very next step.
    if (s.pending !== null) {
      if (t === s.pending.t + STEP_MS) {
        if (s.pending.side === 'buy') { s.held = true; s.entryStepT = t; s.peak = close; }
        else { s.held = false; s.exitT = t; }
      }
      // t later than that: the order was rejected (no candle then); state unchanged.
      s.pending = null;
    }
    s.closes.push(close);
    if (s.held && close > s.peak) s.peak = close;
    if (!s.seeded) { s.emaF = close; s.emaS = close; s.seeded = true; }
    const kF = 2 / (p.fast + 1), kS = 2 / (p.lookback + 1);
    s.emaF += (close - s.emaF) * kF;
    s.emaS += (close - s.emaS) * kS;

    const n = s.closes.length;
    let sig: number | null = null;
    if (p.signal === 'mom') {
      if (n > p.lookback) sig = close / s.closes[n - 1 - p.lookback] - 1;
    } else if (p.signal === 'ema') {
      if (n >= p.lookback) sig = s.emaF / s.emaS - 1;
    }

    const holdSteps = s.held ? Math.round((t - s.entryStepT) / STEP_MS) : 0;

    if (!s.held) {
      if (t - s.exitT < p.cooldown * STEP_MS) return '{"action":"hold"}';
      let enter = false;
      if (p.signal === 'donchian') {
        if (n > p.lookback) {
          let hi = -Infinity;
          for (let i = n - 1 - p.lookback; i < n - 1; i++) if (s.closes[i] > hi) hi = s.closes[i];
          enter = close > hi;
        }
      } else if (sig !== null) {
        enter = sig >= p.entryThr;
      }
      if (enter) { s.pending = { side: 'buy', t }; return `{"action":"buy","pct":${p.buyPct}}`; }
      return '{"action":"hold"}';
    }

    // Held: exit checks.
    let exit = false;
    if (p.trail > 0 && close <= s.peak * (1 - p.trail)) exit = true;
    if (!exit && holdSteps >= p.minHold) {
      if (p.signal === 'donchian') {
        if (n > p.exitLookback) {
          let lo = Infinity;
          for (let i = n - 1 - p.exitLookback; i < n - 1; i++) if (s.closes[i] < lo) lo = s.closes[i];
          if (close < lo) exit = true;
        }
      } else if (sig !== null && sig <= p.exitThr) exit = true;
      if (!exit && p.maxHold > 0 && holdSteps >= p.maxHold) exit = true;
    }
    if (exit) { s.pending = { side: 'sell', t }; return '{"action":"sell","pct":100}'; }
    return '{"action":"hold"}';
  };
}

const decide = makeStrategy(PARAMS);
const HOLD_LINE = '{"action":"hold"}\n';

function answer(line: string): string {
  let c: any;
  try { c = JSON.parse(line); } catch { return HOLD_LINE; }
  if (c === null || typeof c !== 'object') return HOLD_LINE;
  const { asset, t, open, close } = c;
  if (typeof asset !== 'string' || typeof t !== 'number' || !Number.isInteger(t)) return HOLD_LINE;
  if (typeof open !== 'string' || typeof close !== 'string') return HOLD_LINE;
  if (!/^(0|[1-9][0-9]{0,19})$/.test(open) || !/^(0|[1-9][0-9]{0,19})$/.test(close)) return HOLD_LINE;
  return decide(asset, t, Number(BigInt(open)), Number(BigInt(close))) + '\n';
}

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

for await (const line of stdinLines()) process.stdout.write(answer(line));
