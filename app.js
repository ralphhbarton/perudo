import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import * as E from "./engine.js?v=6";
import { ANIMALS, ANIMAL_IDS, animalSVG, COLOURS, contrastInk } from "./characters.js?v=6";

const sb = createClient("https://rmcenucagotojuqxwubz.supabase.co", "sb_publishable_Zx0i6vF6YkRfl-HB6JTrnw_Pn3tYo9I");
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const S = {
  client: store.get("perudo_client2", null) || (() => { const id = crypto.randomUUID(); store.set("perudo_client2", id); return id; })(),
  name: store.get("perudo_name2", ""),
  look: store.get("perudo_look", { animal: "fox", colour: "#e4572e" }),
  muted: store.get("perudo_muted", false),
  odds: store.get("perudo_odds", false),
  mode: null, code: new URLSearchParams(location.search).get("room")?.toUpperCase() || null,
  v: null,
  online: { sig: null, channel: null, live: false },
  demo: { game: null, bots: 4, timer: null, revealed: [], liftTimers: [] },
  ui: { sel: null, selKey: null, dudoArm: 0, reveal: null, revealKey: null, bidAt: 0, bidKey: null, turnSeen: null, view: null, roundAt: 0 },
};

const app = document.getElementById("app"), top = document.getElementById("top");
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function toast(msg, info = false) {
  const t = $("#toast"); t.textContent = msg; t.className = info ? "info" : ""; t.style.display = "block";
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.style.display = "none"), 3200);
}

// ---------------------------------------------------------------- words
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const FACE_ONE = { 1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six" };
const FACE_MANY = { 1: "ones", 2: "twos", 3: "threes", 4: "fours", 5: "fives", 6: "sixes" };
const word = (n) => WORDS[n] ?? String(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const bidText = (q, f) => `${cap(word(q))} ${q === 1 ? FACE_ONE[f] : FACE_MANY[f]}`;

function toBeat(bid) {
  if (!bid) return "Open with any number of twos to sixes (you can't open on ones)";
  const { qty: q, face: f } = bid, parts = [];
  if (f === 1) { parts.push(`${word(q + 1)} ones`); parts.push(`${word(2 * q + 1)} of any other face`); }
  else {
    parts.push(`${word(q + 1)} of anything`);
    if (f < 6) parts.push(`${word(q)} ${f === 5 ? "sixes" : `${FACE_MANY[f + 1]} or higher`}`);
    parts.push(`${word(Math.ceil(q / 2))} ones`);
  }
  return `To beat it: ${parts.join(" · ")}`;
}

// ---------------------------------------------------------------- art
const PIPS = { 1: [[50,50]], 2: [[28,28],[72,72]], 3: [[28,28],[50,50],[72,72]], 4: [[28,28],[72,28],[28,72],[72,72]],
  5: [[28,28],[72,28],[50,50],[28,72],[72,72]], 6: [[28,26],[72,26],[28,50],[72,50],[28,74],[72,74]] };
const NEUTRAL = "#fbf5e8";
function die(v, size = 40, colour = NEUTRAL, cls = "", wild = false) {
  const ink = contrastInk(colour);
  return `<svg class="die ${cls}" width="${size}" height="${size}" viewBox="0 0 100 100"><rect x="5" y="5" width="90" height="90" rx="20" fill="${colour}" stroke="rgba(0,0,0,.25)" stroke-width="3"/>${PIPS[v].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${v === 1 ? 13 : 9.5}" fill="${ink}"/>`).join("")}${wild ? `<rect x="2" y="2" width="96" height="96" rx="22" fill="none" stroke="#ffd23f" stroke-width="7"/>` : ""}</svg>`;
}
const cup = (c) => `<svg class="cup" viewBox="0 0 46 52"><path d="M5 48 L11 6 Q23 1 35 6 L41 48 Q23 54 5 48 Z" fill="${c}"/>
  <path d="M5 48 L11 6 Q23 1 35 6 L41 48 Q23 54 5 48 Z" fill="url(#cupShade)"/>
  <path d="M8.5 33 Q23 37 37.5 33" stroke="rgba(0,0,0,.28)" stroke-width="4" fill="none"/><path d="M7.5 40 Q23 44 38.5 40" stroke="rgba(255,255,255,.35)" stroke-width="2" fill="none"/>
  <ellipse cx="23" cy="6" rx="12" ry="3" fill="rgba(0,0,0,.35)"/></svg>`;
const SVG_DEFS = `<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="cupShade" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs></svg>`;
const faceHTML = (p, mood = "", cls = "") => `<div class="face ${cls}" style="--c:${p.colour}">${animalSVG(p.animal, mood)}</div>`;

// ---------------------------------------------------------------- sound (quiet, mutable)
let actx;
function beep(notes) {
  if (S.muted) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    let t = actx.currentTime;
    for (const [freq, dur, type = "sine"] of notes) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.02); t += dur * 0.8;
    }
  } catch {}
}
const SFX = {
  turn: () => beep([[660, 0.12], [880, 0.18]]), bid: () => beep([[520, 0.06, "triangle"]]),
  dudo: () => beep([[160, 0.25, "square"], [120, 0.3, "square"]]), lift: () => beep([[300 + Math.random() * 120, 0.06, "triangle"]]),
  good: () => beep([[523, 0.1], [659, 0.1], [784, 0.2]]), bad: () => beep([[392, 0.15], [311, 0.3]]),
};

// ---------------------------------------------------------------- view helpers
const V = () => S.v;
const me = () => S.v?.players.find((p) => p.id === S.v.meId);
const pById = (id) => S.v?.players.find((p) => p.id === id);
const nm = (id) => (id === S.v?.meId ? "You" : esc(pById(id)?.name ?? "Someone"));
const colourOf = (id) => pById(id)?.colour ?? "#888";
const amIn = () => (me()?.diceCount ?? 0) > 0;
const matches = (d, res) => d === res.face || (res.face !== 1 && d === 1);

function setView(v) {
  const prev = S.v; S.v = v;
  const hk = v.bid ? `${v.round}-${v.bid.qty}-${v.bid.face}-${v.bid.by}` : null;
  if (hk && hk !== S.ui.bidKey) { S.ui.bidKey = hk; S.ui.bidAt = Date.now(); if (prev && v.bid.by !== v.meId) SFX.bid(); }
  const r = v.lastResult, rk = r ? `${v.round}-${r.caller}-${r.qty}-${r.face}-${r.actual}` : null;
  if (r && (v.status === "reveal" || v.status === "finished") && rk !== S.ui.revealKey) startReveal(rk, r);
  const myTurn = v.status === "bidding" && v.turnId === v.meId;
  if (myTurn && S.ui.turnSeen !== `${v.round}-${v.history.length}`) { S.ui.turnSeen = `${v.round}-${v.history.length}`; if (prev) SFX.turn(); }
  document.title = myTurn ? "● Your turn – Perudo" : "Perudo";
  render();
  if (S.mode === "demo") demoTick();
}

// ---------------------------------------------------------------- reveal: each player lifts their own cup
const T_CALL = 1100, T_VERDICT = 2400;
function startReveal(key, res) {
  S.ui.revealKey = key; S.ui.reveal = { res, start: Date.now(), verdictAt: null, sig: "" };
  SFX.dudo();
  if (S.mode === "demo") demoScheduleLifts(res);
  clearInterval(S.ui.revealTimer);
  S.ui.revealTimer = setInterval(() => {
    const st = revealState(); if (!st) return clearInterval(S.ui.revealTimer);
    const sig = `${st.stage}-${st.lifted.length}`;
    if (sig !== S.ui.reveal.sig) {
      const prevLifted = +(S.ui.reveal.sig.split("-")[1] || 0);
      if (st.lifted.length > prevLifted) SFX.lift();
      if (st.stage === "verdict" && !S.ui.reveal.sounded) {
        S.ui.reveal.sounded = true; res.loser === S.v?.meId ? SFX.bad() : SFX.good();
        if (S.mode === "demo") demoEmotes(res);
      }
      S.ui.reveal.sig = sig; render();
    }
    if (st.stage === "done") { clearInterval(S.ui.revealTimer); render(); if (S.mode === "demo") demoTick(); else onlineAutoNext(); }
  }, 80);
}
function revealState() {
  const R = S.ui.reveal; if (!R || !S.v) return null;
  const ids = R.res.players.map((p) => p.id), lifted = ids.filter((id) => (S.v.revealed || []).includes(id));
  const t = Date.now() - R.start;
  if (t < T_CALL) return { stage: "call", lifted: [], t };
  if (lifted.length < ids.length) return { stage: "open", lifted, t };
  if (!R.verdictAt) R.verdictAt = Date.now();
  return { stage: Date.now() - R.verdictAt < T_VERDICT ? "verdict" : "done", lifted, t };
}

// ---------------------------------------------------------------- layout: fixed seat angles per player count (you at the bottom)
const ANGLES = { 1: [90], 2: [90, 270], 3: [90, 210, 330], 4: [90, 180, 270, 0], 5: [90, 158, 230, 310, 22], 6: [90, 150, 210, 270, 330, 30],
  7: [90, 142, 192, 245, 295, 348, 38], 8: [90, 135, 180, 225, 270, 315, 0, 45] };
function seatLayout() {
  const v = V(), sorted = [...v.players].sort((a, b) => a.seat - b.seat);
  let start = sorted.findIndex((p) => p.id === v.meId); if (start < 0) start = 0;
  const n = sorted.length, angles = ANGLES[n] || Array.from({ length: n }, (_, k) => 90 + (k * 360) / n);
  const at = (deg, rx, ry) => { const a = (deg * Math.PI) / 180; return [50 + rx * Math.cos(a), 50 + ry * Math.sin(a)]; };
  return sorted.map((p, i) => {
    const deg = angles[(i - start + n) % n];
    const [x, y] = at(deg, 45, 39), [bx, by] = at(deg, 32, 26), [cx, cy] = at(deg, 21, 14), [dx, dy] = at(deg, 31, 21);
    return { p, x, y, bx, by, cx, cy, dx, dy };
  });
}

// ---------------------------------------------------------------- render
function render() {
  renderTop();
  if (!S.mode) { S.ui.view = "home"; return renderHome(); }
  const v = V();
  if (!v) { app.innerHTML = `<div class="home"><p class="muted">Loading…</p></div>`; return; }
  if (S.mode === "online" && !me() && (v.status === "lobby" || v.status === "finished")) {
    if (S.ui.view === "join") return;
    S.ui.view = "join"; return renderJoin();
  }
  S.ui.view = "game"; renderGame();
}

function renderTop() {
  let right = "";
  if (S.mode === "online" && S.code) right = `<span class="chip">Room <b>${S.code}</b></span>
    <span class="chip" title="${S.online.live ? "Live updates connected" : "Live connection blocked, refreshing every few seconds"}">${S.online.live ? "● Live" : "○ Polling"}</span>
    <button class="iconbtn" data-act="copy">Copy invite link</button>`;
  if (S.mode === "demo") right = `<span class="chip">Practice game</span>`;
  if (S.mode) right += `<button class="iconbtn ghost" data-act="sound">${S.muted ? "🔇 Sound off" : "🔊 Sound on"}</button><button class="iconbtn ghost" data-act="leave">Leave</button>`;
  top.innerHTML = `<div class="logo"><span class="band"></span>Perudo</div><div class="row">${right}</div>`;
}

function rulesBlock() {
  return `<details class="panel"><summary>How to play</summary><ul>
    <li>Everyone shakes five dice under their cup and keeps them secret.</li>
    <li>Take turns to bid how many of one face are on the <b>whole table</b>, counting everyone's dice, e.g. "five fours". Ones are wild and count as any face.</li>
    <li>Each bid must beat the last: more dice of any face, or the same number of a higher face.</li>
    <li>Switching to ones: you can halve the number (rounded up). Coming back off ones: double it and add one. You can't open on ones.</li>
    <li>Think the last bid is too high? Call <b>Dudo!</b> Everyone lifts their cup in turn and the dice are counted. If there are fewer than the bid, the bidder loses a die. If not, you do.</li>
    <li>Whoever loses a die starts the next round. Lose all five and you're out. Last one standing wins.</li></ul></details>`;
}

function pickerHTML(compact = false) {
  const L = S.look;
  return `<div class="preview">${faceHTML(L, "happy")}<input type="text" id="nm" maxlength="20" value="${esc(S.name)}" placeholder="Your name" style="text-align:center"></div>
    <div><label>Choose your character</label>
      <div class="animals" ${compact ? 'style="grid-template-columns:repeat(4,1fr)"' : ""}>${ANIMAL_IDS.map((id) => `<button class="animalbtn ${L.animal === id ? "sel" : ""}" data-animal="${id}">${faceHTML({ animal: id, colour: L.colour })}<span>${ANIMALS[id].name}</span></button>`).join("")}</div>
      <label style="margin-top:16px">Your colour — your cup and dice will be this colour</label>
      <div class="swatches">${COLOURS.map((c) => `<button class="swatch ${L.colour === c.id ? "sel" : ""}" data-colour="${c.id}" title="${c.name}" style="background:${c.id}"></button>`).join("")}</div></div>`;
}

function renderHome() {
  app.innerHTML = `${SVG_DEFS}<div class="home">
    <div class="hero"><h1>Perudo</h1><p class="muted">The bluffing dice game, for playing on a Teams call.</p></div>
    <div class="card picker">${pickerHTML()}</div>
    <div class="cards">
      <div class="card stack"><h2>Join a game</h2>
        <div><label>Room code</label><input type="text" id="code" class="code-input" maxlength="4" placeholder="ABCD" value="${esc(S.code ?? "")}"></div>
        <button class="primary big" data-act="join" style="width:100%">Join</button></div>
      <div class="card stack"><h2>Host a game</h2>
        <p class="muted" style="margin:0">Create a room, then paste the invite link in the Teams chat. Nobody needs an account.</p>
        <button class="gold big" data-act="create" style="width:100%">Create room</button></div>
      <div class="card stack"><h2>Practise with AI</h2>
        <p class="muted" style="margin:0">Play against computer animals to try it out.</p>
        <div class="row" style="justify-content:space-between"><span>Opponents</span>
          <span class="stepper"><button data-act="bots-">−</button><span class="n">${S.demo.bots}</span><button data-act="bots+">+</button></span></div>
        <button class="go big" data-act="demo" style="width:100%">Start practice game</button></div>
    </div><div style="margin-top:16px">${rulesBlock()}</div></div>`;
  $("#nm").oninput = (e) => { S.name = e.target.value; store.set("perudo_name2", S.name.trim()); };
}

function renderJoin() {
  app.innerHTML = `${SVG_DEFS}<div class="home"><div class="card stack" style="max-width:780px;margin:20px auto">
    <h2>Join room ${S.code}</h2><div class="picker" style="margin:0">${pickerHTML(true)}</div>
    <button class="primary big" data-act="join-room" style="width:100%">Take a seat</button></div></div>`;
  $("#nm").oninput = (e) => { S.name = e.target.value; store.set("perudo_name2", S.name.trim()); };
}

// ---- table pieces
function seatHTML(s, st) {
  const v = V(), p = s.p, res = S.ui.reveal?.res;
  const inReveal = !!st && res?.players.some((x) => x.id === p.id);
  const out = v.status !== "lobby" && p.diceCount === 0 && !inReveal;
  const turn = v.status === "bidding" && v.turnId === p.id;
  let mood = "";
  if (st && (st.stage === "verdict" || st.stage === "done") && res) mood = res.loser === p.id ? "sad" : (res.caller === p.id || res.bidder === p.id) ? "happy" : "";
  if (v.status === "finished" && (!st || st.stage === "done")) mood = v.winnerId === p.id ? "happy" : "sad";
  let count = p.diceCount, losing = false;
  if (st && res?.loser === p.id) { count = p.diceCount + 1; losing = st.stage === "verdict" || st.stage === "done"; }
  const pips = v.status === "lobby" ? "" : `<div class="cnt">${Array.from({ length: 5 }, (_, i) => `<i class="${i >= count ? "gone" : losing && i === count - 1 ? "losing" : ""}"></i>`).join("")}</div>`;
  const sub = turn && p.id !== v.meId ? `<div class="sub"><span class="thinking" style="--c:${p.colour}"><i></i><i></i><i></i></span></div>`
    : v.status === "lobby" && p.id === v.hostId ? `<div class="sub">Host</div>` : "";
  return `<div class="seat ${turn ? "turn" : ""} ${out ? "out" : ""} ${p.id === v.meId ? "me" : ""}" style="left:${s.x}%;top:${s.y}%;--c:${p.colour}">
    <div class="ring">${faceHTML(p, mood)}${out ? `<span class="badge">OUT</span>` : ""}${st && res?.caller === p.id ? `<span class="badge dudo">DUDO!</span>` : st && res?.bidder === p.id ? `<span class="badge bid">BID</span>` : ""}</div>
    <div class="plate"><div class="nm">${p.id === v.meId ? "You" : esc(p.name)}</div>${pips}${sub}</div></div>`;
}

function bubbleHTML(s, st) {
  const v = V(), p = s.p, res = S.ui.reveal?.res;
  const pos = `left:${s.bx}%;top:${s.by}%;--c:${p.colour}`;
  if (st && res) return "";
  if (v.status !== "bidding") return "";
  const mine = [...v.history].reverse().find((h) => h.by === p.id); if (!mine) return "";
  const current = v.bid && v.bid.by === p.id && v.bid.qty === mine.qty && v.bid.face === mine.face;
  const fresh = current && Date.now() - S.ui.bidAt < 450;
  return `<div class="bubble ${current ? "" : "old"} ${fresh ? "fresh" : ""}" style="${pos}">${bidText(mine.qty, mine.face)} ${die(mine.face, 20)}</div>`;
}

function cupHTML(s, st) {
  const v = V(), p = s.p, res = S.ui.reveal?.res;
  if (v.status === "lobby") return "";
  const pos = `left:${s.cx}%;top:${s.cy}%`;
  if (st && res) {
    const rp = res.players.find((x) => x.id === p.id); if (!rp) return "";
    const lifted = st.lifted.includes(p.id), R = S.ui.reveal;
    R.liftedAt = R.liftedAt || {}; if (lifted && !R.liftedAt[p.id]) R.liftedAt[p.id] = Date.now();
    const anim = lifted && Date.now() - R.liftedAt[p.id] < 450;
    const dice = lifted ? `<div class="revealdice ${anim ? "anim" : ""}" style="left:${s.dx}%;top:${s.dy}%">${rp.dice.map((d) => die(d, 24, p.colour, matches(d, res) ? "hit" : "miss")).join("")}</div>` : "";
    return `<div class="cupspot ${lifted ? "lifted" : st.stage === "open" ? "waiting" : ""}" style="${pos}">${cup(p.colour)}</div>${dice}`;
  }
  if (p.diceCount === 0 || v.status === "finished") return "";
  const shake = v.status === "bidding" && v.history.length === 0 && Date.now() - S.ui.roundAt < 700;
  return `<div class="cupspot ${shake ? "shake" : ""}" style="${pos}">${cup(p.colour)}</div>`;
}

function centreHTML(st) {
  const v = V();
  if (v.status === "lobby") {
    const isHost = v.hostId === v.meId;
    return `<div class="center"><div class="label">Room code</div><div class="lobbycode">${S.code}</div>
      <p class="by" style="margin:8px 0 12px">${v.players.length} at the table · share the invite link in the Teams chat</p>
      ${isHost ? `<button class="go big" data-act="start" ${v.players.length < 2 ? "disabled" : ""}>Start game</button>` : `<p class="by">Waiting for ${nm(v.hostId)} to start…</p>`}</div>`;
  }
  if (st) {
    const res = S.ui.reveal.res;
    const counted = res.players.filter((p) => st.lifted.includes(p.id)).reduce((a, p) => a + p.dice.filter((d) => matches(d, res)).length, 0);
    const verdict = st.stage === "verdict" || st.stage === "done", bidTrue = res.actual >= res.qty;
    const label = `Counting ${FACE_MANY[res.face]}${res.face !== 1 ? " · ones are wild" : ""}`;
    const whose = res.bidder === v.meId ? "your" : `${nm(res.bidder)}'s`;
    let line = `${nm(res.caller)} called Dudo on ${whose} bid`;
    if (st.stage === "open") line = `${res.players.length - st.lifted.length} cup${res.players.length - st.lifted.length === 1 ? "" : "s"} still down`;
    const loses = res.loser === v.meId ? "You lose" : `<b>${nm(res.loser)}</b> loses`;
    if (verdict) line = bidTrue ? `The bid was good. ${loses} a die.` : `Not enough! ${loses} a die.`;
    const out = verdict && pById(res.loser)?.diceCount === 0 ? `<div class="line" style="color:var(--red)">${res.loser === v.meId ? "You're" : `${nm(res.loser)} is`} out of the game.</div>` : "";
    return `<div class="center"><div class="counter"><div class="label">${label}</div>
      <div><span class="q ${verdict ? (bidTrue ? "ok" : "bad") : ""}">${st.stage === "call" ? "?" : counted}</span> <span class="of">of ${res.qty} needed</span></div>
      <div class="line">${line}</div>${out}</div></div>`;
  }
  if (v.status === "finished") {
    const w = pById(v.winnerId) || { animal: "fox", colour: "#888" };
    return `<div class="center"><div class="winner" style="--c:${w.colour}">${faceHTML(w, "happy")}
      <div class="msg">${v.winnerId === v.meId ? "You win!" : `${nm(v.winnerId)} wins!`}</div>
      ${(S.mode === "demo" || v.hostId === v.meId) ? `<button class="go big" data-act="again">Play again</button>` : `<span class="by">The host can start another game.</span>`}</div></div>`;
  }
  if (!v.bid) {
    const opener = v.turnId === v.meId ? "Your opening bid" : `${nm(v.turnId)} is opening`;
    return `<div class="center"><div class="label">New round</div><div class="msg">${opener}</div></div>`;
  }
  const fresh = Date.now() - S.ui.bidAt < 350, b = v.bid;
  const dice = b.qty <= 10 ? Array.from({ length: b.qty }, () => die(b.face, b.qty > 6 ? 26 : 32)).join("") : `${die(b.face, 36)}<span class="words" style="font-size:24px">× ${b.qty}</span>`;
  return `<div class="center"><div class="label">Current bid</div>
    <div class="bigbid ${fresh ? "pop" : ""}"><div class="words">${bidText(b.qty, b.face)}</div><div class="dicerow">${dice}</div></div>
    <div class="by" style="margin-top:6px"><i style="background:${colourOf(b.by)}"></i>${nm(b.by)} bid this${b.face !== 1 ? " · ones are wild" : ""}</div></div>`;
}

// ---- your cup + action bar
function myCupHTML() {
  const v = V(), m = me();
  if (!m) return `<div class="mycup" style="--c:#777"><div class="title"><b>Watching</b></div><p class="muted">You're watching this game. You can join the next one from the invite link.</p></div>`;
  const title = `<div class="title">${faceHTML(m)}<div><b>Your dice</b><div class="small muted">Only you can see these</div></div></div>`;
  if (v.status === "lobby") return `<div class="mycup" style="--c:${m.colour}">${title}<p class="muted">Your dice appear here once the game starts.</p></div>`;
  if (!amIn() && v.status === "bidding") {
    return `<div class="mycup" style="--c:${m.colour}"><div class="title">${faceHTML(m, "sad")}<div><b>You're out</b><div class="small muted">You can now see everyone's dice</div></div></div>
      <div class="stack" style="margin-top:10px">${v.players.filter((p) => p.diceCount > 0).map((p) => `<div class="row small"><span style="min-width:80px">${esc(p.name)}</span>${p.dice.map((d) => die(d, 22, p.colour)).join("")}</div>`).join("")}</div></div>`;
  }
  const res = S.ui.reveal?.res, dice = v.status === "bidding" ? m.dice : (res?.players.find((p) => p.id === m.id)?.dice || m.dice);
  if (!dice.length) return `<div class="mycup" style="--c:${m.colour}">${title}<p class="muted">No dice this round.</p></div>`;
  let holding = "";
  if (v.status === "bidding" && S.ui.sel?.face && v.turnId === v.meId) {
    const f = S.ui.sel.face, real = dice.filter((d) => d === f).length, wild = f === 1 ? 0 : dice.filter((d) => d === 1).length;
    holding = `<div class="holding">Of <b>${FACE_MANY[f]}</b> you hold <b>${real}</b>${wild ? ` + <b>${wild}</b> wild one${wild > 1 ? "s" : ""}` : ""} = <b>${real + wild}</b></div>`;
  }
  return `<div class="mycup" style="--c:${m.colour}">${title}<div class="mydice">${dice.map((d) => die(d, 48, m.colour, "", d === 1)).join("")}</div>
    ${dice.includes(1) ? `<div class="small muted" style="margin-top:6px">Gold edge = wild one</div>` : ""}${holding}</div>`;
}

function actionBarHTML(st) {
  const v = V(), m = me(), res = S.ui.reveal?.res;
  if (v.status === "lobby") return `<div class="actionbar"><div class="waitmsg">${v.hostId === v.meId ? "Start when everyone's sat down" : "Waiting for the host to start"}</div></div>`;
  if (st && st.stage !== "done") {
    const mine = res.players.some((p) => p.id === v.meId), liftedMine = st.lifted.includes(v.meId);
    const pending = res.players.filter((p) => !st.lifted.includes(p.id)).map((p) => nm(p.id));
    const hostLift = S.mode === "online" && v.hostId === v.meId && st.stage === "open" && pending.length ? `<button data-act="liftall">Lift everyone's cups</button>` : "";
    if (st.stage === "verdict") return `<div class="actionbar"><div class="waitmsg">${res.loser === v.meId ? "You lose a die" : `${nm(res.loser)} loses a die`}</div></div>`;
    if (mine && !liftedMine) return `<div class="actionbar active"><div><div class="waitmsg">Dudo! Lift your cup when you're ready</div>
      <p class="muted small" style="margin:6px 0 0">Everyone lifts in their own time. The count builds as each cup comes up.</p></div>
      <div class="dudocol"><button class="go liftbtn" data-act="lift" ${st.stage === "call" ? "disabled" : ""}>Lift your cup</button></div></div>`;
    return `<div class="actionbar"><div><div class="waitmsg">Waiting for cups…</div><p class="muted small" style="margin:6px 0 0">Still to lift: ${pending.join(", ") || "nobody"}</p></div><div class="dudocol">${hostLift}</div></div>`;
  }
  if (v.status === "reveal") {
    const starter = v.starterId === v.meId ? "You start" : `${nm(v.starterId)} starts`;
    return `<div class="actionbar"><div class="waitmsg">${starter} the next round</div><div class="dudocol">${m || S.mode === "demo" ? `<button class="go liftbtn" data-act="next">Next round</button>` : ""}</div></div>`;
  }
  if (v.status === "finished") return `<div class="actionbar"><div class="waitmsg">Game over</div></div>`;
  if (!m || !amIn()) return `<div class="actionbar"><div class="waitmsg">${pById(v.turnId) ? `${faceHTML(pById(v.turnId))} ${nm(v.turnId)} is thinking…` : ""}</div></div>`;

  const myTurn = v.turnId === v.meId;
  if (!myTurn) {
    const t = pById(v.turnId);
    return `<div class="actionbar"><div><div class="waitmsg">${t ? faceHTML(t) : ""} Waiting for ${nm(v.turnId)}…</div>
      <p class="tobeat" style="margin:8px 0 0">${v.bid ? `Current bid: <b>${bidText(v.bid.qty, v.bid.face)}</b>` : "Nobody has bid yet this round."}</p></div></div>`;
  }

  // my turn: start from a sensible legal selection
  const key = `${v.round}-${v.history.length}`, unknown = v.totalDice - m.dice.length;
  const legal = (q, f) => !E.bidError(v.bid, q, f, v.totalDice);
  const bestFace = (q) => { let best = null; for (let f = 2; f <= 6; f++) if (legal(q, f)) { const h = E.countFace(m.dice, f); if (!best || h > best.h) best = { f, h }; } if (!best && legal(q, 1)) best = { f: 1 }; return best?.f ?? null; };
  const minAny = Math.min(...[1, 2, 3, 4, 5, 6].map((f) => E.minQtyFor(v.bid, f, v.totalDice) ?? 99));
  if (S.ui.selKey !== key || !S.ui.sel) {
    S.ui.selKey = key; S.ui.dudoArm = 0;
    if (!v.bid) {
      const f = bestFace(1); let q = 1;
      for (let k = 1; k <= Math.ceil(v.totalDice / 3); k++) if (E.bidChance(m.dice, unknown, k, f) >= 0.55) q = k;
      S.ui.sel = { qty: q, face: f };
    } else {
      const q = Math.min(...[2, 3, 4, 5, 6].map((f) => E.minQtyFor(v.bid, f, v.totalDice) ?? 99));
      S.ui.sel = q < 99 ? { qty: q, face: bestFace(q) } : { qty: E.minQtyFor(v.bid, 1, v.totalDice), face: 1 };
    }
  }
  const sel = S.ui.sel, err = sel.face ? E.bidError(v.bid, sel.qty, sel.face, v.totalDice) : "Pick a face";
  const faces = [1, 2, 3, 4, 5, 6].map((f) => `<button class="${sel.face === f ? "sel" : ""}" data-face="${f}" ${legal(sel.qty, f) ? "" : "disabled"}>${die(f, 34)}<span>${FACE_MANY[f]}</span></button>`).join("");
  const quick = [];
  if (v.bid) {
    const { qty: q0, face: f0 } = v.bid;
    if (legal(q0 + 1, f0)) quick.push([q0 + 1, f0]);
    if (f0 !== 1 && f0 < 6) quick.push([q0, f0 + 1]);
    if (f0 !== 1) quick.push([Math.ceil(q0 / 2), 1]);
    else { const bf = bestFace(2 * q0 + 1); if (bf && legal(2 * q0 + 1, bf)) quick.push([2 * q0 + 1, bf]); }
  }
  const odds = S.odds && sel.face && !err ? `Chance it's right: <b>${Math.round(100 * E.bidChance(m.dice, unknown, sel.qty, sel.face))}%</b>` : "";
  const curOdds = S.odds && v.bid ? ` · chance it's right: <b style="font-size:14px">${Math.round(100 * E.bidChance(m.dice, unknown, v.bid.qty, v.bid.face))}%</b>` : "";
  const armed = S.ui.dudoArm > Date.now();
  return `<div class="actionbar active"><div>
      <div class="tobeat">${v.bid ? `Current bid <b>${bidText(v.bid.qty, v.bid.face)}</b> from ${nm(v.bid.by)}${curOdds}<br>${toBeat(v.bid)}` : `<b>Your opening bid</b><br>${toBeat(null)}`}</div>
      <div class="build"><div><label>How many</label><div class="qty"><button data-act="q-" ${sel.qty <= minAny ? "disabled" : ""}>−</button><span class="n">${sel.qty}</span><button data-act="q+" ${sel.qty >= v.totalDice ? "disabled" : ""}>+</button></div></div>
        <div><label>Of which face</label><div class="facepick">${faces}</div></div></div>
      ${quick.length ? `<div class="quick"><span class="small muted" style="align-self:center">Quick picks:</span>${quick.map(([q, f]) => `<button data-quick="${q}-${f}">${bidText(q, f)}</button>`).join("")}</div>` : ""}
      <button class="go bidbtn" data-act="bid" ${err ? "disabled" : ""}>${sel.face ? `Bid ${bidText(sel.qty, sel.face).toLowerCase()}` : "Bid"}</button>
      <div class="why">${err ? esc(err) : odds}</div></div>
    <div class="dudocol"><button class="dudobtn ${armed ? "confirm" : ""}" data-act="dudo" ${v.bid ? "" : "disabled"}>${armed ? "Sure? Tap again" : "Dudo!"}</button>
      <span class="small muted" style="text-align:center">${v.bid ? `Think ${nm(v.bid.by)} is bluffing?` : "Nothing to call yet"}</span></div></div>`;
}

function sideHTML() {
  const v = V(), isHost = S.mode === "online" && v.hostId === v.meId;
  const log = v.history.length && v.status !== "lobby"
    ? v.history.map((h) => `<div class="item" style="--c:${colourOf(h.by)}"><span class="dot"></span>${nm(h.by)}<b>${bidText(h.qty, h.face)}</b></div>`).join("")
    : `<p class="muted small" style="margin:0">${v.status === "lobby" ? "Bids will show here." : "No bids yet this round."}</p>`;
  const lr = v.lastResult;
  const last = lr && v.status === "bidding" ? `<p class="small muted" style="margin:10px 0 0">Last round: ${nm(lr.caller)} called Dudo on ${lr.bidder === v.meId ? "your" : `${nm(lr.bidder)}'s`} ${bidText(lr.qty, lr.face).toLowerCase()}. There ${lr.actual === 1 ? "was" : "were"} ${word(lr.actual)}, so ${lr.loser === v.meId ? "you" : nm(lr.loser)} lost a die.</p>` : "";
  const people = v.players.map((p) => `<div class="item">${faceHTML(p)}${p.id === v.meId ? "You" : esc(p.name)}
    <span class="small muted">${p.isBot ? esc(p.style) : ""}</span>
    ${isHost && p.id !== v.meId && (v.status === "lobby" || p.diceCount > 0) ? `<button class="x" data-kick="${p.id}">Remove</button>` : ""}</div>`).join("");
  return `<div class="side">
    <div class="panel"><h3>This round</h3><div class="log">${log}</div>${last}</div>
    <div class="panel"><h3>React</h3><div class="emotes">${["👏", "😂", "😱", "🤔", "🙈", "🔥"].map((e) => `<button data-emote="${e}">${e}</button>`).join("")}</div></div>
    <div class="panel"><h3>At the table</h3><div class="people">${people}</div>
      <label class="small" style="margin-top:10px;display:flex;gap:8px;align-items:center;text-transform:none;letter-spacing:0;color:var(--ink)"><input type="checkbox" data-act="odds" ${S.odds ? "checked" : ""}> Show odds helper</label></div>
    ${rulesBlock()}</div>`;
}

function renderGame() {
  const v = V(), st = S.ui.reveal ? revealState() : null;
  const revealSt = st && (v.status === "reveal" || (v.status === "finished" && st.stage !== "done")) ? st : null;
  const seats = seatLayout(), openDetails = [...document.querySelectorAll("details")].map((d) => d.open);
  app.innerHTML = `${SVG_DEFS}<div class="game"><div>
      <div class="tablewrap ${v.status === "bidding" ? "table-dim" : ""}" id="table"><div class="felt"></div><div class="lamp"></div>
        ${seats.map((s) => cupHTML(s, revealSt)).join("")}${centreHTML(revealSt)}
        ${seats.map((s) => bubbleHTML(s, revealSt)).join("")}${seats.map((s) => seatHTML(s, revealSt)).join("")}</div>
      <div class="hero-zone">${myCupHTML()}${actionBarHTML(revealSt)}</div></div>${sideHTML()}</div>`;
  document.querySelectorAll("details").forEach((d, i) => { if (openDetails[i]) d.open = true; });
}

// ---------------------------------------------------------------- emotes
function showEmote(id, e) {
  const s = seatLayout().find((x) => x.p.id === id), t = $("#table"); if (!s || !t) return;
  const el = document.createElement("div"); el.className = "emote"; el.textContent = e;
  el.style.left = s.x + "%"; el.style.top = s.y - 8 + "%"; t.appendChild(el); setTimeout(() => el.remove(), 2300);
}
function sendEmote(e) {
  showEmote(S.v.meId, e);
  if (S.mode === "online" && S.online.channel) S.online.channel.send({ type: "broadcast", event: "emote", payload: { id: S.v.meId, e } });
}

// ---------------------------------------------------------------- actions
const act = {
  bid: (q, f) => S.mode === "demo" ? demoAct(() => E.applyBid(S.demo.game, "me", q, f)) : rpc("place_bid", { p_qty: q, p_face: f }),
  dudo: () => S.mode === "demo" ? demoAct(() => E.applyDudo(S.demo.game, "me")) : rpc("call_dudo", {}),
  lift: () => S.mode === "demo" ? demoLift("me") : rpc("reveal_cup", {}),
  liftAll: () => rpc("reveal_all", {}),
  next: () => S.mode === "demo" ? demoNext() : rpc("next_round", {}),
  again: () => S.mode === "demo" ? startDemo() : rpc("start_game", {}),
  start: () => rpc("start_game", {}),
};

document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("button, input[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act, v = S.v;
  if (b.dataset.animal) { S.look.animal = b.dataset.animal; store.set("perudo_look", S.look); S.ui.view = null; return render(); }
  if (b.dataset.colour) { S.look.colour = b.dataset.colour; store.set("perudo_look", S.look); S.ui.view = null; return render(); }
  if (b.dataset.face) { S.ui.sel.face = +b.dataset.face; S.ui.dudoArm = 0; return render(); }
  if (b.dataset.quick) { const [q, f] = b.dataset.quick.split("-").map(Number); S.ui.sel = { qty: q, face: f }; return render(); }
  if (b.dataset.emote) return sendEmote(b.dataset.emote);
  if (b.dataset.kick) { const p = pById(b.dataset.kick); if (confirm(`Remove ${p.name} from the game?`)) rpc("remove_player", { p_target: p.id }); return; }
  const fixFace = () => { // keep the chosen face legal when the number changes
    const s = S.ui.sel; if (s.face && !E.bidError(v.bid, s.qty, s.face, v.totalDice)) return;
    for (const f of [s.face, 2, 3, 4, 5, 6, 1]) if (f && !E.bidError(v.bid, s.qty, f, v.totalDice)) { s.face = f; return; }
  };
  switch (a) {
    case "q-": S.ui.sel.qty--; fixFace(); return render();
    case "q+": S.ui.sel.qty++; fixFace(); return render();
    case "bid": SFX.bid(); return act.bid(S.ui.sel.qty, S.ui.sel.face);
    case "dudo":
      if (S.ui.dudoArm > Date.now()) { S.ui.dudoArm = 0; return act.dudo(); }
      S.ui.dudoArm = Date.now() + 3000; render(); return;
    case "lift": return act.lift();
    case "liftall": return act.liftAll();
    case "next": return act.next();
    case "again": return act.again();
    case "start": return act.start();
    case "sound": S.muted = !S.muted; store.set("perudo_muted", S.muted); return renderTop();
    case "odds": S.odds = b.checked; store.set("perudo_odds", S.odds); return render();
    case "copy": return navigator.clipboard.writeText(location.origin + location.pathname + "?room=" + S.code).then(() => toast("Invite link copied – paste it in the Teams chat", true));
    case "leave": return leave();
    case "bots-": S.demo.bots = Math.max(1, S.demo.bots - 1); return render();
    case "bots+": S.demo.bots = Math.min(7, S.demo.bots + 1); return render();
    case "demo": if (!needName()) return; return startDemo();
    case "create": {
      if (!needName()) return;
      const { data, error } = await sb.rpc("create_room", { p_client: S.client, p_name: S.name.trim(), p_calza: false, p_palifico: false });
      if (error) return toast(error.message);
      await sb.rpc("set_look", { p_code: data, p_client: S.client, p_animal: S.look.animal, p_colour: S.look.colour });
      return enterOnline(data);
    }
    case "join": {
      if (!needName()) return;
      const c = $("#code").value.trim().toUpperCase(); if (c.length !== 4) return toast("Room codes are 4 letters");
      const { error } = await sb.rpc("join_room", { p_code: c, p_client: S.client, p_name: S.name.trim() });
      if (error) return toast(error.message);
      await sb.rpc("set_look", { p_code: c, p_client: S.client, p_animal: S.look.animal, p_colour: S.look.colour });
      return enterOnline(c);
    }
    case "join-room": {
      if (!needName()) return;
      const { error } = await sb.rpc("join_room", { p_code: S.code, p_client: S.client, p_name: S.name.trim() });
      if (error) return toast(error.message);
      await sb.rpc("set_look", { p_code: S.code, p_client: S.client, p_animal: S.look.animal, p_colour: S.look.colour });
      S.ui.view = null; S.online.sig = null; return refresh();
    }
  }
});
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "code") document.querySelector('[data-act="join"]')?.click(); });
setInterval(() => { if (S.ui.dudoArm && S.ui.dudoArm < Date.now()) { S.ui.dudoArm = 0; render(); } }, 400);
function needName() { if (!S.name.trim()) { toast("Enter your name first"); $("#nm")?.focus(); return false; } return true; }

function leave() {
  clearTimeout(S.demo.timer); S.demo.liftTimers.forEach(clearTimeout); clearInterval(S.ui.revealTimer);
  if (S.online.channel) sb.removeChannel(S.online.channel);
  S.mode = null; S.v = null; S.code = null; S.online = { sig: null, channel: null, live: false };
  S.ui = { ...S.ui, reveal: null, revealKey: null, bidKey: null, selKey: null, view: null };
  document.title = "Perudo"; history.replaceState(null, "", location.pathname); render();
}

// ---------------------------------------------------------------- practice mode (all in the browser)
const ROSTER = [
  { name: "Abuela", style: "Cautious", p: E.PERSONALITIES.cautious }, { name: "Capitán", style: "Bold", p: E.PERSONALITIES.bold },
  { name: "La Zorra", style: "Shrewd", p: E.PERSONALITIES.shrewd }, { name: "Pablo", style: "Steady", p: E.PERSONALITIES.steady },
  { name: "Rosa", style: "Bold", p: E.PERSONALITIES.bold }, { name: "Don Miguel", style: "Cautious", p: E.PERSONALITIES.cautious },
  { name: "Lucía", style: "Shrewd", p: E.PERSONALITIES.shrewd },
];
function startDemo() {
  clearTimeout(S.demo.timer); S.demo.liftTimers.forEach(clearTimeout);
  const bots = [...ROSTER].sort(() => Math.random() - 0.5).slice(0, S.demo.bots);
  const animals = ANIMAL_IDS.filter((a) => a !== S.look.animal).sort(() => Math.random() - 0.5);
  const colours = COLOURS.map((c) => c.id).filter((c) => c !== S.look.colour).sort(() => Math.random() - 0.5);
  const players = [{ id: "me", name: S.name.trim() || "You", animal: S.look.animal, colour: S.look.colour },
    ...bots.map((b, i) => ({ id: "b" + i, name: b.name, bot: b.p, style: b.style, animal: animals[i % animals.length], colour: colours[i % colours.length] }))];
  S.mode = "demo"; S.demo.game = E.createLocalGame(players); S.demo.revealed = [];
  S.ui = { ...S.ui, reveal: null, revealKey: null, bidKey: null, selKey: null, roundAt: Date.now() };
  history.replaceState(null, "", location.pathname); publishDemo();
}
function publishDemo() {
  const g = S.demo.game, iAmOut = g.players.find((p) => p.id === "me").diceCount === 0;
  setView({
    status: g.status, round: g.round, hostId: "me", meId: "me", turnId: g.turnId, starterId: g.starterId,
    bid: g.bid, history: g.history.map((h) => ({ ...h })), lastResult: g.lastResult, winnerId: g.winnerId,
    totalDice: E.totalDiceOf(g), revealed: [...S.demo.revealed],
    players: g.players.map((p) => ({ id: p.id, name: p.name, seat: p.seat, diceCount: p.diceCount, isBot: !!p.bot, style: p.style,
      animal: p.animal, colour: p.colour, dice: p.id === "me" || iAmOut ? [...p.dice] : [] })),
  });
}
function demoAct(fn) { try { fn(); } catch (e) { return toast(e.message); } S.demo.revealed = []; publishDemo(); }
function demoLift(id) { if (!S.demo.revealed.includes(id)) { S.demo.revealed.push(id); publishDemo(); } }
function demoScheduleLifts(res) {
  S.demo.liftTimers.forEach(clearTimeout); S.demo.liftTimers = [];
  const ids = res.players.map((p) => p.id), i0 = Math.max(0, ids.indexOf(res.caller));
  const order = [...ids.slice(i0), ...ids.slice(0, i0)].filter((id) => id !== "me");
  let t = T_CALL + 500;
  for (const id of order) { t += 700 + Math.random() * 900; S.demo.liftTimers.push(setTimeout(() => demoLift(id), t)); }
}
function demoNext() { const g = S.demo.game; if (g.status !== "reveal") return; S.ui.reveal = null; S.demo.revealed = []; E.startRound(g); S.ui.roundAt = Date.now(); publishDemo(); }
function demoTick() {
  const g = S.demo.game; if (!g || S.mode !== "demo") return;
  clearTimeout(S.demo.timer);
  if (g.status === "reveal") {
    const st = S.ui.reveal ? revealState() : null;
    if (st?.stage === "done" && g.players.find((p) => p.id === "me").diceCount === 0) S.demo.timer = setTimeout(demoNext, 1800);
    return;
  }
  if (g.status !== "bidding") return;
  const bot = g.players.find((p) => p.id === g.turnId); if (!bot?.bot) return;
  const [lo, hi] = bot.bot.think; let wait = lo + Math.random() * (hi - lo); if (g.history.length === 0) wait += 600;
  S.demo.timer = setTimeout(() => {
    if (S.mode !== "demo" || S.demo.game !== g || g.turnId !== bot.id) return;
    const mv = E.botMove({ myDice: bot.dice, totalDice: E.totalDiceOf(g), bid: g.bid, history: g.history, me: bot.id }, bot.bot);
    try { mv.type === "dudo" ? E.applyDudo(g, bot.id) : E.applyBid(g, bot.id, mv.qty, mv.face); } catch { E.applyDudo(g, bot.id); }
    S.demo.revealed = []; publishDemo();
  }, wait);
}
function demoEmotes(res) {
  const g = S.demo.game, loser = g.players.find((p) => p.id === res.loser), winner = g.players.find((p) => p.id === (res.loser === res.caller ? res.bidder : res.caller));
  if (loser?.bot && Math.random() < 0.6) setTimeout(() => showEmote(loser.id, ["😱", "🙈", "🤔"][Math.floor(Math.random() * 3)]), 300);
  if (winner?.bot && Math.random() < 0.6) setTimeout(() => showEmote(winner.id, ["😂", "🔥", "👏"][Math.floor(Math.random() * 3)]), 700);
}

// ---------------------------------------------------------------- online mode (Supabase)
async function rpc(fn, args) {
  const { error } = await sb.rpc(fn, { p_code: S.code, p_client: S.client, ...args });
  if (error) { toast(error.message); return; }
  await refresh();
}
async function refresh() {
  if (S.mode !== "online" || !S.code) return;
  const [r, p, b] = await Promise.all([
    sb.from("rooms").select("*").eq("code", S.code).maybeSingle(),
    sb.from("players").select("*").eq("room_code", S.code).order("joined_at"),
    sb.from("bids").select("*").eq("room_code", S.code).order("id"),
  ]);
  if (r.error || p.error || b.error) return;
  if (!r.data) { toast("That room doesn't exist"); return leave(); }
  const sig = JSON.stringify([r.data, p.data, b.data]); if (sig === S.online.sig) return; S.online.sig = sig;
  const room = r.data, mine = p.data.find((x) => x.id === S.client), iAmOut = mine && mine.dice_count === 0 && room.status === "bidding";
  if (room.status === "bidding" && room.round !== S.ui.lastRound) { S.ui.lastRound = room.round; S.ui.roundAt = Date.now(); }
  const lr = room.last_result;
  setView({
    status: room.status, round: room.round, hostId: room.host_id, meId: S.client, turnId: room.turn_id, starterId: room.starter_id,
    bid: room.bid_qty ? { qty: room.bid_qty, face: room.bid_face, by: room.bid_by } : null,
    history: b.data.filter((x) => x.round === room.round).map((x) => ({ qty: x.qty, face: x.face, by: x.player_id })),
    lastResult: lr ? { caller: lr.caller, bidder: lr.bidder, qty: lr.qty, face: lr.face, actual: lr.actual, loser: lr.loser,
      players: (lr.players || []).map((x) => ({ ...x, dice: [...x.dice].sort((a, c) => a - c) })) } : null,
    winnerId: room.winner_id, revealed: room.revealed || [],
    totalDice: p.data.reduce((a, x) => a + x.dice_count, 0),
    players: p.data.map((x, i) => ({ id: x.id, name: x.name, seat: room.status === "lobby" ? i : x.seat, diceCount: x.dice_count,
      animal: x.animal, colour: x.colour, dice: x.id === S.client || iAmOut ? [...x.dice].sort((a, c) => a - c) : [] })),
  });
}
let refreshT; const soon = () => { clearTimeout(refreshT); refreshT = setTimeout(refresh, 80); };
function enterOnline(code) {
  S.mode = "online"; S.code = code.toUpperCase(); S.online.sig = null;
  S.ui = { ...S.ui, reveal: null, revealKey: null, bidKey: null, selKey: null, view: null };
  history.replaceState(null, "", "?room=" + S.code);
  if (S.online.channel) sb.removeChannel(S.online.channel);
  S.online.channel = sb.channel("room-" + S.code, { config: { broadcast: { self: false } } })
    .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `code=eq.${S.code}` }, soon)
    .on("postgres_changes", { event: "*", schema: "public", table: "players", filter: `room_code=eq.${S.code}` }, soon)
    .on("postgres_changes", { event: "*", schema: "public", table: "bids", filter: `room_code=eq.${S.code}` }, soon)
    .on("broadcast", { event: "emote" }, ({ payload }) => showEmote(payload.id, payload.e))
    .subscribe((status) => { S.online.live = status === "SUBSCRIBED"; renderTop(); });
  refresh();
}
function onlineAutoNext() {
  const v = S.v; if (S.mode !== "online" || v?.status !== "reveal" || v.hostId !== v.meId) return;
  const round = v.round; setTimeout(() => { if (S.v?.status === "reveal" && S.v.round === round) rpc("next_round", {}); }, 8000);
}
setInterval(() => { if (S.mode === "online" && (!S.online.live || document.visibilityState === "visible")) refresh(); }, 4000);

// ---------------------------------------------------------------- start
if (S.code) {
  if (S.name.trim()) {
    const { error } = await sb.rpc("join_room", { p_code: S.code, p_client: S.client, p_name: S.name.trim() });
    if (!error) await sb.rpc("set_look", { p_code: S.code, p_client: S.client, p_animal: S.look.animal, p_colour: S.look.colour });
    else if (!/already started/.test(error.message)) toast(error.message);
  }
  enterOnline(S.code);
} else render();
