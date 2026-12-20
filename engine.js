// Perudo rules + computer players. Pure functions, no DOM, so it runs in the browser and in Node tests.
// Ruleset: 5 dice each, 1s always wild, no opening on 1s, switch to 1s = half (round up),
// back from 1s = double + 1, Dudo loser loses a die and starts the next round.

export const START_DICE = 5;
export const startDiceFor = (n) => (n <= 6 ? 5 : n <= 9 ? 4 : 3);

export const rollDice = (n, rng = Math.random) => Array.from({ length: n }, () => 1 + Math.floor(rng() * 6));

/** Returns null if the bid is legal, otherwise a short reason. */
export function bidError(prev, qty, face, totalDice) {
  if (!Number.isInteger(qty) || !Number.isInteger(face) || face < 1 || face > 6) return "Pick a face";
  if (qty < 1) return "Bid at least one";
  if (qty > totalDice) return `Only ${totalDice} dice on the table`;
  if (!prev) return face === 1 ? "You can't open on 1s" : null;
  const { qty: q0, face: f0 } = prev;
  if (f0 !== 1 && face !== 1) return (qty > q0 || (qty === q0 && face > f0)) ? null : "Raise the number, or the face";
  if (f0 !== 1 && face === 1) return qty >= Math.ceil(q0 / 2) ? null : `On 1s you need at least ${Math.ceil(q0 / 2)}`;
  if (f0 === 1 && face === 1) return qty > q0 ? null : "Raise the number of 1s";
  return qty >= 2 * q0 + 1 ? null : `Coming off 1s you need at least ${2 * q0 + 1}`;
}

/** Lowest legal quantity for a given face after `prev` (or null if none fits on the table). */
export function minQtyFor(prev, face, totalDice) {
  for (let q = 1; q <= totalDice; q++) if (!bidError(prev, q, face, totalDice)) return q;
  return null;
}

export const countFace = (allDice, face) => allDice.filter((d) => d === face || (face !== 1 && d === 1)).length;

// ---------- probability ----------
function binomTail(n, k, p) { // P(X >= k), X ~ Bin(n, p)
  if (k <= 0) return 1;
  if (k > n) return 0;
  let sum = 0, c = 1;
  for (let i = 0; i <= n; i++) {
    if (i > 0) c = (c * (n - i + 1)) / i;
    if (i >= k) sum += c * p ** i * (1 - p) ** (n - i);
  }
  return sum;
}
/** Probability a bid is true, from one player's point of view. */
export function bidChance(myDice, unknown, qty, face) {
  const mine = countFace(myDice, face);
  return binomTail(unknown, qty - mine, face === 1 ? 1 / 6 : 1 / 3);
}

// ---------- computer players ----------
// aim = how safe a bid it likes to make; callBelow = calls Dudo when the bid looks less likely than this;
// bluff = how often it bids a face it doesn't hold; read = how much it trusts other players' bids;
// aces = appetite for switching to 1s; think = thinking time range in ms.
export const PERSONALITIES = {
  cautious: { label: "Cautious", open: 0.22, aim: 0.62, callBelow: 0.45, bluff: 0.05, read: 0.3, aces: 0.05, think: [1500, 2800] },
  steady:   { label: "Steady",   open: 0.26, aim: 0.54, callBelow: 0.40, bluff: 0.12, read: 0.4, aces: 0.10, think: [1000, 2200] },
  shrewd:   { label: "Shrewd",   open: 0.28, aim: 0.52, callBelow: 0.40, bluff: 0.15, read: 0.7, aces: 0.10, think: [1000, 2400] },
  bold:     { label: "Bold",     open: 0.33, aim: 0.44, callBelow: 0.32, bluff: 0.28, read: 0.1, aces: 0.20, think: [600, 1500] },
};

/**
 * Decide a bot move. `view` = { myDice, totalDice, bid: {qty, face} | null, history: [{qty, face, by}] }
 * Returns { type: 'bid', qty, face } or { type: 'dudo' }.
 */
export function botMove(view, personality = PERSONALITIES.steady, rng = Math.random) {
  const { myDice, totalDice, bid } = view;
  const unknown = totalDice - myDice.length;
  const jitter = () => (rng() - 0.5) * 0.1; // ±0.05 wobble so bots aren't predictable
  const read = personality.read ?? 0.4;

  // Other players' bids are evidence (if not always honest) that they hold that face.
  const signal = {};
  for (const h of view.history || []) if (h.by !== view.me) signal[h.face] = (signal[h.face] || 0) + 1;

  if (!bid) {
    // Opening: aim for roughly a quarter to a third of the table on a face we hold (no 1s).
    const frac = personality.open ?? 0.27;
    const cap = Math.max(1, Math.round(totalDice * (frac + jitter())));
    const faces = [2, 3, 4, 5, 6].map((f) => ({ f, mine: countFace(myDice, f) }));
    let face;
    if (rng() < personality.bluff) face = faces[Math.floor(rng() * faces.length)].f;
    else { const top = Math.max(...faces.map((x) => x.mine)); const best = faces.filter((x) => x.mine === top); face = best[Math.floor(rng() * best.length)].f; }
    let qty = 1;
    for (let q = 1; q <= cap; q++) if (bidChance(myDice, unknown, q, face) >= personality.aim + jitter()) qty = q;
    return { type: "bid", qty, face };
  }

  if (bid) {
    let p = bidChance(myDice, unknown, bid.qty, bid.face);
    p += read * 0.06 * Math.min(2, (signal[bid.face] || 0) - 1); // a face several people back is more believable
    if (p < personality.callBelow + jitter()) return { type: "dudo" };
  }

  // Score every legal raise at its minimum quantity (and one above), pick the best fit.
  const options = [];
  for (let face = 1; face <= 6; face++) {
    const q = minQtyFor(bid, face, totalDice);
    if (q == null) continue;
    for (const qty of [q, q + 1]) {
      if (qty > totalDice || bidError(bid, qty, face, totalDice)) continue;
      let p = bidChance(myDice, unknown, qty, face);
      p += read * 0.08 * Math.min(2, signal[face] || 0);
      if (face === 1 && rng() > (personality.aces ?? 0.1) * 3) p -= 0.12; // most players rarely switch to 1s
      if (qty > q) p -= rng() < (personality.bluff) ? 0 : 0.06;            // mostly the minimum raise
      p += jitter();
      options.push({ qty, face, p });
    }
  }
  if (!options.length) return { type: "dudo" };

  // Bluff: sometimes bid a face we don't hold, to mislead.
  if (rng() < personality.bluff) {
    const bluffs = options.filter((o) => countFace(myDice, o.face) <= 1 && o.p > personality.callBelow);
    if (bluffs.length) { const b = bluffs[Math.floor(rng() * bluffs.length)]; return { type: "bid", qty: b.qty, face: b.face }; }
  }

  options.sort((a, b) => Math.abs(a.p - personality.aim) - Math.abs(b.p - personality.aim) || b.p - a.p);
  const safe = options.filter((o) => o.p >= personality.callBelow);
  const pick = (safe.length ? safe : options.sort((a, b) => b.p - a.p))[0];

  // If even the best raise is worse than the current bid's chance of being wrong, call instead.
  if (bid && !safe.length && rng() > personality.bluff) return { type: "dudo" };
  return { type: "bid", qty: pick.qty, face: pick.face };
}

// ---------- local game (demo mode) ----------
export function createLocalGame(players, rng = Math.random) {
  // players: [{ id, name, bot?: personality }]
  const g = {
    status: "bidding", round: 0,
    startDice: startDiceFor(players.length),
    players: players.map((p, i) => ({ ...p, seat: i, diceCount: startDiceFor(players.length), dice: [] })),
    turnId: null, starterId: players[Math.floor(rng() * players.length)].id,
    bid: null, history: [], lastResult: null, winnerId: null,
  };
  startRound(g, rng);
  return g;
}

const alive = (g) => g.players.filter((p) => p.diceCount > 0);
const totalDiceOf = (g) => g.players.reduce((a, p) => a + p.diceCount, 0);
function nextAlive(g, id) {
  const seat = g.players.find((p) => p.id === id).seat;
  const a = alive(g).sort((x, y) => x.seat - y.seat);
  return (a.find((p) => p.seat > seat) || a[0]).id;
}

export function startRound(g, rng = Math.random) {
  g.round += 1;
  for (const p of g.players) p.dice = rollDice(p.diceCount, rng).sort((a, b) => a - b);
  g.bid = null; g.history = []; g.status = "bidding";
  g.turnId = g.players.find((p) => p.id === g.starterId).diceCount > 0 ? g.starterId : nextAlive(g, g.starterId);
}

export function applyBid(g, id, qty, face) {
  if (g.status !== "bidding" || g.turnId !== id) throw new Error("Not your turn");
  const err = bidError(g.bid, qty, face, totalDiceOf(g));
  if (err) throw new Error(err);
  g.bid = { qty, face, by: id };
  g.history.push({ qty, face, by: id });
  g.turnId = nextAlive(g, id);
}

export function applyDudo(g, id) {
  if (g.status !== "bidding" || g.turnId !== id || !g.bid) throw new Error("Can't call now");
  const all = g.players.flatMap((p) => p.dice);
  const actual = countFace(all, g.bid.face);
  const loserId = actual >= g.bid.qty ? id : g.bid.by;
  const loser = g.players.find((p) => p.id === loserId);
  g.lastResult = {
    caller: id, bidder: g.bid.by, qty: g.bid.qty, face: g.bid.face, actual, loser: loserId,
    players: g.players.filter((p) => p.diceCount > 0).map((p) => ({ id: p.id, name: p.name, dice: [...p.dice] })),
  };
  loser.diceCount -= 1;
  g.starterId = loserId;
  g.turnId = null;
  if (alive(g).length <= 1) { g.status = "finished"; g.winnerId = alive(g)[0]?.id ?? null; }
  else g.status = "reveal";
  return g.lastResult;
}

export { totalDiceOf };
