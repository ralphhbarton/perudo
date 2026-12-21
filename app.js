import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import * as E from "./engine.js?v=81";
import { ANIMAL_IDS, ANIMALS, COLOURS, contrastInk } from "./characters.js?v=81";
import { die, cup, cupMine, cupUp, SVG_DEFS, faceHTML, accent, tone, ICON } from "./art.js?v=81";
import { A, SFX, syncAmbience } from "./sound.js?v=81";
const VERSION = 81;

const sb = createClient("https://rmcenucagotojuqxwubz.supabase.co", "sb_publishable_Zx0i6vF6YkRfl-HB6JTrnw_Pn3tYo9I");
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const session = {
  get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} },
};

// one player per browser tab: the first tab keeps the saved ID (so a refresh rejoins the same seat),
// any extra tab open at the same time gets its own ID, so two tabs can play against each other
function tabClient() {
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => ((Math.random() * 16) | 0).toString(16)));
  let base = store.get("perudo_client2", null);
  if (!base) { base = uuid(); store.set("perudo_client2", base); }
  const tab = session.get("perudo_tab") || uuid(); session.set("perudo_tab", tab);
  let id = session.get("perudo_tabclient");
  if (!id) {
    const lock = store.get("perudo_lock", null);
    id = lock && lock.tab !== tab && Date.now() - lock.ts < 6000 ? uuid() : base;
    session.set("perudo_tabclient", id);
  }
  if (id === base) { const beat = () => store.set("perudo_lock", { tab, ts: Date.now() }); beat(); setInterval(beat, 2000); }
  return id;
}
function savedLook() { // first visit: a random character, so a new table isn't twelve identical foxes
  const s = store.get("perudo_look", null); if (s && ANIMALS[s.animal]) return s;
  const pick = (a) => a[Math.floor(Math.random() * a.length)], look = { animal: pick(ANIMAL_IDS), colour: pick(COLOURS).id };
  store.set("perudo_look", look); return look;
}

const S = {
  client: tabClient(),
  name: store.get("perudo_name2", ""),
  look: savedLook(),
  mode: null, // null (menu) | "demo" | "online"
  code: new URLSearchParams(location.search).get("room")?.toUpperCase() || null,
  v: null, // the table as this player sees it (same shape for practice and online)
  online: { sig: null, channel: null, live: false, asked: 0, shown: 0, here: null, gone: {} },
  demo: { game: null, bots: 4, timer: null, revealed: [], timers: [] },
  ui: { sel: null, selKey: null, dudoArm: 0, reveal: null, revealKey: null, bidAt: 0, bidKey: null, turnSeen: null, roundAt: 0, game: 0 },
};
A.muted = store.get("perudo_muted", false); A.noMusic = store.get("perudo_nomusic", false);

const app = document.getElementById("app");
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function toast(msg, info = false) {
  const t = $("#toast"); t.textContent = msg; t.className = info ? "info" : ""; t.style.display = "block";
  t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.style.display = "none"), 3200);
}
function ask(msg, yes) { // small in-game confirm; resolves true/false
  return new Promise((done) => {
    const d = document.createElement("div"); d.id = "ask"; d.innerHTML = `<div class="box" role="dialog" aria-modal="true"><p>${esc(msg)}</p><div><button data-no>Cancel</button><button class="yes" data-yes>${esc(yes)}</button></div></div>`;
    const end = (v) => { d.remove(); removeEventListener("keydown", key, true); done(v); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); end(false); } };
    d.onclick = (e) => { if (e.target === d || e.target.closest("[data-no]")) end(false); else if (e.target.closest("[data-yes]")) end(true); };
    addEventListener("keydown", key, true); document.body.append(d); d.querySelector("[data-yes]").focus();
  });
}

// stay up to date: if a newer version has been published, reload on the menu (once per version), or say so in a game
async function checkVersion() {
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" }); if (!r.ok) return;
    const { v } = await r.json(); if (!(v > VERSION)) return;
    if (!S.mode && !S.code) { if (session.get("perudo_reloaded") !== String(v)) { session.set("perudo_reloaded", String(v)); location.reload(); } }
    else if (!S.ui.updateSaid) { S.ui.updateSaid = true; toast("There's an update: refresh the page after this game", true); }
  } catch {}
}
checkVersion(); setInterval(checkVersion, 60000);

// ---------------------------------------------------------------- screen updates
// The screen is described as HTML each time something changes, but only the parts that differ are touched. Everything else
// stays put: a cup in your hand, a half-pressed button, a die in mid-air. data-k names a piece so it can be recognised next time;
// data-once pieces run their own animation and are left alone until they go.
const KEEP = ["slam", "thump"]; // classes added by hand that a redraw shouldn't strip
const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute("data-k") : null);
function morph(root, html) {
  const t = document.createElement("template"); t.innerHTML = html.replace(/>\s+</g, "><").trim(); morphKids(root, t.content);
}
function morphKids(a, b) {
  const want = [...b.childNodes], keys = new Set(want.map(keyOf).filter(Boolean)), have = new Map();
  for (const c of [...a.childNodes]) { const k = keyOf(c); if (!k) continue; if (keys.has(k)) have.set(k, c); else c.remove(); }
  let cur = a.firstChild;
  for (const n of want) {
    const k = keyOf(n); let m = null;
    if (k) { m = have.get(k); if (m && m.nodeName !== n.nodeName) { if (m === cur) cur = cur.nextSibling; m.remove(); m = null; } }
    else if (cur && !keyOf(cur) && cur.nodeName === n.nodeName) m = cur;
    if (!m) a.insertBefore(n, cur);
    else { if (m === cur) cur = cur.nextSibling; else a.insertBefore(m, cur); morphOne(m, n); }
  }
  while (cur) { const nx = cur.nextSibling; cur.remove(); cur = nx; }
}
function morphOne(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  if ((a.hasAttribute("data-once") && b.hasAttribute("data-once")) || a.isEqualNode(b)) return;
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of b.attributes) {
    const v = name === "class" ? [value.trim(), ...KEEP.filter((c) => a.classList.contains(c))].join(" ") : value;
    if (a.getAttribute(name) !== v) a.setAttribute(name, v);
  }
  if (a.nodeName !== "INPUT") morphKids(a, b);
}

// ---------------------------------------------------------------- words
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen", "Twenty"];
const FACES = [null, ["one", "ones"], ["two", "twos"], ["three", "threes"], ["four", "fours"], ["five", "fives"], ["six", "sixes"]];
const bidText = (q, f) => `${WORDS[q] ?? q} ${FACES[f][q === 1 ? 0 : 1]}`;

// ---------------------------------------------------------------- the table, as I see it
const me = () => S.v?.players.find((p) => p.id === S.v.meId);
const pById = (id) => S.v?.players.find((p) => p.id === id);
const nm = (id) => (id === S.v?.meId ? "You" : esc(pById(id)?.name ?? "Someone"));
const amIn = () => (me()?.diceCount ?? 0) > 0;
const isHost = () => S.v && S.v.hostId === S.v.meId;
const matches = (d, res) => d === res.face || (res.face !== 1 && d === 1);
const shakenKey = () => `${S.code || "demo"}:${S.v?.round}`;

function resetRoundUI() {
  Object.assign(S.ui, { shakenRound: null, inCup: null, looseFor: null, sel: null, selKey: null, sentKey: null, turnSeen: null, rattledRound: null, panel: null });
}
function setView(v) {
  const prev = S.v; S.v = v;
  A.oneDie = me()?.diceCount === 1;
  const newGame = v.status === "bidding" && (prev ? prev.status === "finished" || prev.status === "lobby" || v.round < prev.round : v.round <= 1 && v.history.length === 0 && !S.ui.shakenRound);
  if (newGame) { S.ui.game++; if (prev) resetRoundUI(); SFX.start(); }
  const hk = v.bid ? `${S.ui.game}-${v.round}-${v.bid.qty}-${v.bid.face}-${v.bid.by}` : null;
  if (hk && hk !== S.ui.bidKey) { S.ui.bidKey = hk; S.ui.bidAt = prev ? Date.now() : 0; if (prev && v.bid.by !== v.meId) SFX.bid(); setTimeout(render, 4600); }
  // practice games remember who went out when, for the podium; online, the server does
  if (newGame || !S.ui.outOrder) S.ui.outOrder = [];
  if (prev) for (const p of v.players) { const q = prev.players.find((x) => x.id === p.id); if (q && q.diceCount > 0 && p.diceCount === 0 && !S.ui.outOrder.includes(p.id)) S.ui.outOrder.push(p.id); }

  const r = v.lastResult, rk = r ? r.id || `${S.ui.game}-${v.round}-${r.caller}-${r.qty}-${r.face}-${r.actual}` : null;
  if ((v.status === "bidding" || v.status === "lobby" || !r) && S.ui.reveal) stopReveal();
  if (r && (v.status === "reveal" || v.status === "finished") && rk !== S.ui.revealKey) startReveal(rk, r, !prev && v.status === "finished");
  if (prev && S.mode === "online" && (v.status === "lobby" || v.status === "finished") && v.players.length > prev.players.length) SFX.join();
  const rr = `${S.ui.game}-${v.round}`;
  if (v.status === "bidding" && v.history.length === 0 && S.ui.rattledRound !== rr) { S.ui.rattledRound = rr; S.ui.roundAt = Date.now(); if (prev) SFX.rattle(); }
  const myTurn = v.status === "bidding" && v.turnId === v.meId, tk = `${rr}-${v.history.length}`;
  if (myTurn && S.ui.turnSeen !== tk) { S.ui.turnSeen = tk; if (prev) SFX.turn(); }
  document.title = myTurn ? "● Your turn – Perudo" : "Perudo";
  render();
  if (S.mode === "demo") demoTick();
}

// ---------------------------------------------------------------- reveal: each player lifts their own cup
// Timeline after a Dudo: the call (T_CALL) → cups lift one at a time, in the order people pressed. Each cup's dice fan out and sit
// for FAN_HOLD, then the ones that count fly to the middle one by one → a beat → the verdict (T_VERDICT) → done.
// Nothing on screen gives the answer away early: the count only moves when a die actually lands.
const T_CALL = 1900, T_VERDICT = 4500, FAN_HOLD = 1100, T_GAP = 380, FLY_DUR = 1000, LIFT_PAUSE = 700;
const LAND = FLY_DUR * 0.8; // when a flying die visually touches down
const hits = (p, res) => p.dice.filter((d) => matches(d, res)).length;

function stopReveal() {
  S.ui.reveal = null; clearInterval(S.ui.revealTimer); clearTimeout(S.ui.liftAllT); clearTimeout(S.ui.autoLiftT); clearTimeout(S.ui.nextT);
}
function startReveal(key, res, old) {
  stopReveal();
  S.ui.revealKey = key;
  if (old) return; // arrived after the game ended: straight to the podium
  S.ui.reveal = { key, res, start: Date.now(), shown: [], liftedAt: {}, nextAt: 0, verdictAt: null, sig: "", landed: 0 };
  const still = () => S.ui.revealKey === key && revealState()?.stage === "open";
  if (S.mode === "online") {
    if (isHost()) S.ui.liftAllT = setTimeout(() => still() && rpc("reveal_all", {}), 20000);
    // if you wander off (e.g. back to Teams), your own cup lifts itself after 25s so the round never waits on you
    if (res.players.some((x) => x.id === S.v.meId)) S.ui.autoLiftT = setTimeout(() => still() && !(S.v.revealed || []).includes(S.v.meId) && act.lift(), 25000);
  }
  SFX.dudo(res.caller); kick("slam");
  if (S.mode === "demo") demoScheduleLifts(res);
  S.ui.revealTimer = setInterval(() => {
    const R = S.ui.reveal, st = revealState(); if (!st) return clearInterval(S.ui.revealTimer);
    const sig = `${st.stage}-${st.lifted.length}-${st.landed}-${st.launched}`; if (sig === R.sig) return;
    if (st.lifted.length > (R.nLift || 0)) { R.nLift = st.lifted.length; SFX.lift(); }
    for (; R.landed < st.landed; R.landed++) { SFX.count(R.landed); if (R.landed + 1 === res.qty) SFX.made(); }
    if (st.stage === "verdict" && !R.sounded) {
      R.sounded = true; res.loser === S.v.meId ? SFX.bad() : SFX.good();
      if (pById(res.loser)?.diceCount === 0) setTimeout(SFX.out, 900);
      if (S.mode === "demo") demoEmotes(res);
    }
    R.sig = sig;
    if (st.stage === "done") {
      clearInterval(S.ui.revealTimer);
      if (S.v.status === "finished") { SFX.gameWin(); setTimeout(confetti, 500); }
    }
    render();
    if (st.stage === "done") { if (S.mode === "demo") demoTick(); else onlineAutoNext(); }
  }, 60);
}
// one cup at a time: if two people go at once, the second waits its turn
function shownLifts(R, now) {
  const next = (S.v.revealed || []).find((id) => !R.shown.includes(id) && R.res.players.some((p) => p.id === id));
  if (next && now >= R.nextAt && now - R.start >= T_CALL) {
    R.shown.push(next); R.liftedAt[next] = now;
    const n = hits(R.res.players.find((p) => p.id === next), R.res), f = Math.max(0.55, Math.min(1, 6 / R.res.players.length)); // big tables keep moving
    R.nextAt = now + FAN_HOLD + (n ? (n - 1) * T_GAP + FLY_DUR : 0) + LIFT_PAUSE * f;
  }
  return R.shown;
}
function revealState() {
  const R = S.ui.reveal; if (!R || !S.v) return null;
  const now = Date.now(), t = now - R.start;
  if (t < T_CALL) return { stage: "call", lifted: [], counted: 0, landed: 0, launched: 0, t };
  const lifted = [...shownLifts(R, now)]; let counted = 0, landed = 0, launched = 0, last = R.start;
  for (const id of lifted) {
    const n = hits(R.res.players.find((p) => p.id === id), R.res); counted += n;
    for (let k = 0; k < n; k++) { const at = R.liftedAt[id] + FAN_HOLD + k * T_GAP; if (now >= at) launched++; if (now >= at + LAND) landed++; }
    last = Math.max(last, R.liftedAt[id] + FAN_HOLD + (n ? (n - 1) * T_GAP + FLY_DUR : 0));
  }
  const base = { lifted, counted, landed, launched, t };
  // the bid is made as soon as enough dice are showing; a short count waits for every cup
  if (lifted.length < R.res.players.length && counted < R.res.qty) return { stage: "open", ...base };
  R.verdictAt ??= Math.max(now + 300, last + 500);
  if (now < R.verdictAt) return { stage: "settle", ...base };
  return { stage: now - R.verdictAt < T_VERDICT ? "verdict" : "done", ...base };
}
function kick(cls) { const s = $("#stage"); if (s) { s.classList.remove(cls); void s.offsetWidth; s.classList.add(cls); setTimeout(() => s.classList.remove(cls), 400); } }

// ---------------------------------------------------------------- layout: a fixed-size stage, scaled to fit the window
const LAYOUTS = {
  land:  { id: "land",  W: 1440, H: 900,  table: [70, 92, 1300, 540], cx: 720, cy: 362, sr: [575, 246], cr: [418, 117], me: [720, 596],  mez: 700,  centre: 322, dudo: [226, 684],  dock: [968, 684], menu: 262 },
  port:  { id: "port",  W: 1000, H: 1500, table: [70, 110, 860, 960], cx: 500, cy: 590, sr: [395, 450], cr: [272, 305], me: [500, 1040], mez: 1146, centre: 560, dudo: [60, 1262],  dock: [330, 1250], menu: 440 },
  phone: { id: "phone", W: 640,  H: 1290, table: [34, 160, 572, 720], cx: 320, cy: 520, sr: [252, 330], cr: [150, 205], me: [320, 846],  mez: 952,  centre: 500, dudo: [22, 1064],  dock: [212, 1044], menu: 400 },
};
let L = LAYOUTS.land;
const pickLayout = () => { const w = innerWidth, h = innerHeight; return (L = w / h >= 0.95 ? LAYOUTS.land : w < 620 ? LAYOUTS.phone : LAYOUTS.port); };
// angles for `n` seats spaced evenly by distance round the oval (not by angle), leaving a gap at the bottom for you
function seatAngles(n) {
  if (n <= 1) return [270];
  const span = n === 2 ? 108 : n === 3 ? 164 : n === 4 ? 196 : n > 8 ? 290 : 226, a0 = 270 - span / 2, pts = [], N = 400; let len = 0, prev = null;
  for (let i = 0; i <= N; i++) {
    const d = a0 + (span * i) / N, a = (d * Math.PI) / 180, p = [L.sr[0] * Math.cos(a), L.sr[1] * Math.sin(a)];
    if (prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1]); pts.push([d, len]); prev = p;
  }
  return Array.from({ length: n }, (_, k) => pts.find((q) => q[1] >= (len * k) / (n - 1) - 0.001)[0]);
}
const crowded = () => S.v.players.length > 8;
const spotAt = (deg) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return { x: L.cx + L.sr[0] * c, y: L.cy + L.sr[1] * s, cx: L.cx + L.cr[0] * c, cy: L.cy + L.cr[1] * s, top: s < -0.6 }; };
function seatLayout() {
  const v = S.v, sorted = [...v.players].filter((p) => !(p.left && (v.status === "lobby" || v.status === "finished"))).sort((a, b) => a.seat - b.seat);
  const mine = sorted.findIndex((p) => p.id === v.meId), round = mine < 0 ? sorted : [...sorted.slice(mine + 1), ...sorted.slice(0, mine)], angles = seatAngles(round.length);
  const seats = round.map((p, i) => ({ p, ...spotAt(angles[i]) }));
  if (mine >= 0) seats.push({ p: sorted[mine], me: true, x: L.me[0], y: L.me[1], cx: L.cx, cy: L.cy });
  return seats;
}
function fitStage() {
  const st = $("#stage"); if (!st) return;
  const k = Math.min(document.documentElement.clientWidth / L.W, document.documentElement.clientHeight / L.H) * 0.985;
  st.style.transform = `scale(${k})`; st.parentElement.style.width = L.W * k + "px"; st.parentElement.style.height = L.H * k + "px";
}
addEventListener("resize", () => { const was = L; pickLayout(); if (was !== L) render(); else fitStage(); });
const stageScale = () => ($("#stage")?.getBoundingClientRect().width || L.W) / L.W;

// ---------------------------------------------------------------- render
let shownStage = null;
function paint(cls, vars, inner) {
  // a different layout or a different screen starts fresh; otherwise only the differences are applied
  const id = `${L.id}-${S.mode || "menu"}`, T = L.table, html = `<div class="stagewrap"><div id="stage" class="stage ${L.id} ${cls}" style="${vars};width:${L.W}px;height:${L.H}px">
    <div class="table" data-k="table" style="left:${T[0]}px;top:${T[1]}px;width:${T[2]}px;height:${T[3]}px"></div>${inner}<div class="fx" data-k="fx" data-once></div></div></div>`;
  if (shownStage !== id) { app.innerHTML = SVG_DEFS + "<div id='root'></div>"; shownStage = id; }
  const st = $("#stage"), tf = st?.style.transform; // scale isn't part of the description, so carry it over
  morph($("#root"), html);
  document.body.className = cls.includes("myturn") ? "myturn" : ""; document.body.style.cssText = vars;
  const now = $("#stage"); if (tf) now.style.transform = tf; fitStage();
}
function render() {
  pickLayout();
  A.atTable = !!S.mode; syncAmbience();
  if (!S.mode) return renderHome(false);
  if (!S.v) return paint("", "", `<div class="loading" data-k="loading"><i></i><i></i><i></i></div>`);
  if (S.mode === "online" && !me() && (S.v.status === "lobby" || S.v.status === "finished")) return renderHome(true);
  renderGame();
}
const brand = `<div class="brand" data-k="brand"><span class="band"></span>Perudo</div>`;
const RULES = `<div class="panelpop rules" data-k="rules"><b>How to play</b><ul>
  <li>Shake your dice under your cup and keep them secret.</li>
  <li>Take turns to bid how many of one face are on the whole table, everyone's dice included, e.g. "five fours". Ones are wild.</li>
  <li>Beat the last bid with more dice, or the same number of a higher face. Switching to ones halves the number (rounded up); coming off ones doubles it plus one.</li>
  <li>Think it's a bluff? Call Dudo. Cups come up and the dice are counted. Whoever was wrong loses a die.</li>
  <li>Lose them all and you're out. Last one standing wins.</li></ul></div>`;

function lookPicker(taken = new Set()) { // colour chips; ones already at the table are greyed out
  return `<div class="swatches" data-k="sw">${COLOURS.map((c) => `<button class="swatch ${S.look.colour === c.id ? "sel" : ""}" data-colour="${c.id}" aria-label="${c.name}" ${taken.has(c.id) ? "disabled" : ""} style="background:${c.id}"></button>`).join("")}</div>`;
}
const arrows = `<button class="arrow left" data-k="al" data-act="ani-prev" aria-label="Previous character">‹</button><button class="arrow right" data-k="ar" data-act="ani-next" aria-label="Next character">›</button>`;

function renderHome(joinRoom) {
  const Lk = S.look, n = S.demo.bots;
  const seats = joinRoom ? "" : seatAngles(n).map((d, i) => { const s = spotAt(d); return `<div class="ghostseat" data-k="g${n}-${i}" style="left:${s.x}px;top:${s.y}px"></div>`; }).join("");
  const buttons = joinRoom
    ? `<span class="roomchip" data-k="rc">Room ${esc(S.code)}</span><button class="hbtn green" data-k="take" data-act="join-room">Take a seat</button>`
    : S.ui.joining
      ? `<input id="code" data-k="code" class="codebox" maxlength="4" autocomplete="off" spellcheck="false" aria-label="Room code" placeholder="····"><button class="hbtn gold" data-k="jb" data-act="join">Join</button><button class="ib big" data-k="jc" data-act="join-close" aria-label="Back">${ICON.close}</button>`
      : `<button class="hbtn orange" data-k="hb" data-act="create">Host game</button><button class="hbtn gold" data-k="jo" data-act="join-open">Join game</button>
         <div class="practise" data-k="pr"><button class="hbtn green" data-act="demo">Practise</button><div class="mini"><button data-act="bots-" aria-label="Fewer opponents" ${n <= 1 ? "disabled" : ""}>−</button><span>${n}</span><button data-act="bots+" aria-label="More opponents" ${n >= 11 ? "disabled" : ""}>+</button></div></div>`;
  paint("menu", tone(Lk.colour), `${seats}${brand}
    <div class="tools" data-k="tools"><button class="ib" data-act="panel-rules" aria-label="How to play">${ICON.help}</button>${S.mode ? `<button class="ib" data-act="leave" aria-label="Leave">${ICON.close}</button>` : ""}</div>${S.ui.panel === "rules" ? RULES : ""}
    <div class="hero-me" data-k="hero" style="left:${L.cx}px;top:${L.menu}px;${tone(Lk.colour)}">${arrows}
      <div class="ring big" data-k="ring">${faceHTML(Lk, "happy")}</div>
      <div class="plate" data-k="plate"><input id="nm" maxlength="20" value="${esc(S.name)}" placeholder="Your name" aria-label="Your name" autocomplete="off"></div>
      <div class="kit" data-k="kit">${cupMine(Lk.colour)}${[6, 3, 1].map((d) => die(d, 34, Lk.colour, "", d === 1)).join("")}</div>
      ${lookPicker()}</div>
    <div class="homebtns" data-k="btns">${buttons}</div>`);
  if (S.ui.joining && !joinRoom && S.ui.focusCode) { S.ui.focusCode = false; $("#code")?.focus(); }
}

// ---- table pieces
const PEEK = {}, SHAKING = {}; // player id → until when
const until = (map, id) => (map[id] || 0) > Date.now();
function pips(p, count, losing) {
  return `<div class="pips">${Array.from({ length: S.v.startDice || 5 }, (_, i) => `<i class="${i >= count ? "gone" : losing && i === count - 1 ? "losing" : ""}"></i>`).join("")}</div>`;
}
const isAway = (id) => S.mode === "online" && S.online.live && id !== S.v.meId && Date.now() - (S.online.gone[id] || Infinity) > 8000;

function seatHTML(s, st) {
  const v = S.v, p = s.p, R = S.ui.reveal, res = R?.res, final = v.status === "finished" && (!st || st.stage === "done");
  const inReveal = !!st && res.players.some((x) => x.id === p.id), judged = st && (st.stage === "verdict" || st.stage === "done");
  const out = v.status !== "lobby" && p.diceCount <= 0 && !inReveal, turn = v.status === "bidding" && v.turnId === p.id, away = isAway(p.id) && !p.left;
  let mood = "";
  if (judged) mood = res.loser === p.id ? "sad" : res.caller === p.id || res.bidder === p.id ? "happy" : "";
  if (final) mood = v.winnerId === p.id ? "happy" : "sad";
  if (v.status === "lobby") mood = "happy";
  const lost = st && res.loser === p.id, count = Math.max(0, p.diceCount) + (lost ? 1 : 0), losing = lost && judged;
  const tag = st && res.caller === p.id ? `<span class="tag dudo" data-k="dt" data-once>DUDO!</span>` : p.left ? `<span class="tag" data-k="t">LEFT</span>` : away ? `<span class="tag" data-k="t">AWAY</span>` : out ? `<span class="tag" data-k="t">OUT</span>` : "";
  const vAge = losing ? Date.now() - R.verdictAt : 0; // if drawn late, pick the animation up where it would be
  const minus = losing ? `<span class="minus" data-k="m-${R.key}" data-once style="animation-delay:-${vAge}ms">−1</span><span class="rolloff" data-k="r-${R.key}" data-once style="animation-delay:${350 - vAge}ms">${die(1 + (R.res.qty % 6), 34, p.colour)}</span>` : "";
  const sub = v.status === "lobby" ? (p.id === v.hostId ? `<div class="sub">Host</div>` : "") : pips(p, count, losing);
  const kickable = away && isHost() && !out ? `<button class="kick" data-k="kick" data-kick="${p.id}">Remove</button>` : "";
  return `<div class="pod ${s.me ? "me" : ""} ${turn ? "turn" : ""} ${out ? "out" : ""} ${away ? "away" : ""} ${p.diceCount === 1 && v.status === "bidding" ? "lastdie" : ""} ${v.status === "bidding" && !turn ? "dim" : ""}" data-k="pod-${p.id}" style="left:${s.x}px;top:${s.y}px;${tone(p.colour)};--bd:-${(p.seat * 1.7) % 5}s">
    <div class="ring" data-k="ring">${faceHTML(p, mood)}${tag}${minus}</div>
    <div class="plate" data-k="plate"><div class="nm">${s.me ? "You" : esc(p.name)}</div>${sub}</div>${turn && !s.me && !away ? `<div class="dots" data-k="dots"><i></i><i></i><i></i></div>` : ""}${kickable}</div>`;
}
function bubbleHTML(s) {
  const v = S.v, p = s.p; if (v.status !== "bidding" || !v.bid || v.bid.by !== p.id || s.me || Date.now() - S.ui.bidAt > 4500) return "";
  return `<div class="bubble" data-k="b-${S.ui.bidKey}" data-once style="left:${Math.min(L.W - 120, Math.max(120, s.x))}px;top:${s.top ? s.y + (crowded() ? 46 : 58) : s.y - 84}px;${tone(p.colour)}">${bidText(v.bid.qty, v.bid.face)}${die(v.bid.face, 22)}</div>`;
}
// where die j of n sits when a player's dice fan out: an arc round their character, opening towards the middle of the table
function fanSpot(s, j, n) {
  const a0 = Math.atan2(s.cy - s.y, s.cx - s.x), step = n > 1 ? Math.min(0.52, 2.4 / (n - 1)) : 0, a = a0 + (j - (n - 1) / 2) * step;
  const r = (s.me ? 116 : crowded() ? 66 : 86) + 34 * Math.max(0, Math.sin(a)); // a little further out below, clear of the name plate
  return [s.x + r * Math.cos(a), s.y + r * Math.sin(a)];
}
function cupHTML(s, st) {
  const v = S.v, p = s.p, R = S.ui.reveal; if (v.status === "lobby") return "";
  const pos = `left:${s.cx}px;top:${s.cy}px`;
  if (st) {
    const rp = R.res.players.find((x) => x.id === p.id); if (!rp) return "";
    if (st.lifted.includes(p.id)) { // phase 1: all their dice fan out; phase 2: the ones that count are picked out, one at a time
      const at = R.liftedAt[p.id], now = Date.now(), n = rp.dice.length; let k = 0;
      return `<div class="fan" data-k="fan-${p.id}" data-once>${rp.dice.map((d, j) => {
        const m = matches(d, R.res), pk = m ? at + FAN_HOLD + k++ * T_GAP - now : 0, [x, y] = fanSpot(s, j, n);
        return `<span class="fd ${m ? "pick" : ""} ${s.me ? "mine" : ""}" style="left:${x}px;top:${y}px;--fa:${(s.me ? 0 : 200) + j * 45 - (now - at)}ms;--pk:${pk}ms;--r:${((j - (n - 1) / 2) * 7).toFixed(0)}deg">${die(d, s.me ? 40 : 30, p.colour)}</span>`;
      }).join("")}</div>${s.me ? "" : `<div class="cupspot gone" data-k="cup-${p.id}" style="${pos}">${cup(p.colour)}</div>`}`;
    }
    return s.me ? "" : `<div class="cupspot ${st.stage === "open" ? "wobble" : ""}" data-k="cup-${p.id}" style="${pos}">${cup(p.colour)}</div>`;
  }
  if (s.me || p.diceCount <= 0 || v.status === "finished") return "";
  const pk = until(PEEK, p.id), up = until(SHAKING, p.id);
  // a peek tips the cup up on the side facing whoever owns it
  const dx = s.x - s.cx, dy = s.y - s.cy, dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
  const tip = `--pr:${(26 * ux).toFixed(1)}deg;--po:${(50 - 34 * ux).toFixed(0)}%;--pt:${(10 * ux).toFixed(1)}px;--ps:${(1 - 0.22 * Math.max(0, -uy)).toFixed(2)}`;
  const seen = p.dice.length ? `<div class="seen" data-k="seen">${p.dice.map((d) => die(d, 22, p.colour)).join("")}</div>` : ""; // once you're out, you can see everyone's dice
  return `<div class="cupspot ${pk ? "peek" : ""} ${up ? "upright" : ""} ${p.diceCount === 1 ? "last" : ""}" data-k="cup-${p.id}" style="${pos};${tip};${tone(p.colour)}">${cup(p.colour)}${pk ? `<span class="peektag" data-k="pt">${ICON.eye} peeking</span>` : ""}${seen}</div>`;
}

const cpos = () => `left:${L.cx}px;top:${L.centre + (S.v.status === "bidding" || S.v.status === "reveal" ? (crowded() && L.id === "land" ? 46 : L.id === "land" ? 22 : 12) : 0)}px`;
function centreHTML(st) {
  const v = S.v;
  if (v.status === "lobby") return `<div class="centre" data-k="lobby" style="${cpos()}"><div class="code">${S.code}</div></div>`;
  if (v.status === "finished" && (!st || st.stage === "done")) {
    const order = [...(v.outOrder?.length ? v.outOrder : S.ui.outOrder || [])].reverse().filter((id) => id !== v.winnerId && pById(id));
    const [second, third] = [...order, ...v.players.map((p) => p.id).filter((id) => id !== v.winnerId && !order.includes(id))].map(pById), w = pById(v.winnerId);
    const place = (p, n) => p ? `<div class="place p${n}" data-k="p${n}" style="${tone(p.colour)}">${faceHTML(p, n === 1 ? "happy" : "")}<div class="pname">${p.id === v.meId ? "You" : esc(p.name)}</div><div class="plinth">${n}</div></div>` : `<div class="place empty" data-k="p${n}"></div>`;
    return `<div class="centre" data-k="podium" style="${cpos()}"><div class="podium">${place(second, 2)}${place(w, 1)}${place(third, 3)}</div><div class="words">${v.winnerId === v.meId ? "You win!" : `${nm(v.winnerId)} wins!`}</div></div>`;
  }
  if (st) return countHTML(st);
  if (!v.bid) return "";
  const b = v.bid;
  return `<div class="centre" data-k="bid" style="${cpos()}"><div class="words pop" data-k="w-${S.ui.bidKey}">${bidText(b.qty, b.face)}</div>
    <div class="bidrow">${Array.from({ length: b.qty }, () => die(b.face, b.qty > 12 ? 24 : 34)).join("")}</div></div>`;
}
function countHTML(st) {
  const v = S.v, R = S.ui.reveal, res = R.res, q = res.qty, now = Date.now(), seats = seatLayout(), slots = [];
  for (const id of st.lifted) {
    const p = res.players.find((x) => x.id === id), s = seats.find((x) => x.p.id === id); let k = 0;
    p.dice.forEach((d, j) => { if (matches(d, res)) { const at = R.liftedAt[id] + FAN_HOLD + k++ * T_GAP; slots.push({ key: `${id}-${j}`, d, c: pById(id)?.colour || "#fbf5e8", from: s ? fanSpot(s, j, p.dice.length) : [L.cx, L.cy], at }); } });
  }
  const judged = st.stage === "verdict" || st.stage === "done", short = judged && res.actual < q, made = st.landed >= q, sz = q > 14 ? 30 : 40;
  // a counted die appears in its slot by flying there from its owner's fan
  const flyer = (x, z) => `<span class="flyer" data-k="f-${x.key}" data-once data-fx="${x.from[0]}" data-fy="${x.from[1]}" style="--dl:${x.at - now}ms">${die(x.d, z, x.c)}</span>`;
  const row = Array.from({ length: q }, (_, i) => `<span class="slot ${short && i >= slots.length ? "miss" : !judged && i === q - 1 && !made ? "goal" : ""}" data-k="s${i}" style="width:${sz}px;height:${sz}px">${slots[i] ? flyer(slots[i], sz) : ""}</span>`).join("");
  const extra = slots.slice(q).filter((x) => now >= x.at); // dice beyond the bid sit outside its box
  return `<div class="centre" data-k="count-${R.key}" style="${cpos()}"><div class="words ${short ? "short" : made ? "made" : ""}">${bidText(q, res.face)}<i class="tick ${made ? "on" : ""}">✓</i></div>
    <div class="slotrow"><div class="slots ${made ? "made" : short ? "short" : ""}">${row}</div>${extra.length ? `<div class="extras" data-k="ex"><span class="plus">+${extra.length}</span>${extra.map((x) => flyer(x, 30)).join("")}</div>` : ""}</div>
    <div class="bar ${made ? "made" : short ? "short" : ""}" style="width:${Math.min(q, L.id === "phone" ? 10 : 15) * (sz + 6) + 14}px"><div style="width:${Math.min(100, (100 * st.landed) / q)}%"></div></div></div>${judged ? winnerPop(res, R) : ""}`;
}
function winnerPop(res, R) {
  const id = res.actual >= res.qty ? res.bidder : res.caller, w = pById(id), age = Date.now() - R.verdictAt; if (!w || age > 4400) return "";
  return `<div class="winpop" data-k="wp-${R.key}" data-once style="${tone(w.colour)};left:${L.cx}px;top:${L.centre}px;animation-delay:${1100 - age}ms,${1100 - age}ms"><div class="burst"></div>${faceHTML(w, "happy")}<div class="wn">${id === S.v.meId ? "You win" : esc(w.name) + " wins"} the round</div></div>`;
}
function bannerHTML(st) {
  const v = S.v, show = (k, p, cls, text) => `<div class="banner ${cls}" data-k="ban-${k}" style="${p ? tone(p.colour) : ""}">${p ? faceHTML(p) : ""}<span>${text}</span></div>`;
  if (st && st.stage !== "done") return show("dudo", pById(S.ui.reveal.res.caller), "red", "DUDO!");
  if (v.status === "lobby" || v.status === "finished") { const h = pById(v.hostId); return h && !isHost() ? show("wait", h, "", `Waiting for ${esc(h.name)}`) : ""; }
  if (v.status !== "bidding") return "";
  const t = pById(v.turnId); if (!t) return "";
  return t.id === v.meId ? show("me", t, "mine", "Your turn") : show(t.id, t, "", `${esc(t.name)} is ${isAway(t.id) ? "away" : "thinking"}`);
}

const HAND = `<svg width="56" height="56" viewBox="0 0 24 24" fill="#fff" stroke="#231a15" stroke-width="1.3" stroke-linejoin="round"><path d="M9 11V4.5a1.5 1.5 0 0 1 3 0V10h.5V3.5a1.5 1.5 0 0 1 3 0V10h.5V5a1.5 1.5 0 0 1 3 0v8.5c0 4-2.5 7.5-6.5 7.5-3 0-4.8-1.4-6.2-3.6L3.6 13a1.5 1.5 0 0 1 2.4-1.8L9 14z"/></svg>`;
const DOWN = `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15M5 12l7 7 7-7"/></svg>`;
function meHTML(s, st) {
  const v = S.v, m = s.p, c = m.colour; let row = "", under = "";
  const btn = (label, a, cls) => `<button class="action ${cls}" data-k="btn-${a}" data-act="${a}">${label}</button>`;
  const dice = (ds, cls = "") => `<div class="mydice ${cls}" data-k="dice">${ds.map((d, i) => `<span class="md" data-k="d${i}">${die(d, 68, c, "", d === 1)}</span>`).join("")}</div>`;
  if (v.status === "lobby") row = lookPicker(new Set(v.players.filter((p) => p.id !== v.meId).map((p) => p.colour)));
  else if (st) {
    const rp = S.ui.reveal.res.players.find((x) => x.id === m.id), pressed = (v.revealed || []).includes(m.id);
    if (rp && !st.lifted.includes(m.id)) row = dice(rp.dice);
    if (rp && !pressed && st.stage === "open") under = btn("Reveal your dice", "lift", "green");
    else if (st.stage === "open" && S.mode === "online" && isHost() && st.t > 9000 && S.ui.reveal.res.players.some((p) => !(v.revealed || []).includes(p.id))) under = btn("Reveal all dice", "liftall", "green");
    else if (st.stage === "done" && v.status === "reveal") under = btn("Next round", "next", "orange");
  } else if (v.status === "reveal") under = btn("Next round", "next", "orange");
  else if (v.status === "finished") { if (isHost()) under = btn("Play again", "again", "green"); }
  else if (m.diceCount > 0) {
    if (S.ui.shakenRound !== v.round) { // dice loose on the table, cup standing beside them: press, scoop, shake, let go
      if (S.ui.looseFor !== v.round) { S.ui.looseFor = v.round; S.ui.loose = m.dice.map(() => 1 + Math.floor(Math.random() * 6)); }
      row = `<div class="pickup" id="mycup" data-k="pick-${S.ui.game}-${v.round}-${m.dice.length}" data-once style="${tone(c)}">
        <div class="loose">${S.ui.loose.map((d, i) => `<span style="--i:${i}">${die(d, 54, c)}</span>`).join("")}</div>
        <div class="upcup" data-cupgrab role="button" tabindex="0" aria-label="Pick up your cup and shake it">
          ${store.get("perudo_shook", false) ? "" : `<div class="guide" aria-hidden="true"><div class="hand">${HAND}</div><div class="steps"><span>Press and hold</span><span>Scoop up your dice</span><span>Shake</span><span>Let go</span></div></div>`}
          <div class="letgo" aria-hidden="true">${DOWN}</div>
          <svg class="ringmeter" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54"/><circle class="fill" cx="60" cy="60" r="54" pathLength="100" style="stroke-dashoffset:100"/></svg>
          <div class="rim">${Array.from({ length: Math.min(3, m.dice.length) }, (_, i) => `<span>${die(1 + i * 2, 18, c)}</span>`).join("")}</div>${cupUp(c)}</div></div>`;
    } else if (v.turnId === v.meId) row = dice(m.dice, "open");
    else {
      row = `<div class="covered ${S.ui.peeking ? "peeking" : ""}" id="mycup" data-k="cov">${dice(m.dice)}<div class="bigcup" data-k="bc" data-peek>${cupMine(c)}</div></div>`;
      under = `<button class="peekbtn" data-k="peek" data-peek style="${tone(c)}">${ICON.eye} Hold to peek</button>`;
    }
  }
  return `${v.status === "lobby" ? `<div class="podarrows" data-k="pa" style="left:${s.x}px;top:${s.y}px">${arrows}</div>` : ""}<div class="mezone" data-k="mez" style="left:${s.x}px;top:${L.mez}px">${row}${under}</div>`;
}

function dockHTML() {
  const v = S.v, m = me(); if (!m || v.status !== "bidding" || m.diceCount <= 0) return "";
  const key = `${S.ui.game}-${v.round}-${v.history.length}`, myTurn = v.turnId === v.meId && S.ui.sentKey !== key, armed = S.ui.dudoArm > Date.now();
  const dudo = `<button class="dudo ${armed ? "armed" : ""}" data-k="dudo" style="left:${L.dudo[0]}px;top:${L.dudo[1]}px" data-act="dudo" ${myTurn && v.bid ? "" : "disabled"}>${armed ? "SURE?" : "DUDO!"}</button>`;
  if (!myTurn || S.ui.shakenRound !== v.round) return dudo; // shake your cup before you bid
  const legal = (q, f) => !E.bidError(v.bid, q, f, v.totalDice), min = (f) => E.minQtyFor(v.bid, f, v.totalDice) ?? 99;
  const minAny = Math.min(...[1, 2, 3, 4, 5, 6].map(min)); if (minAny === 99) return dudo; // nothing beats this bid: Dudo is the only move
  const bestFace = (q) => [2, 3, 4, 5, 6].filter((f) => legal(q, f)).sort((a, b) => E.countFace(m.dice, b) - E.countFace(m.dice, a) || a - b)[0] ?? 1;
  if (S.ui.selKey !== key || !S.ui.sel) {
    S.ui.selKey = key; S.ui.dudoArm = 0;
    let q = Math.min(...[2, 3, 4, 5, 6].map(min)), f;
    if (!v.bid) { f = bestFace(1); for (let k = 1; k <= Math.ceil(v.totalDice / 3); k++) if (E.bidChance(m.dice, v.totalDice - m.dice.length, k, f) >= 0.55) q = k; }
    else if (q === 99) { q = min(1); f = 1; } else f = bestFace(q);
    S.ui.sel = { qty: q, face: f };
  }
  const sel = S.ui.sel;
  return `${dudo}<div class="dock" data-k="dock-${key}" style="${tone(m.colour)};left:${L.dock[0]}px;top:${L.dock[1]}px">
    <div class="qty"><button data-act="q-" aria-label="One fewer" ${sel.qty <= minAny ? "disabled" : ""}>−</button><span>${sel.qty}</span><button data-act="q+" aria-label="One more" ${sel.qty >= v.totalDice ? "disabled" : ""}>+</button></div>
    <div class="faces">${[1, 2, 3, 4, 5, 6].map((f) => `<button class="${sel.face === f ? "sel" : ""}" data-face="${f}" aria-label="${FACES[f][1]}" ${legal(sel.qty, f) ? "" : "disabled"}>${die(f, 40, m.colour)}</button>`).join("")}</div>
    <button class="bid" data-act="bid" ${legal(sel.qty, sel.face) ? "" : "disabled"}>Bid</button></div>`;
}

function panelHTML() {
  const v = S.v, li = (c, a, b) => `<div class="li"><i style="background:${accent(c)}"></i><span>${a}</span>${b}</div>`;
  if (S.ui.panel === "rules") return RULES;
  if (S.ui.panel === "emo") return `<div class="panelpop emo" data-k="emo">${["👏", "😂", "😱", "🤔", "🙈", "🔥"].map((e) => `<button data-emote="${e}">${e}</button>`).join("")}</div>`;
  if (S.ui.panel !== "log") return "";
  const bids = v.history.map((h) => li(pById(h.by)?.colour || "#888", nm(h.by), `<b>${bidText(h.qty, h.face)}</b>`)).join("") || `<div class="li muted">No bids yet</div>`;
  const people = S.mode === "online" && isHost() ? v.players.filter((p) => p.id !== v.meId && !p.left).map((p) => li(p.colour, esc(p.name), `<button class="x" data-kick="${p.id}">Remove</button>`)).join("") : "";
  return `<div class="panelpop log" data-k="log"><div class="scroll">${bids}</div>${people ? `<div class="sep"></div>${people}` : ""}</div>`;
}
function toolsHTML() {
  const b = (a, label, icon, cls = "") => `<button class="ib ${cls}" data-k="${a}" data-act="${a}" aria-label="${label}" title="${label}">${icon}</button>`, v = S.v;
  return `<div class="tools" data-k="tools">${S.mode === "online" ? `<button class="chip" data-k="copy" data-act="copy" aria-label="Copy invite link">${ICON.link}${S.code}</button>` : ""}
    ${v.status === "bidding" ? b("panel-log", "Bids and players", ICON.menu) : S.mode === "online" && isHost() ? b("panel-log", "Players", ICON.menu) : ""}${b("panel-emo", "Reactions", ICON.smile)}${b("panel-rules", "How to play", ICON.help)}
    ${b("music", "Music", ICON.music, A.noMusic || A.muted ? "off" : "")}${b("sound", "Sound", A.muted ? ICON.mute : ICON.sound, A.muted ? "off" : "")}${b("leave", "Leave", ICON.close)}</div>`;
}

function renderGame() {
  const v = S.v, all = S.ui.reveal ? revealState() : null, st = all && (v.status === "reveal" || (v.status === "finished" && all.stage !== "done")) ? all : null;
  const seats = seatLayout(), mine = seats.find((s) => s.me), others = seats.filter((s) => !s.me), final = v.status === "finished" && !st;
  const myTurn = v.status === "bidding" && v.turnId === v.meId, ts = v.status === "bidding" && others.find((s) => s.p.id === v.turnId);
  const lobbyBtns = v.status === "lobby" ? `<div class="homebtns" data-k="lb"><button class="hbtn gold" data-k="cp" data-act="copy">Copy invite link</button>${isHost() ? `<button class="hbtn green" data-k="st" data-act="start" ${v.players.length < 2 ? "disabled" : ""}>Start game</button>` : ""}</div>` : "";
  paint(`${myTurn ? "myturn" : ""} ${crowded() ? "crowd" : ""} ${final ? "final" : ""} ${v.status}`, tone(me()?.colour || "#888888"),
    `${ts ? `<div class="spot" data-k="spot" style="left:${ts.x}px;top:${ts.y}px;${tone(ts.p.colour)}"></div>` : ""}
    ${seats.map((s) => cupHTML(s, st)).join("")}${centreHTML(st)}
    ${others.map((s) => seatHTML(s, st) + bubbleHTML(s)).join("")}
    ${mine ? seatHTML(mine, st) + meHTML(mine, st) : ""}${lobbyBtns}${dockHTML()}${bannerHTML(st)}${toolsHTML()}${brand}${panelHTML()}`);
  // launch freshly counted dice from where they were lying
  const stage = $("#stage"), sr = stage.getBoundingClientRect(), k = sr.width / L.W;
  stage.querySelectorAll(".flyer:not(.launch)").forEach((el) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--dx", `${+el.dataset.fx - (r.left + r.width / 2 - sr.left) / k}px`); el.style.setProperty("--dy", `${+el.dataset.fy - (r.top + r.height / 2 - sr.top) / k}px`); el.classList.add("launch");
  });
}

// ---------------------------------------------------------------- effects: these live in their own layer, untouched by redraws
function showEmote(id, e) {
  const fx = $("#stage .fx"), s = fx && S.v && seatLayout().find((x) => x.p.id === id); if (!s) return;
  const el = document.createElement("div"); el.className = "emote"; el.textContent = e; el.style.left = s.x + "px"; el.style.top = s.y - 70 + "px";
  fx.append(el); setTimeout(() => el.remove(), 2300);
}
function confetti() {
  const fx = $("#stage .fx"); if (!fx || S.v?.status !== "finished" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const w = pById(S.v.winnerId), cols = [w ? accent(w.colour) : "#ffd23f", "#ffd23f", "#e4572e", "#2ec4b6", "#fbf5e8"];
  for (let i = 0; i < 90; i++) {
    const el = document.createElement("i"), side = i % 2 ? 1 : -1; el.className = "conf";
    el.style.cssText = `left:${L.cx}px;top:${L.centre + 40}px;background:${cols[i % cols.length]};--x:${(side * (60 + Math.random() * L.W * 0.42)).toFixed(0)}px;--y:${(-140 - Math.random() * 260).toFixed(0)}px;--f:${(L.H * 0.7 + Math.random() * 200).toFixed(0)}px;--rt:${(Math.random() * 1400 - 700).toFixed(0)}deg;animation-delay:${(Math.random() * 350).toFixed(0)}ms;animation-duration:${(2600 + Math.random() * 1600).toFixed(0)}ms`;
    fx.append(el); setTimeout(() => el.remove(), 4800);
  }
}
function tell(event, payload) { if (S.mode === "online" && S.online.channel) S.online.channel.send({ type: "broadcast", event, payload: { id: S.v.meId, ...payload } }); }
function sendEmote(e) { showEmote(S.v.meId, e); tell("emote", { e }); }
function setPeek(on) {
  if (!!S.ui.peeking === on) return;
  S.ui.peeking = on; $("#mycup.covered")?.classList.toggle("peeking", on);
  if (on) SFX.lift(0.4);
  tell("peek", { on });
}
function remotePeek(id, on) { if (!S.v) return; PEEK[id] = on ? Date.now() + 6000 : 0; render(); if (on) setTimeout(render, 6050); }
function remoteShake(id, done) { if (!S.v) return; SHAKING[id] = done ? 0 : Date.now() + 1500; render(); if (!done) setTimeout(render, 1550); }

// ---------------------------------------------------------------- shaking your cup
const NEED = 6; // wiggles needed for a proper shake
document.addEventListener("pointerdown", (e) => {
  if (e.button) return;
  if (e.target.closest("[data-peek]")) { e.preventDefault(); setPeek(true); }
  const g = e.target.closest("[data-cupgrab]"); if (!g || g.classList.contains("slamming") || S.ui.drag) return;
  e.preventDefault(); try { g.setPointerCapture(e.pointerId); } catch {}
  const box = $("#mycup"), n = me()?.dice.length || 5, r = S.v.round;
  if (S.ui.inCup?.round !== r) S.ui.inCup = { round: r, set: [] };
  const full = S.ui.inCup.set.length >= n; box.classList.add("held"); box.classList.toggle("scooped", full);
  // where each loose die actually sits, measured from the screen (the layout changes with how many dice you have)
  const k = stageScale(), gr = g.getBoundingClientRect(), gx = gr.left + gr.width / 2, spans = [...box.querySelectorAll(".loose span")];
  const dieX = spans.map((sp) => { const q = sp.getBoundingClientRect(); return (q.left + q.width / 2 - gx) / k; });
  S.ui.drag = { el: g, box, spans, n, dieX, id: e.pointerId, x0: e.clientX, y0: e.clientY, lastX: e.clientX, dir: 0, travel: 0, energy: 0, lastBeat: 0, tilt: full ? 0 : 70, phase: full ? "shake" : "scoop" };
  moveCup(S.ui.drag, 0, 0, 0);
});
function moveCup(D, x, y, r) { // the cup chases the pointer smoothly rather than snapping to it
  D.tgt = { x, y: y - 26, r }; D.cur ||= { ...D.tgt }; if (D.raf) return;
  const step = () => {
    if (S.ui.drag !== D) { D.raf = 0; return; }
    const c = D.cur, t = D.tgt; c.x += (t.x - c.x) * 0.32; c.y += (t.y - c.y) * 0.32; c.r += (t.r - c.r) * 0.22;
    D.el.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px) rotate(${c.r.toFixed(1)}deg)`;
    if (D.phase === "scoop") scoop(D);
    D.raf = requestAnimationFrame(step);
  };
  D.raf = requestAnimationFrame(step);
}
function scoop(D) { // dice drop in as the cup passes over them
  D.dieX.forEach((x, i) => {
    if (S.ui.inCup.set.includes(i) || Math.abs(D.cur.x - x) > 60) return;
    S.ui.inCup.set.push(i); D.spans[i].classList.add("in"); SFX.clink();
  });
  if (S.ui.inCup.set.length >= D.n) { D.phase = "shake"; D.box.classList.add("scooped"); D.travel = 0; D.dir = 0; }
}
document.addEventListener("pointermove", (e) => {
  const D = S.ui.drag; if (!D || e.pointerId !== D.id) return;
  if (!D.el.isConnected) { S.ui.drag = null; return; } // the round moved on without us
  const k = stageScale(), reach = Math.min(250, L.W / 2 - 60), dx = Math.max(-reach, Math.min(reach, (e.clientX - D.x0) / k)), dy = Math.max(-50, Math.min(20, (e.clientY - D.y0) / k));
  const vx = (e.clientX - D.lastX) / k, dir = Math.sign(vx); D.lastX = e.clientX;
  if (D.phase === "scoop") {
    if (Math.abs(vx) > 0.5) D.tilt += ((vx > 0 ? 75 : -75) - D.tilt) * 0.35; // lean the mouth the way you're moving
    return moveCup(D, dx, dy + 24, D.tilt);
  }
  if (dir && dir !== D.dir) {
    if (D.travel > 10) {
      D.energy++; SFX.rattleHit();
      if (Date.now() - D.lastBeat > 500) { D.lastBeat = Date.now(); tell("shake", { done: false }); }
      if (D.energy === NEED) SFX.ready();
    }
    D.dir = dir; D.travel = 0;
  }
  D.travel += Math.abs(vx);
  moveCup(D, dx * 0.6, dy * 0.6, Math.max(-18, Math.min(18, vx * 1.1)));
  D.el.querySelector(".fill").style.strokeDashoffset = 100 - Math.min(100, (100 * D.energy) / NEED);
  D.box.classList.toggle("ready", D.energy >= NEED);
});
function endDrag(e) {
  if (S.ui.peeking) setPeek(false);
  const D = S.ui.drag; if (!D || (e && e.pointerId !== D.id)) return; S.ui.drag = null; if (!D.el.isConnected) return;
  D.box.classList.remove("held");
  if (D.phase === "shake" && D.energy >= NEED) return slamDown(D.el);
  D.el.style.transform = ""; D.box.classList.remove("ready"); D.el.querySelector(".fill").style.strokeDashoffset = 100;
}
function slamDown(el) { // flip the cup mouth-down onto the table
  const round = S.v.round, colour = me().colour, still = () => S.v?.round === round && S.v.status === "bidding";
  store.set("perudo_shook", true);
  el.style.transform = ""; el.classList.add("slamming", "slamA"); tell("shake", { done: true });
  // halfway over, when it's side-on, swap the open cup for the mouth-down one so it lands in the same perspective it's lifted in
  setTimeout(() => { const sv = el.querySelector("svg.cupup"); if (sv) sv.outerHTML = cupMine(colour).replace("cup mine", "cupup"); el.classList.remove("slamA"); void el.offsetWidth; el.classList.add("slamB"); }, 300);
  setTimeout(() => { if (still()) { SFX.slam(); kick("thump"); } }, 470);
  setTimeout(() => { if (still()) { S.ui.shakenRound = round; session.set("perudo_shaken", shakenKey()); render(); } }, 760);
}
function autoShake() { // from the keyboard: the same shake, done for you
  const box = $("#mycup.pickup"), el = box?.querySelector("[data-cupgrab]"); if (!el || box.classList.contains("auto") || el.classList.contains("slamming")) return;
  box.querySelectorAll(".loose span").forEach((sp) => sp.classList.add("in")); box.classList.add("scooped", "auto");
  [0, 160, 320, 480, 640].forEach((t) => setTimeout(SFX.rattleHit, 300 + t)); tell("shake", { done: false });
  setTimeout(() => { if (el.isConnected) { box.classList.remove("auto"); slamDown(el); } }, 1150);
}
document.addEventListener("pointerup", endDrag);
document.addEventListener("pointercancel", endDrag);
addEventListener("blur", () => S.ui.peeking && setPeek(false));

// ---------------------------------------------------------------- actions
const act = {
  bid: (q, f) => S.mode === "demo" ? demoAct(() => E.applyBid(S.demo.game, "me", q, f)) : rpc("place_bid", { p_qty: q, p_face: f }),
  dudo: () => S.mode === "demo" ? demoAct(() => E.applyDudo(S.demo.game, "me")) : rpc("call_dudo", {}),
  lift: () => S.mode === "demo" ? demoLift("me") : rpc("reveal_cup", {}),
  liftAll: () => rpc("reveal_all", {}),
  next: () => S.mode === "demo" ? demoNext() : rpc("next_round", { p_round: S.v.round }),
  again: () => S.mode === "demo" ? startDemo() : rpc("start_game", {}),
};
async function placeBid() { // hide the controls straight away, bring them back if the server says no
  const { qty, face } = S.ui.sel, key = S.ui.selKey; if (E.bidError(S.v.bid, qty, face, S.v.totalDice)) return;
  SFX.bid(); if (S.mode === "online") { S.ui.sentKey = key; render(); }
  const ok = await act.bid(qty, face); if (ok === false && S.ui.sentKey === key) { S.ui.sentKey = null; render(); }
}
async function dudo() {
  if (!(S.ui.dudoArm > Date.now())) { S.ui.dudoArm = Date.now() + 3000; render(); return setTimeout(() => { if (S.ui.dudoArm && S.ui.dudoArm <= Date.now()) { S.ui.dudoArm = 0; render(); } }, 3050); }
  const key = S.ui.selKey; S.ui.dudoArm = 0; if (S.mode === "online") { S.ui.sentKey = `${S.ui.game}-${S.v.round}-${S.v.history.length}`; render(); }
  if ((await act.dudo()) === false) { S.ui.sentKey = null; render(); }
}
function step(d) { // change the number, keeping the chosen face legal
  const s = S.ui.sel, v = S.v, q = s.qty + d; if (q < 1 || q > v.totalDice || ![1, 2, 3, 4, 5, 6].some((f) => !E.bidError(v.bid, q, f, v.totalDice))) return;
  s.qty = q; if (E.bidError(v.bid, q, s.face, v.totalDice)) s.face = [2, 3, 4, 5, 6, 1].find((f) => !E.bidError(v.bid, q, f, v.totalDice)); S.ui.dudoArm = 0; render();
}
function setLook(change) {
  Object.assign(S.look, change); store.set("perudo_look", S.look);
  if (S.mode === "online" && me()) { Object.assign(me(), S.look); clearTimeout(setLook.t); setLook.t = setTimeout(sendLook, 250); S.online.mine = Date.now(); }
  render();
}
const sendLook = () => sb.rpc("set_look", { p_code: S.code, p_client: S.client, p_animal: S.look.animal, p_colour: S.look.colour });
function needName() { if (S.name.trim()) return true; toast("Enter your name first"); $("#nm")?.focus(); return false; }
async function enterRoom(code) { // take a seat, or watch if the game's already going
  const { error } = await sb.rpc("join_room", { p_code: code, p_client: S.client, p_name: S.name.trim() });
  if (error && !/already started/.test(error.message)) return error.message;
  if (error) toast("That game's under way. You can watch, then join the next one", true);
  S.code = code; if (!error) await sendLook();
}
let busy = false; // ignore a second press while the first is still on its way
const once = async (fn) => { if (busy) return; busy = true; try { await fn(); } finally { busy = false; } };

const CLICK = {
  "q-": () => step(-1), "q+": () => step(1), bid: placeBid, dudo,
  lift: () => once(act.lift), liftall: () => once(act.liftAll), next: () => once(act.next), again: () => once(act.again), start: () => once(act.again),
  "ani-prev": () => setLook({ animal: ANIMAL_IDS[(ANIMAL_IDS.indexOf(S.look.animal) + ANIMAL_IDS.length - 1) % ANIMAL_IDS.length] }),
  "ani-next": () => setLook({ animal: ANIMAL_IDS[(ANIMAL_IDS.indexOf(S.look.animal) + 1) % ANIMAL_IDS.length] }),
  "join-open": () => { S.ui.joining = S.ui.focusCode = true; render(); }, "join-close": () => { S.ui.joining = false; render(); },
  music: () => { A.noMusic = !A.noMusic; store.set("perudo_nomusic", A.noMusic); render(); },
  sound: () => { A.muted = !A.muted; store.set("perudo_muted", A.muted); render(); },
  copy: async () => { const url = `${location.origin}${location.pathname}?room=${S.code}`; try { await navigator.clipboard.writeText(url); toast("Invite link copied, paste it in the Teams chat", true); } catch { prompt("Copy this invite link:", url); } },
  leave: async () => { if (S.mode === "online" && S.v?.status !== "lobby" && S.v?.status !== "finished" && amIn() && !(await ask("Leave the game? You'll be out.", "Leave"))) return; leaveRoom(); },
  "bots-": () => { S.demo.bots = Math.max(1, S.demo.bots - 1); render(); }, "bots+": () => { S.demo.bots = Math.min(11, S.demo.bots + 1); render(); },
  demo: () => { if (needName()) startDemo(); },
  create: () => needName() && once(async () => {
    const { data, error } = await sb.rpc("create_room", { p_client: S.client, p_name: S.name.trim(), p_calza: false, p_palifico: false });
    if (error) return toast(error.message); S.code = data; await sendLook(); enterOnline(data);
  }),
  join: () => needName() && once(async () => {
    const c = ($("#code")?.value || "").trim().toUpperCase(); if (c.length !== 4) return toast("Room codes are 4 letters");
    const err = await enterRoom(c); if (err) return toast(err); S.ui.joining = false; enterOnline(c);
  }),
  "join-room": () => needName() && once(async () => { const err = await enterRoom(S.code); if (err) return toast(err); S.online.sig = null; await refresh(); }),
};
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("button"); if (!b || b.disabled || b.closest("#ask")) return;
  if (ev.detail) b.blur(); // so keyboard shortcuts don't re-press whatever was clicked last
  const d = b.dataset;
  if (d.colour) return setLook({ colour: d.colour });
  if (d.face) { S.ui.sel.face = +d.face; S.ui.dudoArm = 0; return render(); }
  if (d.emote) return sendEmote(d.emote);
  if (d.kick) { const p = pById(d.kick); if (p && (await ask(`Remove ${p.name} from the game?`, "Remove"))) rpc("remove_player", { p_target: p.id }); return; }
  if (d.act?.startsWith("panel-")) { const p = d.act.slice(6); S.ui.panel = S.ui.panel === p ? null : p; return render(); }
  CLICK[d.act]?.();
});
document.addEventListener("pointerdown", (e) => { // soft click on buttons that don't make their own sound; and tapping away closes a panel
  const b = e.target.closest("button");
  if (b && !b.disabled && !b.closest("[data-peek]") && !["bid", "sound"].includes(b.dataset.act)) SFX.ui(b);
  if (S.ui.panel && !e.target.closest(".panelpop, [data-act^='panel-']")) { S.ui.panel = null; render(); }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "nm") { S.name = e.target.value; store.set("perudo_name2", S.name.trim()); }
  if (e.target.id === "code") { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); if (e.target.value.length === 4) CLICK.join(); }
});
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $("#ask")) return;
  const go = e.key === " " || e.key === "Enter", el = document.activeElement;
  if (e.target.id === "code") { if (e.key === "Enter") CLICK.join(); return; }
  if (e.target.nodeName === "INPUT") return;
  if (e.key === "Escape" && S.ui.panel) { S.ui.panel = null; return render(); }
  if (go && el?.closest("[data-cupgrab]")) { e.preventDefault(); return autoShake(); }
  if (go && el?.closest("[data-peek]")) { e.preventDefault(); return setPeek(true); }
  if (!S.v || el?.nodeName === "BUTTON") return;
  // on your turn: arrows (or 1–6) choose, Enter bids, D calls Dudo
  if ($(".dock")) {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); return step(e.key === "ArrowUp" ? 1 : -1); }
    const legal = [1, 2, 3, 4, 5, 6].filter((f) => !E.bidError(S.v.bid, S.ui.sel.qty, f, S.v.totalDice));
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); const i = legal.indexOf(S.ui.sel.face); S.ui.sel.face = legal[(i + (e.key === "ArrowRight" ? 1 : legal.length - 1)) % legal.length]; return render(); }
    if (legal.includes(+e.key)) { S.ui.sel.face = +e.key; return render(); }
    if (e.key === "Enter") return placeBid();
  }
  if (e.key.toLowerCase() === "d" && $("button.dudo:not(:disabled)")) return dudo();
  if (e.key === "Enter") $(".action")?.click();
});
document.addEventListener("keyup", (e) => { if ((e.key === " " || e.key === "Enter") && S.ui.peeking) setPeek(false); });

async function leaveRoom() { if (S.mode === "online" && S.code) sb.rpc("leave_room", { p_code: S.code, p_client: S.client }).then(() => {}); leave(); }
function leave() {
  stopDemo(); stopReveal(); if (S.online.channel) sb.removeChannel(S.online.channel);
  S.mode = null; S.v = null; S.code = null; S.online = { sig: null, channel: null, live: false, asked: 0, shown: 0, here: null, gone: {} };
  Object.assign(S.ui, { revealKey: null, bidKey: null, joining: false, outOrder: null }); resetRoundUI();
  document.title = "Perudo"; history.replaceState(null, "", location.pathname); render();
}

// ---------------------------------------------------------------- practice mode (all in the browser)
const P = E.PERSONALITIES;
const ROSTER = [["Abuela", P.cautious], ["Capitán", P.bold], ["La Zorra", P.shrewd], ["Pablo", P.steady], ["Rosa", P.bold], ["Don Miguel", P.cautious],
  ["Lucía", P.shrewd], ["Tío Pepe", P.steady], ["Marisol", P.bold], ["Inés", P.cautious], ["Paco", P.shrewd]];
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const later = (fn, ms) => S.demo.timers.push(setTimeout(fn, ms)); // practice timers all stop together when you leave
function stopDemo() { clearTimeout(S.demo.timer); S.demo.timers.forEach(clearTimeout); S.demo.timers = []; }
function startDemo() {
  stopDemo(); stopReveal();
  const animals = shuffle(ANIMAL_IDS.filter((a) => a !== S.look.animal)), colours = shuffle(COLOURS.map((c) => c.id).filter((c) => c !== S.look.colour));
  const bots = shuffle(ROSTER).slice(0, S.demo.bots).map(([name, bot], i) => ({ id: "b" + i, name, bot, animal: animals[i % animals.length], colour: colours[i % colours.length] }));
  S.mode = "demo"; S.demo.game = E.createLocalGame([{ id: "me", name: S.name.trim() || "You", ...S.look }, ...bots]); S.demo.revealed = [];
  Object.assign(S.ui, { revealKey: null, bidKey: null }); history.replaceState(null, "", location.pathname); publishDemo(); botShakes();
}
function publishDemo() {
  const g = S.demo.game, iAmOut = g.players[0].diceCount === 0;
  setView({
    status: g.status, round: g.round, hostId: "me", meId: "me", turnId: g.turnId, bid: g.bid, history: [...g.history], lastResult: g.lastResult, winnerId: g.winnerId,
    totalDice: E.totalDiceOf(g), revealed: [...S.demo.revealed], startDice: g.startDice,
    players: g.players.map((p) => ({ id: p.id, name: p.name, seat: p.seat, diceCount: p.diceCount, animal: p.animal, colour: p.colour, dice: p.id === "me" || (iAmOut && g.status === "bidding") ? [...p.dice] : [] })),
  });
}
function demoAct(fn) { try { fn(); } catch (e) { toast(e.message); return false; } S.demo.revealed = []; publishDemo(); }
function demoLift(id) { if (!S.demo.revealed.includes(id)) { S.demo.revealed.push(id); publishDemo(); } }
function demoScheduleLifts(res) {
  const ids = res.players.map((p) => p.id), i0 = Math.max(0, ids.indexOf(res.caller)), order = [...ids.slice(i0), ...ids.slice(0, i0)].filter((id) => id !== "me");
  let t = T_CALL + 500; const f = Math.min(1, 6 / Math.max(1, order.length)); // whole table lifts within ~12s
  for (const id of order) { t += (1500 + Math.random() * 1300) * f; later(() => demoLift(id), t); }
}
function demoNext() { const g = S.demo.game; if (!g || g.status !== "reveal") return; stopDemo(); S.demo.revealed = []; E.startRound(g); publishDemo(); botShakes(); }
function botShakes() { for (const p of S.demo.game.players) if (p.bot && p.diceCount > 0) { const t = 300 + Math.random() * 2500; later(() => remoteShake(p.id), t); later(() => remoteShake(p.id), t + 700); } }
function demoTick() {
  const g = S.demo.game; if (!g || S.mode !== "demo") return; clearTimeout(S.demo.timer);
  const out = g.players[0].diceCount === 0, fast = store.get("perudo_fast", false);
  if (g.status === "reveal") { if (out && revealState()?.stage === "done") S.demo.timer = setTimeout(demoNext, 1500); return; }
  const bot = g.status === "bidding" && g.players.find((p) => p.id === g.turnId); if (!bot?.bot) return;
  const wait = fast ? 700 : out ? 2500 + Math.random() * 2500 : 10000 + Math.random() * 5000 + (g.history.length ? 0 : 2500); // they get on with it once you're only watching
  if (!fast && !out && Math.random() < 0.7) { const t = 1500 + Math.random() * 5000; later(() => remotePeek(bot.id, true), t); later(() => remotePeek(bot.id, false), t + 1800 + Math.random() * 1500); }
  S.demo.timer = setTimeout(() => {
    if (S.demo.game !== g || g.turnId !== bot.id) return;
    const mv = E.botMove({ myDice: bot.dice, totalDice: E.totalDiceOf(g), bid: g.bid, history: g.history, me: bot.id }, bot.bot);
    try { mv.type === "dudo" ? E.applyDudo(g, bot.id) : E.applyBid(g, bot.id, mv.qty, mv.face); } catch { E.applyDudo(g, bot.id); }
    PEEK[bot.id] = 0; S.demo.revealed = []; publishDemo();
  }, wait);
}
function demoEmotes(res) {
  const say = (id, from, t) => { if (id !== "me" && Math.random() < 0.6) later(() => showEmote(id, from[Math.floor(Math.random() * from.length)]), t); };
  say(res.loser, ["😱", "🙈", "🤔"], 300); say(res.loser === res.caller ? res.bidder : res.caller, ["😂", "🔥", "👏"], 700);
}

// ---------------------------------------------------------------- online mode (Supabase)
async function rpc(fn, args) {
  const { error } = await sb.rpc(fn, { p_code: S.code, p_client: S.client, ...args });
  if (error) { toast(error.message); refresh(); return false; }
  await refresh(); return true;
}
async function refresh() {
  if (S.mode !== "online" || !S.code) return;
  const code = S.code, n = ++S.online.asked, { data, error } = await sb.rpc("get_room", { p_code: code, p_client: S.client });
  if (error || S.code !== code || S.mode !== "online" || n < S.online.shown) return; // an older answer arriving late never overwrites a newer one
  S.online.shown = n;
  if (!data) { toast("That room doesn't exist"); return leave(); }
  const sig = JSON.stringify(data); if (sig === S.online.sig) return; S.online.sig = sig;
  const { room, players, bids } = data, mine = players.find((x) => x.id === S.client), between = room.status === "lobby" || room.status === "finished";
  if (mine && between) freeColour(players, mine);
  if (mine && Date.now() - (S.online.mine || 0) < 1500) Object.assign(mine, S.look); // still flicking through characters: don't bounce back
  const lr = room.last_result, sorted = (d) => [...d].sort((a, b) => a - b);
  setView({
    status: room.status, round: room.round, hostId: room.host_id, meId: S.client, turnId: room.turn_id,
    bid: room.bid_qty ? { qty: room.bid_qty, face: room.bid_face, by: room.bid_by } : null, history: bids.map((x) => ({ qty: x.qty, face: x.face, by: x.player_id })),
    lastResult: lr ? { ...lr, players: (lr.players || []).map((x) => ({ ...x, dice: sorted(x.dice) })) } : null,
    winnerId: room.winner_id, outOrder: room.out_order || [], revealed: room.revealed || [], startDice: room.start_dice || 5, totalDice: players.reduce((a, x) => a + Math.max(0, x.dice_count), 0),
    players: players.map((x, i) => ({ id: x.id, name: x.name, seat: room.status === "lobby" ? i : x.seat, diceCount: x.dice_count, left: x.left_game, animal: x.animal, colour: x.colour, dice: sorted(x.dice) })),
  });
}
function freeColour(players, mine) { // two players can't share a colour: whoever joined later moves to the first free one
  if (S.ui.recolouring || !players.slice(0, players.indexOf(mine)).some((x) => x.colour === mine.colour)) return;
  const taken = new Set(players.filter((x) => x !== mine).map((x) => x.colour)), free = COLOURS.find((c) => !taken.has(c.id)); if (!free) return;
  const was = COLOURS.find((c) => c.id === mine.colour)?.name || "That colour"; S.ui.recolouring = true; S.look = { ...S.look, colour: free.id };
  sendLook().then(() => { S.ui.recolouring = false; toast(`${was} was taken, so you're ${free.name.toLowerCase()}`, true); soon(); });
}
let refreshT; const soon = () => { clearTimeout(refreshT); refreshT = setTimeout(refresh, 60); };
function enterOnline(code) {
  S.mode = "online"; S.code = code.toUpperCase(); S.v = null; resetRoundUI(); Object.assign(S.ui, { revealKey: null, bidKey: null });
  const [c, r] = (session.get("perudo_shaken") || "").split(":"); if (c === S.code) S.ui.shakenRound = +r; // refreshed mid-round: your cup's already down
  history.replaceState(null, "", "?room=" + S.code); render();
  if (S.online.channel) sb.removeChannel(S.online.channel);
  const ch = S.online.channel = sb.channel("room-" + S.code, { config: { broadcast: { self: false }, presence: { key: S.client } } });
  for (const [table, col] of [["rooms", "code"], ["players", "room_code"], ["bids", "room_code"]]) ch.on("postgres_changes", { event: "*", schema: "public", table, filter: `${col}=eq.${S.code}` }, soon);
  ch.on("broadcast", { event: "emote" }, ({ payload }) => showEmote(payload.id, payload.e))
    .on("broadcast", { event: "peek" }, ({ payload }) => remotePeek(payload.id, payload.on))
    .on("broadcast", { event: "shake" }, ({ payload }) => remoteShake(payload.id, payload.done))
    .on("presence", { event: "sync" }, () => { S.online.here = new Set(Object.keys(ch.presenceState())); whoIsHere(); })
    .subscribe((status) => { if (S.online.channel !== ch) return; S.online.live = status === "SUBSCRIBED"; if (S.online.live) ch.track({ v: VERSION }); refresh(); });
}
// spot people whose browser has gone, so the table never waits on an empty chair
function whoIsHere() {
  const { here, gone, live } = S.online; if (!S.v || !here || !live || !here.has(S.client)) return;
  for (const p of S.v.players) if (here.has(p.id) || p.left) delete gone[p.id]; else gone[p.id] ||= Date.now();
}
setInterval(() => {
  if (S.mode !== "online" || !S.v || !S.online.live) return; whoIsHere();
  const sig = S.v.players.filter((p) => isAway(p.id)).map((p) => p.id).join(); if (sig !== S.ui.awaySig) { S.ui.awaySig = sig; render(); }
  // host vanished: the longest-seated player still here takes over
  const h = S.v.hostId; if (Date.now() - (S.online.gone[h] || Infinity) > 12000 && S.v.players.find((p) => !p.left && S.online.here?.has(p.id))?.id === S.client && Date.now() - (S.online.claimed || 0) > 5000) { S.online.claimed = Date.now(); rpc("claim_host", { p_host: h }); }
}, 1000);
function onlineAutoNext() { // the host's browser moves the round on if nobody presses the button
  const v = S.v; if (v?.status !== "reveal" || !isHost()) return;
  S.ui.nextT = setTimeout(() => { if (S.v?.status === "reveal" && S.v.round === v.round) rpc("next_round", { p_round: v.round }); }, 8000);
}
setInterval(() => { if (S.mode === "online" && (!S.online.live || document.visibilityState === "visible")) refresh(); }, 4000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });

// ---------------------------------------------------------------- start
render();
if (S.code) {
  const code = S.code; if (S.name.trim()) { const err = await enterRoom(code); if (err) toast(err); }
  enterOnline(code);
}
