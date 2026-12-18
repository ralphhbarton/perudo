import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import * as E from "./engine.js";

const sb = createClient("https://rmcenucagotojuqxwubz.supabase.co", "sb_publishable_Zx0i6vF6YkRfl-HB6JTrnw_Pn3tYo9I");
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const S = {
  client: store.get("perudo_client2", null) || (() => { const id = crypto.randomUUID(); store.set("perudo_client2", id); return id; })(),
  name: store.get("perudo_name2", ""),
  muted: store.get("perudo_muted", false),
  odds: store.get("perudo_odds", false),
  mode: null,            // 'online' | 'demo'
  code: new URLSearchParams(location.search).get("room")?.toUpperCase() || null,
  v: null,               // normalised game view (same shape in both modes)
  online: { sig: null, channel: null, live: false, rows: null },
  demo: { game: null, bots: 3, timer: null },
  ui: { sel: null, selKey: null, dudoArm: 0, reveal: null, revealKey: null, bidAt: 0, bidKey: null, histLen: 0, turnSeen: null, view: null },
};

const app = document.getElementById("app");
const top = document.getElementById("top");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (s) => document.querySelector(s);
function toast(msg, info = false) {
  const t = $("#toast"); t.textContent = msg; t.className = info ? "info" : ""; t.style.display = "block";
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.style.display = "none"), 3200);
}

// ---------------------------------------------------------------- art
const PIPS = { 1: [[50,50]], 2: [[28,28],[72,72]], 3: [[28,28],[50,50],[72,72]], 4: [[28,28],[72,28],[28,72],[72,72]],
  5: [[28,28],[72,28],[50,50],[28,72],[72,72]], 6: [[28,26],[72,26],[28,50],[72,50],[28,74],[72,74]] };
function die(v, size = 40, cls = "") {
  const wild = v === 1 && !/\b(hit|hitwild|plain|miss)\b/.test(cls) ? "wild" : "";
  return `<svg class="die ${wild} ${cls}" width="${size}" height="${size}" viewBox="0 0 100 100"><rect x="4" y="4" width="92" height="92" rx="18"/>${PIPS[v].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${v === 1 ? 13 : 9.5}"/>`).join("")}</svg>`;
}
const BODY = ["#d9643a", "#3aa391", "#e9b24a", "#8a6bbf", "#c94f6d", "#4f86c6", "#8fae4a", "#d98b3a", "#5bb3c4", "#b0694a", "#cf7fb0", "#6c8f86"];
const SKIN = ["#f1c9a5", "#d9a37a", "#b67a52", "#8d5a3b", "#f5d6b8", "#c68b5e"];
const HATS = ["chullo", "bowler", "sombrero", "beanie", "top", "cap", "hair", "chullo2"];
const colourOf = (i) => BODY[i % BODY.length];
function avatar(i, mood = "") {
  const body = colourOf(i), skin = SKIN[(i * 3 + 1) % SKIN.length], hat = HATS[i % HATS.length], hc = BODY[(i + 5) % BODY.length];
  const eyes = mood === "sad"
    ? `<path d="M40 46 q3 -3 6 0 M54 46 q3 -3 6 0" stroke="#2a211b" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
    : mood === "happy" ? `<path d="M40 46 q3 3 6 0 M54 46 q3 3 6 0" stroke="#2a211b" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
    : `<circle cx="43" cy="45" r="2.8" fill="#2a211b"/><circle cx="57" cy="45" r="2.8" fill="#2a211b"/>`;
  const mouth = mood === "sad" ? `<path d="M44 57 q6 -5 12 0" stroke="#2a211b" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
    : mood === "happy" ? `<path d="M42 53 q8 9 16 0 z" fill="#2a211b"/>`
    : `<path d="M44 54 q6 5 12 0" stroke="#2a211b" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  const hats = {
    chullo: `<path d="M29 44 C28 20 72 20 71 44 Z" fill="${hc}"/><path d="M29 41 L27 60 L36 47 Z M71 41 L73 60 L64 47 Z" fill="${hc}"/><path d="M31 36 H69" stroke="#fff" stroke-width="3" stroke-dasharray="4 3" opacity=".7"/><circle cx="50" cy="21" r="5" fill="${body}"/>`,
    chullo2: `<path d="M29 44 C28 20 72 20 71 44 Z" fill="${body}"/><path d="M29 41 L27 60 L36 47 Z M71 41 L73 60 L64 47 Z" fill="${body}"/><path d="M31 34 H69 M31 39 H69" stroke="${hc}" stroke-width="3"/><circle cx="27" cy="62" r="3" fill="${hc}"/><circle cx="73" cy="62" r="3" fill="${hc}"/>`,
    bowler: `<path d="M35 33 C35 15 65 15 65 33 Z" fill="#3b2b22"/><ellipse cx="50" cy="33" rx="22" ry="4.5" fill="#3b2b22"/><path d="M35 30 H65" stroke="${hc}" stroke-width="3"/>`,
    sombrero: `<ellipse cx="50" cy="32" rx="35" ry="6.5" fill="#d8b46a"/><path d="M38 32 C38 13 62 13 62 32 Z" fill="#d8b46a"/><path d="M38 28 H62" stroke="${hc}" stroke-width="4"/>`,
    beanie: `<path d="M30 40 C30 18 70 18 70 40 Z" fill="${hc}"/><rect x="29" y="35" width="42" height="7" rx="3" fill="${hc}" stroke="rgba(0,0,0,.15)"/>`,
    top: `<rect x="37" y="8" width="26" height="24" rx="2" fill="#2a211b"/><ellipse cx="50" cy="32" rx="20" ry="4" fill="#2a211b"/><rect x="37" y="25" width="26" height="4" fill="${hc}"/>`,
    cap: `<path d="M30 38 C30 20 70 20 70 38 Z" fill="${hc}"/><path d="M66 35 Q80 35 84 39 L66 39 Z" fill="${hc}"/><circle cx="50" cy="22" r="2.5" fill="#fff"/>`,
    hair: `<path d="M30 46 C26 22 74 22 70 46 C66 34 56 30 44 33 C38 35 33 39 30 46 Z" fill="#3b2b22"/>`,
  };
  return `<svg viewBox="0 0 100 100"><path d="M16 100 C16 74 31 66 50 66 C69 66 84 74 84 100 Z" fill="${body}"/>
    <path d="M22 84 H78 M20 92 H80" stroke="#fff" stroke-width="3" stroke-dasharray="5 4" opacity=".45"/>
    <circle cx="50" cy="47" r="20" fill="${skin}"/><circle cx="38" cy="52" r="3.5" fill="#e8806a" opacity=".45"/><circle cx="62" cy="52" r="3.5" fill="#e8806a" opacity=".45"/>
    ${eyes}${mouth}${hats[hat]}</svg>`;
}
const CUP = `<svg class="cup" viewBox="0 0 46 52"><path d="M5 48 L11 6 Q23 1 35 6 L41 48 Q23 54 5 48 Z" fill="#7a4a2b"/>
  <path d="M9 30 Q23 34 37 30" stroke="#e9b24a" stroke-width="3" fill="none"/><path d="M8 37 Q23 41 38 37" stroke="#3aa391" stroke-width="3" fill="none"/>
  <path d="M10 14 Q23 18 36 14" stroke="#d9643a" stroke-width="2.5" fill="none"/><ellipse cx="23" cy="6" rx="12" ry="3" fill="#5c3720"/></svg>`;

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const word = (n) => WORDS[n] ?? String(n);
const bidWords = (q, f) => `${word(q)} ${f}${q === 1 ? "" : "s"}`;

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
  turn: () => beep([[660, 0.12], [880, 0.18]]),
  bid: () => beep([[520, 0.06, "triangle"]]),
  dudo: () => beep([[160, 0.25, "square"], [120, 0.3, "square"]]),
  lift: () => beep([[300 + Math.random() * 120, 0.05, "triangle"]]),
  good: () => beep([[523, 0.1], [659, 0.1], [784, 0.2]]),
  bad: () => beep([[392, 0.15], [311, 0.3]]),
};

// ---------------------------------------------------------------- view helpers
const V = () => S.v;
const me = () => S.v?.players.find((p) => p.id === S.v.meId);
const pById = (id) => S.v?.players.find((p) => p.id === id);
const nm = (id) => esc(pById(id)?.name ?? "Someone");
const amIn = () => (me()?.diceCount ?? 0) > 0;

function setView(v) {
  const prev = S.v;
  S.v = v;
  // new bid → remember when it landed so its bubble/centre animates once
  const hk = v.bid ? `${v.round}-${v.bid.qty}-${v.bid.face}-${v.bid.by}` : null;
  if (hk && hk !== S.ui.bidKey) { S.ui.bidKey = hk; S.ui.bidAt = Date.now(); if (prev && v.bid.by !== v.meId) SFX.bid(); }
  // reveal starts when a new result appears
  const r = v.lastResult;
  const rk = r ? `${v.round}-${r.caller}-${r.qty}-${r.face}-${r.actual}` : null;
  if (r && (v.status === "reveal" || v.status === "finished") && rk !== S.ui.revealKey) startReveal(rk, r);
  // turn cues
  const myTurn = v.status === "bidding" && v.turnId === v.meId;
  if (myTurn && S.ui.turnSeen !== `${v.round}-${v.history.length}`) { S.ui.turnSeen = `${v.round}-${v.history.length}`; if (prev) SFX.turn(); }
  document.title = myTurn ? "● Your turn – Perudo" : "Perudo";
  render();
  if (S.mode === "demo") demoTick();
}

// ---------------------------------------------------------------- reveal sequence
const T_CALL = 1000, T_CUP = 380, T_HOLD = 700;
function startReveal(key, res) {
  S.ui.revealKey = key;
  S.ui.reveal = { res, start: Date.now(), step: -1 };
  SFX.dudo();
  clearInterval(S.ui.revealTimer);
  S.ui.revealTimer = setInterval(() => {
    const st = revealState();
    if (!st) return clearInterval(S.ui.revealTimer);
    const key2 = `${st.stage}-${st.lifted}`;
    if (key2 !== S.ui.reveal.step) {
      if (st.stage === "lifting" && st.lifted > 0) SFX.lift();
      if (st.stage === "verdict" && !S.ui.reveal.sounded) {
        S.ui.reveal.sounded = true;
        res.loser === S.v?.meId ? SFX.bad() : SFX.good();
        if (S.mode === "demo") demoEmotes(res);
      }
      S.ui.reveal.step = key2; render();
    }
    if (st.stage === "done") { clearInterval(S.ui.revealTimer); render(); if (S.mode === "demo") demoTick(); else onlineAutoNext(); }
  }, 60);
}
function revealState() {
  const R = S.ui.reveal; if (!R) return null;
  const n = R.res.players.length, t = Date.now() - R.start;
  if (R.skip) return { stage: "done", lifted: n, t };
  if (t < T_CALL) return { stage: "call", lifted: 0, t };
  const lifted = Math.min(n, Math.floor((t - T_CALL) / T_CUP) + 1);
  if (t < T_CALL + n * T_CUP) return { stage: "lifting", lifted, t };
  if (t < T_CALL + n * T_CUP + T_HOLD + 1600) return { stage: "verdict", lifted: n, t };
  return { stage: "done", lifted: n, t };
}
function revealOrder(res) { // lift cups starting from the caller, going round the table
  const ids = res.players.map((p) => p.id); const i = Math.max(0, ids.indexOf(res.caller));
  return [...ids.slice(i), ...ids.slice(0, i)];
}
const matches = (d, res) => d === res.face || (res.face !== 1 && d === 1);

// ---------------------------------------------------------------- layout
function seatLayout() {
  const v = V(); const sorted = [...v.players].sort((a, b) => a.seat - b.seat);
  let start = sorted.findIndex((p) => p.id === v.meId); if (start < 0) start = 0;
  const n = sorted.length;
  return sorted.map((p, i) => {
    const k = (i - start + n) % n, a = ((90 + (k * 360) / n) * Math.PI) / 180;
    return { p, x: 50 + 43 * Math.cos(a), y: 50 + 39 * Math.sin(a), cx: 50 + 25 * Math.cos(a), cy: 50 + 21 * Math.sin(a), upper: Math.sin(a) < -0.25 };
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
  S.ui.view = "game";
  renderGame();
}

function renderTop() {
  let right = "";
  if (S.mode === "online" && S.code) right = `<span class="chip">Room <b>${S.code}</b></span>
      <span class="chip" title="${S.online.live ? "Live updates connected" : "Live connection blocked, refreshing every few seconds"}">${S.online.live ? "● Live" : "○ Polling"}</span>
      <button class="iconbtn" data-act="copy">Copy invite link</button>`;
  if (S.mode === "demo") right = `<span class="chip">Practice game</span>`;
  if (S.mode) right += `<button class="iconbtn ghost" data-act="sound">${S.muted ? "🔇 Sound off" : "🔊 Sound on"}</button>
      <button class="iconbtn ghost" data-act="leave">Leave</button>`;
  top.innerHTML = `<div class="logo"><span class="band"></span>Perudo</div><div class="row">${right}</div>`;
}

function rulesBlock(open = false) {
  return `<details class="panel" ${open ? "open" : ""}><summary>How to play</summary><ul>
    <li>Everyone rolls 5 dice under their cup and keeps them secret.</li>
    <li>On your turn, bid how many of one face are on the <b>whole table</b>, e.g. "five 4s". 1s are wild and count as any face.</li>
    <li>Each bid must beat the last: more dice of any face, or the same number of a higher face.</li>
    <li>Switching to 1s: you can halve the number (rounded up). Switching back off 1s: double it and add one. You can't open on 1s.</li>
    <li>Think the last bid is wrong? Call <b>Dudo!</b> Cups come up and the dice are counted. If the bid was short, the bidder loses a die; if not, you do.</li>
    <li>Whoever loses a die starts the next round. Lose all five and you're out. Last one standing wins.</li></ul></details>`;
}

function renderHome() {
  app.innerHTML = `<div class="home">
    <div class="hero"><h1>Perudo</h1><p class="muted">The bluffing dice game, for playing on a Teams call.</p></div>
    <div class="namebox"><label>Your name</label><input type="text" id="nm" maxlength="20" value="${esc(S.name)}" placeholder="e.g. Ralph"></div>
    <div class="cards">
      <div class="card stack"><h2>Join a game</h2>
        <div><label>Room code</label><input type="text" id="code" class="code-input" maxlength="4" placeholder="ABCD" value="${esc(S.code ?? "")}"></div>
        <button class="primary big" data-act="join" style="width:100%">Join</button></div>
      <div class="card stack"><h2>Host a game</h2>
        <p class="muted" style="margin:0">Create a room, then paste the invite link in the Teams chat. Nobody needs an account.</p>
        <button class="gold big" data-act="create" style="width:100%">Create room</button></div>
      <div class="card stack"><h2>Practise with AI</h2>
        <p class="muted" style="margin:0">Play against computer players to learn the game. Each one has their own style.</p>
        <div class="row" style="justify-content:space-between"><span>Opponents</span>
          <span class="stepper"><button data-act="bots-">−</button><span class="n">${S.demo.bots}</span><button data-act="bots+">+</button></span></div>
        <button class="teal big" data-act="demo" style="width:100%">Start practice game</button></div>
    </div>
    <div style="margin-top:16px">${rulesBlock()}</div></div>`;
  $("#nm").oninput = (e) => { S.name = e.target.value; store.set("perudo_name2", S.name.trim()); };
}

function renderJoin() {
  app.innerHTML = `<div class="home"><div class="card stack" style="max-width:440px;margin:30px auto">
    <h2>Join room ${S.code}</h2>
    <div><label>Your name</label><input type="text" id="nm" maxlength="20" value="${esc(S.name)}" placeholder="e.g. Ralph"></div>
    <button class="primary big" data-act="join-room" style="width:100%">Take a seat</button></div></div>`;
  $("#nm").oninput = (e) => { S.name = e.target.value; store.set("perudo_name2", S.name.trim()); };
  $("#nm").focus();
}

function seatHTML(s, st) {
  const v = V(), p = s.p, res = S.ui.reveal?.res;
  const out = v.status !== "lobby" && p.diceCount === 0 && !(st && res?.players.some((x) => x.id === p.id));
  const turn = v.status === "bidding" && v.turnId === p.id;
  // mood
  let mood = "";
  if (st && st.stage !== "call" && st.stage !== "lifting" && res) mood = res.loser === p.id ? "sad" : (res.caller === p.id || res.bidder === p.id) ? "happy" : "";
  if (v.status === "finished" && (!st || st.stage === "done")) mood = v.winnerId === p.id ? "happy" : "";
  // speech bubble: their latest bid this round (current one prominent), or DUDO! during a reveal
  let bubble = "";
  if (st && res) {
    if (res.caller === p.id) bubble = `<div class="lastbid dudo ${st.t < 350 ? "fresh" : ""}">DUDO!</div>`;
    else if (res.bidder === p.id) bubble = `<div class="lastbid">${res.qty} × ${die(res.face, 22, "plain")}</div>`;
  } else if (v.status === "bidding") {
    const mine = [...v.history].reverse().find((h) => h.by === p.id);
    if (mine) {
      const current = v.bid && v.bid.by === p.id && v.bid.qty === mine.qty && v.bid.face === mine.face;
      const fresh = current && Date.now() - S.ui.bidAt < 400;
      bubble = `<div class="lastbid ${current ? "" : "old"} ${fresh ? "fresh" : ""}">${mine.qty} × ${die(mine.face, 22, "plain")}</div>`;
    }
  }
  const tag = out ? "Out" : turn ? (p.id === v.meId ? "Your turn" : `<span class="thinking"><i></i><i></i><i></i></span>`)
    : p.isBot ? esc(p.style) : (v.status === "lobby" && p.id === v.hostId ? "Host" : "");
  return `<div class="seat ${turn ? "turn" : ""} ${out ? "out" : ""} ${p.id === v.meId ? "me" : ""} ${s.upper ? "upper" : ""}" style="left:${s.x}%;top:${s.y}%">
    ${bubble}<div class="ava">${avatar(p.avatar, mood)}</div>
    <div class="plate" title="${esc(p.name)}">${esc(p.name)}</div><div class="tagline">${tag}</div></div>`;
}

function cupHTML(s, st) {
  const v = V(), p = s.p, res = S.ui.reveal?.res;
  if (v.status === "lobby") return "";
  let count = p.diceCount, losing = false, inner = "", lifted = false;
  if (st && res) {
    const rp = res.players.find((x) => x.id === p.id);
    if (!rp) return "";
    const pos = revealOrder(res).indexOf(p.id);
    lifted = pos < st.lifted;
    const verdict = st.stage === "verdict" || st.stage === "done";
    if (res.loser === p.id) { count = v.status === "finished" && p.diceCount === 0 ? 1 : p.diceCount + 1; losing = verdict; }
    if (lifted) inner = `<div class="revealdice">${rp.dice.map((d) => die(d, 24, matches(d, res) ? (d === 1 && res.face !== 1 ? "hitwild" : "hit") : "miss")).join("")}</div>`;
  } else if (p.diceCount === 0) return "";
  const shake = v.status === "bidding" && v.history.length === 0 && Date.now() - (S.ui.roundAt || 0) < 700;
  const pips = Array.from({ length: 5 }, (_, i) => `<i class="${i >= count ? "gone" : losing && i === count - 1 ? "losing" : ""}"></i>`).join("");
  return `<div class="cupspot ${lifted ? "lifted" : ""} ${shake ? "shake" : ""}" style="left:${s.cx}%;top:${s.cy}%">${CUP}${inner}<div class="pips">${pips}</div></div>`;
}

function centreHTML(st) {
  const v = V();
  if (v.status === "lobby") {
    const isHost = v.hostId === v.meId;
    return `<div class="center"><div class="label">Room code</div><div class="lobbycode">${S.code}</div>
      <p class="by" style="margin:6px 0 10px">${v.players.length} at the table · share the invite link in the Teams chat</p>
      ${isHost ? `<button class="primary big" data-act="start" ${v.players.length < 2 ? "disabled" : ""}>Start game</button>` : `<p class="by">Waiting for ${nm(v.hostId)} to start…</p>`}</div>`;
  }
  if (st) {
    const res = S.ui.reveal.res, order = revealOrder(res);
    const counted = res.players.filter((p) => order.indexOf(p.id) < st.lifted).reduce((a, p) => a + p.dice.filter((d) => matches(d, res)).length, 0);
    const verdict = st.stage === "verdict" || st.stage === "done";
    const bidTrue = res.actual >= res.qty;
    let line = `${nm(res.caller)} calls Dudo on ${nm(res.bidder)}`;
    if (verdict) line = bidTrue ? `The bid stands. <b>${nm(res.loser)}</b> loses a die.` : `Too few! <b>${nm(res.loser)}</b> loses a die.`;
    const out = verdict && (pById(res.loser)?.diceCount === 0) ? `<div class="line" style="color:var(--red)">${nm(res.loser)} is out of the game.</div>` : "";
    return `<div class="verdict"><div class="head">Bid: <b style="color:var(--ink)">${res.qty} ×</b>${die(res.face, 24, "plain")} ${res.face !== 1 ? `<span class="small">(1s count)</span>` : ""}</div>
      <div class="count ${verdict ? (bidTrue ? "ok" : "bad") : ""}">${st.stage === "call" ? "?" : counted}<span style="font-size:24px;color:var(--muted)"> / ${res.qty}</span></div>
      <div class="line">${line}</div>${out}</div>`;
  }
  if (v.status === "finished") {
    return `<div class="center"><div style="width:110px;height:110px;margin:0 auto">${avatar(pById(v.winnerId)?.avatar ?? 0, "happy")}</div>
      <div class="big-msg">${v.winnerId === v.meId ? "You win!" : `${nm(v.winnerId)} wins!`}</div>
      <div class="row" style="justify-content:center;margin-top:10px">${(S.mode === "demo" || v.hostId === v.meId) ? `<button class="primary big" data-act="again">Play again</button>` : `<span class="by">The host can start another game.</span>`}</div></div>`;
  }
  const info = `<div class="tableinfo"><span>${v.totalDice} dice on the table</span><span>Round ${v.round}</span></div>`;
  if (!v.bid) {
    const opener = v.turnId === v.meId ? "Your opening bid" : `${nm(v.turnId)} opens`;
    return `<div class="center"><div class="label">New round</div><div class="big-msg">${opener}</div>${info}</div>`;
  }
  const fresh = Date.now() - S.ui.bidAt < 350;
  return `<div class="center"><div class="label">Current bid</div>
    <div class="bidnow ${fresh ? "pop" : ""}"><span class="q">${v.bid.qty} ×</span>${die(v.bid.face, 66, "plain")}</div>
    <div class="by">${bidWords(v.bid.qty, v.bid.face)} · from ${nm(v.bid.by)}</div>${info}</div>`;
}

function trayHTML(st) {
  const v = V(), m = me();
  if (v.status === "lobby") return `<div class="tray"><span class="muted">You're at the table. ${v.hostId === v.meId ? "Start when everyone's in." : "The game starts when the host is ready."}</span></div>`;
  if (st && st.stage !== "done") return `<div class="tray"><div class="traytop"><span class="turnmsg">Counting…</span><button data-act="skip">Skip</button></div></div>`;
  if (v.status === "reveal") {
    const starter = v.starterId === v.meId ? "you" : nm(v.starterId);
    return `<div class="tray"><div class="traytop"><span class="turnmsg">Next round: ${starter} start${v.starterId === v.meId ? "" : "s"}</span>
      ${m || S.mode === "demo" ? `<button class="primary big" data-act="next">Next round</button>` : ""}</div></div>`;
  }
  if (v.status === "finished") return "";
  if (!m) return `<div class="tray"><span class="muted">You're watching this game. You can join the next one from the invite link.</span></div>`;
  if (!amIn()) return `<div class="tray"><span class="turnmsg">You're out</span> <span class="muted">— you can now see everyone's dice. Keep the reactions coming.</span>
    <div class="row" style="margin-top:10px">${v.players.filter((p) => p.diceCount > 0).map((p) => `<span class="chip">${esc(p.name)} ${p.dice.map((d) => die(d, 20)).join("")}</span>`).join("")}</div></div>`;

  const myTurn = v.turnId === v.meId;
  const dice = `<div class="mydice">${m.dice.map((d) => die(d, 50)).join("")}</div>`;
  if (!myTurn) return `<div class="tray"><div class="traytop"><div><label>Your dice</label>${dice}</div>
      <span class="muted">Waiting for <b style="color:var(--ink)">${nm(v.turnId)}</b>…</span></div></div>`;

  // --- composer: pick a face (each shows its lowest legal number), adjust the number, then bid
  const key = `${v.round}-${v.history.length}`;
  if (S.ui.selKey !== key) {
    S.ui.selKey = key; S.ui.dudoArm = 0;
    const unknown = v.totalDice - m.dice.length;
    let best = null;
    for (let f = 1; f <= 6; f++) {
      const q = E.minQtyFor(v.bid, f, v.totalDice); if (q == null) continue;
      const p = E.bidChance(m.dice, unknown, q, f) - (f === 1 ? 0.1 : 0);
      if (!best || p > best.p) best = { face: f, qty: q, p };
    }
    S.ui.sel = best ? { face: best.face, qty: best.qty } : { face: 2, qty: 1 };
    if (!v.bid && best) { // suggest a sensible opening: the highest count that's still more likely true than not
      let q = 1; for (let k = 1; k <= Math.ceil(v.totalDice / 3); k++) if (E.bidChance(m.dice, unknown, k, best.face) >= 0.55) q = k;
      S.ui.sel.qty = q;
    }
  }
  const sel = S.ui.sel, err = E.bidError(v.bid, sel.qty, sel.face, v.totalDice);
  const faces = [1, 2, 3, 4, 5, 6].map((f) => {
    const q = E.minQtyFor(v.bid, f, v.totalDice);
    return `<button class="facebtn ${sel.face === f ? "sel" : ""}" data-face="${f}" ${q == null ? "disabled" : ""}>${die(f, 40)}<span class="min">${q == null ? "–" : (sel.face === f ? `×${sel.qty}` : `from ${q}`)}</span></button>`;
  }).join("");
  const minQ = E.minQtyFor(v.bid, sel.face, v.totalDice) ?? 1;
  const unknown = v.totalDice - m.dice.length;
  const odds = S.odds ? `<span class="odds">Chance your bid is right: <b>${Math.round(100 * E.bidChance(m.dice, unknown, sel.qty, sel.face))}%</b>${v.bid ? ` · current bid: ${Math.round(100 * E.bidChance(m.dice, unknown, v.bid.qty, v.bid.face))}%` : ""}</span>` : "";
  return `<div class="tray myturn"><div class="traytop"><div><label>Your dice</label>${dice}</div><span class="turnmsg">Your turn</span></div>
    <div class="composer"><div>
      <label>${v.bid ? "Raise the bid — pick a face" : "Open the bidding — pick a face"}</label>
      <div class="faces">${faces}</div>
      <div class="bidrow"><span class="stepper"><button data-act="q-" ${sel.qty <= minQ ? "disabled" : ""}>−</button><span class="n">${sel.qty}</span><button data-act="q+" ${sel.qty >= v.totalDice ? "disabled" : ""}>+</button></span>
        <button class="primary big" data-act="bid" ${err ? "disabled" : ""}>Bid ${bidWords(sel.qty, sel.face)}</button>${odds}
        ${err ? `<span class="odds">${esc(err)}</span>` : ""}</div></div>
      <div class="dudowrap"><button class="dudobtn ${S.ui.dudoArm > Date.now() ? "confirm" : ""}" data-act="dudo" ${v.bid ? "" : "disabled"}>${S.ui.dudoArm > Date.now() ? "Sure? Tap again" : "Dudo!"}</button>
        <span class="small muted">${v.bid ? `Call ${nm(v.bid.by)}'s bid` : "Nothing to call yet"}</span></div></div></div>`;
}

function sideHTML() {
  const v = V(), isHost = S.mode === "online" && v.hostId === v.meId;
  const log = v.history.length && v.status === "bidding"
    ? v.history.map((h) => `<div class="item"><span class="dot" style="background:${colourOf(pById(h.by)?.avatar ?? 0)}"></span>${nm(h.by)}<b>${h.qty} × ${die(h.face, 18, "plain")}</b></div>`).join("")
    : `<p class="muted small" style="margin:0">${v.status === "lobby" ? "Bids will show here." : "No bids yet this round."}</p>`;
  const last = v.lastResult && v.status === "bidding"
    ? `<p class="small muted" style="margin:10px 0 0">Last round: ${nm(v.lastResult.caller)} called Dudo on ${nm(v.lastResult.bidder)}'s ${bidWords(v.lastResult.qty, v.lastResult.face)}. There ${v.lastResult.actual === 1 ? "was" : "were"} ${v.lastResult.actual}, so ${nm(v.lastResult.loser)} lost a die.</p>` : "";
  const people = v.players.map((p) => `<div class="item"><span class="dot" style="width:10px;height:10px;border-radius:50%;background:${colourOf(p.avatar)}"></span>${esc(p.name)}
      <span class="small muted">${p.isBot ? esc(p.style) : v.status === "lobby" ? "" : `${p.diceCount} dice`}</span>
      ${isHost && p.id !== v.meId && (v.status === "lobby" || p.diceCount > 0) ? `<button class="x" data-kick="${p.id}" title="Remove ${esc(p.name)}">Remove</button>` : ""}</div>`).join("");
  return `<div class="side">
    <div class="panel"><h3>This round</h3><div class="log">${log}</div>${last}</div>
    <div class="panel"><h3>React</h3><div class="emotes">${["👏", "😂", "😱", "🤔", "🙈", "🔥"].map((e) => `<button data-emote="${e}">${e}</button>`).join("")}</div></div>
    <div class="panel"><h3>At the table</h3><div class="players-mini">${people}</div>
      <label class="small" style="margin-top:10px;display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" data-act="odds" ${S.odds ? "checked" : ""}> Show odds helper</label></div>
    ${rulesBlock()}</div>`;
}

function renderGame() {
  const st = S.ui.reveal ? revealState() : null;
  // During a reveal the table shows the counting; once a finished game's count is done, the winner screen takes over.
  const revealSt = st && (V().status === "reveal" || (V().status === "finished" && st.stage !== "done")) ? st : null;
  const seats = seatLayout();
  const openDetails = [...document.querySelectorAll("details")].map((d) => d.open);
  app.innerHTML = `<div class="game"><div>
      <div class="tablewrap" id="table"><div class="felt"></div>
        ${seats.map((s) => cupHTML(s, revealSt)).join("")}
        ${centreHTML(revealSt)}
        ${seats.map((s) => seatHTML(s, revealSt)).join("")}
      </div>${trayHTML(revealSt)}</div>${sideHTML()}</div>`;
  document.querySelectorAll("details").forEach((d, i) => { if (openDetails[i]) d.open = true; });
}

// ---------------------------------------------------------------- emotes
function showEmote(id, e) {
  const s = seatLayout().find((x) => x.p.id === id), t = $("#table"); if (!s || !t) return;
  const el = document.createElement("div"); el.className = "emote"; el.textContent = e;
  el.style.left = s.x + "%"; el.style.top = (s.y - 6) + "%"; t.appendChild(el); setTimeout(() => el.remove(), 2300);
}
function sendEmote(e) {
  showEmote(S.v.meId, e);
  if (S.mode === "online" && S.online.channel) S.online.channel.send({ type: "broadcast", event: "emote", payload: { id: S.v.meId, e } });
}

// ---------------------------------------------------------------- actions (same buttons, two back ends)
const act = {
  bid: (q, f) => S.mode === "demo" ? demoAct(() => E.applyBid(S.demo.game, "me", q, f)) : rpc("place_bid", { p_qty: q, p_face: f }),
  dudo: () => S.mode === "demo" ? demoAct(() => E.applyDudo(S.demo.game, "me")) : rpc("call_dudo", {}),
  next: () => S.mode === "demo" ? demoNext() : rpc("next_round", {}),
  again: () => S.mode === "demo" ? startDemo() : rpc("start_game", {}),
  start: () => rpc("start_game", {}),
};

document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("button, input[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act, v = S.v;
  if (b.dataset.face) { const f = +b.dataset.face; S.ui.sel = { face: f, qty: E.minQtyFor(v.bid, f, v.totalDice) }; S.ui.dudoArm = 0; return render(); }
  if (b.dataset.emote) return sendEmote(b.dataset.emote);
  if (b.dataset.kick) { const p = pById(b.dataset.kick); if (confirm(`Remove ${p.name} from the game?`)) rpc("remove_player", { p_target: p.id }); return; }
  switch (a) {
    case "q-": S.ui.sel.qty--; return render();
    case "q+": S.ui.sel.qty++; return render();
    case "bid": SFX.bid(); return act.bid(S.ui.sel.qty, S.ui.sel.face);
    case "dudo":
      if (S.ui.dudoArm > Date.now()) { S.ui.dudoArm = 0; return act.dudo(); }
      S.ui.dudoArm = Date.now() + 3000; render(); setTimeout(render, 3050); return;
    case "next": return act.next();
    case "again": return act.again();
    case "start": return act.start();
    case "skip": if (S.ui.reveal) S.ui.reveal.skip = true; return;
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
      return enterOnline(data);
    }
    case "join": {
      if (!needName()) return;
      const c = $("#code").value.trim().toUpperCase(); if (c.length !== 4) return toast("Room codes are 4 letters");
      const { error } = await sb.rpc("join_room", { p_code: c, p_client: S.client, p_name: S.name.trim() });
      if (error) return toast(error.message);
      return enterOnline(c);
    }
    case "join-room": {
      if (!needName()) return;
      const { error } = await sb.rpc("join_room", { p_code: S.code, p_client: S.client, p_name: S.name.trim() });
      if (error) return toast(error.message);
      S.ui.view = null; S.online.sig = null; return refresh();
    }
  }
});
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "code") document.querySelector('[data-act="join"]')?.click(); });
function needName() { if (!S.name.trim()) { toast("Enter your name first"); $("#nm")?.focus(); return false; } return true; }

function leave() {
  clearTimeout(S.demo.timer); clearInterval(S.ui.revealTimer);
  if (S.online.channel) sb.removeChannel(S.online.channel);
  S.mode = null; S.v = null; S.code = null; S.online = { sig: null, channel: null, live: false };
  S.ui = { ...S.ui, reveal: null, revealKey: null, bidKey: null, selKey: null };
  document.title = "Perudo";
  history.replaceState(null, "", location.pathname);
  render();
}

// ---------------------------------------------------------------- demo mode (all in the browser)
const ROSTER = [
  { name: "Abuela", style: "Cautious", p: E.PERSONALITIES.cautious },
  { name: "Capitán", style: "Bold", p: E.PERSONALITIES.bold },
  { name: "La Zorra", style: "Shrewd", p: E.PERSONALITIES.shrewd },
  { name: "Pablo", style: "Steady", p: E.PERSONALITIES.steady },
  { name: "Rosa", style: "Bold", p: E.PERSONALITIES.bold },
  { name: "Don Miguel", style: "Cautious", p: E.PERSONALITIES.cautious },
  { name: "Lucía", style: "Shrewd", p: E.PERSONALITIES.shrewd },
];
function startDemo() {
  clearTimeout(S.demo.timer);
  const bots = [...ROSTER].sort(() => Math.random() - 0.5).slice(0, S.demo.bots);
  const players = [{ id: "me", name: S.name.trim() || "You" }, ...bots.map((b, i) => ({ id: "b" + i, name: b.name, bot: b.p, style: b.style }))];
  S.mode = "demo"; S.demo.game = E.createLocalGame(players);
  S.demo.avatars = Object.fromEntries(players.map((p, i) => [p.id, i]));
  S.ui = { ...S.ui, reveal: null, revealKey: null, bidKey: null, selKey: null, roundAt: Date.now() };
  history.replaceState(null, "", location.pathname);
  publishDemo();
}
function publishDemo() {
  const g = S.demo.game, iAmOut = g.players.find((p) => p.id === "me").diceCount === 0;
  setView({
    status: g.status, round: g.round, hostId: "me", meId: "me", turnId: g.turnId, starterId: g.starterId,
    bid: g.bid, history: g.history.map((h) => ({ ...h })), lastResult: g.lastResult, winnerId: g.winnerId,
    totalDice: E.totalDiceOf(g),
    players: g.players.map((p) => ({ id: p.id, name: p.name, seat: p.seat, diceCount: p.diceCount, isBot: !!p.bot, style: p.style,
      avatar: S.demo.avatars[p.id], dice: p.id === "me" || iAmOut ? [...p.dice] : [] })),
  });
}
function demoAct(fn) { try { fn(); } catch (e) { return toast(e.message); } publishDemo(); }
function demoNext() { const g = S.demo.game; if (g.status !== "reveal") return; S.ui.reveal = null; E.startRound(g); S.ui.roundAt = Date.now(); publishDemo(); }
function demoTick() {
  const g = S.demo.game; if (!g || S.mode !== "demo") return;
  clearTimeout(S.demo.timer);
  const st = S.ui.reveal ? revealState() : null;
  if (g.status === "reveal") {
    // when you're out, rounds roll on by themselves; otherwise you press Next round
    if (st?.stage === "done" && g.players.find((p) => p.id === "me").diceCount === 0) S.demo.timer = setTimeout(demoNext, 1800);
    return;
  }
  if (g.status !== "bidding") return;
  const bot = g.players.find((p) => p.id === g.turnId);
  if (!bot?.bot) return;
  const [lo, hi] = bot.bot.think;
  let wait = lo + Math.random() * (hi - lo);
  if (g.history.length === 0) wait += 500; // let the cups settle
  S.demo.timer = setTimeout(() => {
    if (S.mode !== "demo" || S.demo.game !== g || g.turnId !== bot.id) return;
    const mv = E.botMove({ myDice: bot.dice, totalDice: E.totalDiceOf(g), bid: g.bid, history: g.history, me: bot.id }, bot.bot);
    try { mv.type === "dudo" ? E.applyDudo(g, bot.id) : E.applyBid(g, bot.id, mv.qty, mv.face); } catch { E.applyDudo(g, bot.id); }
    publishDemo();
  }, wait);
}
function demoEmotes(res) {
  const g = S.demo.game;
  const loser = g.players.find((p) => p.id === res.loser), winner = g.players.find((p) => p.id === (res.loser === res.caller ? res.bidder : res.caller));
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
  const sig = JSON.stringify([r.data, p.data, b.data]);
  if (sig === S.online.sig) return; // nothing changed: don't redraw
  S.online.sig = sig;
  const room = r.data, mine = p.data.find((x) => x.id === S.client), iAmOut = mine && mine.dice_count === 0 && room.status === "bidding";
  if (room.status === "bidding" && room.round !== S.ui.lastRound) { S.ui.lastRound = room.round; S.ui.roundAt = Date.now(); }
  const res = room.last_result ? {
    caller: room.last_result.caller, bidder: room.last_result.bidder, qty: room.last_result.qty, face: room.last_result.face,
    actual: room.last_result.actual, loser: room.last_result.loser, players: (room.last_result.players || []).map((x) => ({ ...x, dice: [...x.dice].sort((a, c) => a - c) })),
  } : null;
  setView({
    status: room.status, round: room.round, hostId: room.host_id, meId: S.client, turnId: room.turn_id, starterId: room.starter_id,
    bid: room.bid_qty ? { qty: room.bid_qty, face: room.bid_face, by: room.bid_by } : null,
    history: b.data.filter((x) => x.round === room.round).map((x) => ({ qty: x.qty, face: x.face, by: x.player_id })),
    lastResult: res, winnerId: room.winner_id,
    totalDice: p.data.reduce((a, x) => a + x.dice_count, 0),
    players: p.data.map((x, i) => ({ id: x.id, name: x.name, seat: room.status === "lobby" ? i : x.seat, diceCount: x.dice_count, avatar: i,
      dice: x.id === S.client || iAmOut ? [...x.dice].sort((a, c) => a - c) : [] })),
  });
}
let refreshT; const soon = () => { clearTimeout(refreshT); refreshT = setTimeout(refresh, 80); };
function enterOnline(code) {
  S.mode = "online"; S.code = code.toUpperCase(); S.online.sig = null; S.ui.view = null;
  S.ui = { ...S.ui, reveal: null, revealKey: null, bidKey: null, selKey: null };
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
function onlineAutoNext() { // the host moves things on if nobody presses Next round
  const v = S.v; if (S.mode !== "online" || v?.status !== "reveal" || v.hostId !== v.meId) return;
  const round = v.round;
  setTimeout(() => { if (S.v?.status === "reveal" && S.v.round === round) rpc("next_round", {}); }, 7000);
}
// Fallback polling in case a work network blocks the live connection
setInterval(() => { if (S.mode === "online" && (!S.online.live || document.visibilityState === "visible")) refresh(); }, 4000);
// Gentle redraw for time-based bits (cup shake, Dudo confirm) without touching game state
setInterval(() => { if (S.ui.dudoArm && S.ui.dudoArm < Date.now()) { S.ui.dudoArm = 0; render(); } }, 500);

// ---------------------------------------------------------------- start
if (S.code) {
  if (S.name.trim()) {
    const { error } = await sb.rpc("join_room", { p_code: S.code, p_client: S.client, p_name: S.name.trim() });
    if (error && !/already started/.test(error.message)) toast(error.message);
  }
  enterOnline(S.code);
} else render();
