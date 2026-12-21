import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import * as E from "./engine.js?v=72";
import { ANIMALS, ANIMAL_IDS, animalSVG, COLOURS, contrastInk } from "./characters.js?v=72";

const sb = createClient("https://rmcenucagotojuqxwubz.supabase.co", "sb_publishable_Zx0i6vF6YkRfl-HB6JTrnw_Pn3tYo9I");
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

// one player per browser tab: the first tab keeps the saved ID (so a refresh rejoins the same seat),
// any extra tab open at the same time gets its own ID, so two tabs can play against each other
function tabClient() {
  const ss = (() => { try { return window.sessionStorage; } catch { return null; } })();
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => ((Math.random() * 16) | 0).toString(16)));
  let base; try { base = JSON.parse(localStorage.getItem("perudo_client2")); } catch {}
  if (!base) { base = uuid(); try { localStorage.setItem("perudo_client2", JSON.stringify(base)); } catch {} }
  const tab = ss?.getItem("perudo_tab") || uuid(); ss?.setItem("perudo_tab", tab);
  let id = ss?.getItem("perudo_tabclient");
  if (!id) {
    let lock = null; try { lock = JSON.parse(localStorage.getItem("perudo_lock")); } catch {}
    id = lock && lock.tab !== tab && Date.now() - lock.ts < 6000 ? uuid() : base;
    ss?.setItem("perudo_tabclient", id);
  }
  if (id === base) { const beat = () => { try { localStorage.setItem("perudo_lock", JSON.stringify({ tab, ts: Date.now() })); } catch {} }; beat(); setInterval(beat, 2000); }
  return id;
}
const S = {
  client: tabClient(),
  name: store.get("perudo_name2", ""),
  look: store.get("perudo_look", { animal: "fox", colour: "#e4572e" }),
  muted: store.get("perudo_muted", false),
  noMusic: store.get("perudo_nomusic", false),
  odds: store.get("perudo_odds", false),
  mode: null, code: new URLSearchParams(location.search).get("room")?.toUpperCase() || null,
  v: null,
  online: { sig: null, channel: null, live: false },
  demo: { game: null, bots: 4, timer: null, revealed: [], liftTimers: [] },
  ui: { sel: null, selKey: null, dudoArm: 0, reveal: null, revealKey: null, bidAt: 0, bidKey: null, turnSeen: null, view: null, roundAt: 0 },
};

const app = document.getElementById("app"), top = document.getElementById("top");
// stay up to date: if a newer version has been published, reload on the menu, or say so in a game
const VERSION = 72;
async function checkVersion() {
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" }); if (!r.ok) return;
    const { v } = await r.json();
    if (v > VERSION) { if (!S.mode) location.reload(); else if (!S.ui.updateSaid) { S.ui.updateSaid = true; toast("There's an update: refresh the page after this game", true); } }
  } catch {}
}
checkVersion(); setInterval(checkVersion, 60000);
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
// cups drawn in perspective. k = how round the ellipses look (how steeply you look down on it):
// other players' cups are across the table, seen fairly side-on (k .3); your own is right under you, seen from above (k .58)
function cupSVG(c, k, upright, cls) {
  const W = 60, rTop = 14.5, rBot = 24, h = 42 * Math.sqrt(1 - k * k) + 2;
  const rN = upright ? rBot : rTop, rF = upright ? rTop : rBot; // radius at the top of the drawing, and at the bottom (on the felt)
  const yT = 3 + rN * k, yB = yT + h, H = Math.ceil(yB + rF * k + 6), cx = W / 2;
  const at = (t) => ({ r: rN + (rF - rN) * t, y: yT + h * t });
  const front = (t, sw, col) => { const { r, y } = at(t); return `<path d="M${cx - r} ${y} A${r} ${r * k} 0 0 0 ${cx + r} ${y}" stroke="${col}" stroke-width="${sw}" fill="none"/>`; };
  const body = `M${cx - rN} ${yT} L${cx - rF} ${yB} A${rF} ${rF * k} 0 0 0 ${cx + rF} ${yB} L${cx + rN} ${yT} Z`;
  const shadow = `<ellipse cx="${cx}" cy="${yB + 2}" rx="${rF + 4}" ry="${(rF + 4) * k + 1.5}" fill="url(#cupShadow)"/>`;
  const sides = `<path d="${body}" fill="${c}"/><path d="${body}" fill="url(#cupSide)"/>`;
  const top = upright
    ? `<ellipse cx="${cx}" cy="${yT}" rx="${rN}" ry="${rN * k}" fill="${c}"/><ellipse cx="${cx}" cy="${yT + rN * k * 0.12}" rx="${rN - 2.4}" ry="${(rN - 2.4) * k}" fill="url(#cupInside)"/><ellipse cx="${cx}" cy="${yT}" rx="${rN}" ry="${rN * k}" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1"/>`
    : `<ellipse cx="${cx}" cy="${yT}" rx="${rN}" ry="${rN * k}" fill="${c}"/><ellipse cx="${cx}" cy="${yT}" rx="${rN}" ry="${rN * k}" fill="url(#cupTop)"/><ellipse cx="${cx}" cy="${yT}" rx="${rN}" ry="${rN * k}" fill="none" stroke="rgba(0,0,0,.25)" stroke-width=".8"/>`;
  const bands = upright
    ? front(0.2, 3.2, "rgba(0,0,0,.30)") + front(0.27, 1.1, "rgba(255,255,255,.28)")
    : front(0.78, 3.2, "rgba(0,0,0,.30)") + front(0.86, 1.1, "rgba(255,255,255,.30)") + front(0.15, 2, "rgba(0,0,0,.22)") + front(1, 1.4, "rgba(0,0,0,.35)");
  return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${shadow}${sides}${bands}${top}</svg>`;
}
const cup = (c) => cupSVG(c, 0.3, false, "cup");          // across the table
const cupMine = (c) => cupSVG(c, 0.58, false, "cup mine"); // yours, upside down in front of you
const cupUp = (c) => cupSVG(c, 0.62, true, "cupup");       // yours, held open while you scoop and shake
const SVG_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="cupSide" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".18" stop-color="#fff" stop-opacity=".30"/><stop offset=".34" stop-color="#fff" stop-opacity=".06"/><stop offset=".7" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>
  <linearGradient id="cupTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".6" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".15"/></linearGradient>
  <radialGradient id="cupInside" cx=".5" cy=".7" r=".7"><stop offset="0" stop-color="#050302"/><stop offset=".75" stop-color="#1a120d"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></radialGradient>
  <radialGradient id="cupShadow"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".6" stop-color="#000" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs></svg>`;
const faceHTML = (p, mood = "", cls = "") => `<div class="face ${cls}" style="--c:${p.colour}">${animalSVG(p.animal, mood)}</div>`;

// ---------------------------------------------------------------- sound (quiet, mutable)
let actx;
// recorded sound clips (fall back to the synth versions until loaded)
const CLIPS = {};
function loadClip(name, url) {
  fetch(url).then((r) => r.arrayBuffer()).then((ab) => {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    return actx.decodeAudioData(ab);
  }).then((b) => { CLIPS[name] = b; if (name === "ambience" || name === "music") syncAmbience(); }).catch(() => {});
}
function playSlice(buf, dur, vol = 1) { // a random stretch of a clip, softly faded at both ends
  if (S.muted) return;
  try {
    if (actx.state === "suspended") actx.resume();
    const len = Math.min(dur, buf.duration), off = Math.random() * Math.max(0, buf.duration - len), now = actx.currentTime;
    const src = actx.createBufferSource(), g = actx.createGain(); src.buffer = buf;
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.setValueAtTime(vol, now + Math.max(0.02, len - 0.05)); g.gain.linearRampToValueAtTime(0, now + len);
    src.connect(g).connect(actx.destination); src.start(now, off, len);
  } catch {}
}
let clipsAsked = false;
const CLIP_FILES = ["shake", "slam", "slap", "sting", "voice1", "voice2", "voice3", "lift", "die1", "die2", "die3", "turn", "win", "gamewin", "ready", "made", "out", "chip", "join", "ambience", "music", "lose", "start", "tick", "flick", "press", "pop", "shake1"];
function wantClips() { if (clipsAsked) return; clipsAsked = true; CLIP_FILES.forEach((n) => loadClip(n, `./sounds/${n}.mp3?v=72`)); }
const LOOPS = { ambience: 0.06, music: 0.07 }, loops = {};
function syncAmbience() { // tavern chatter and music, looping quietly while at a table; off on the menu or when muted
  for (const [name, vol] of Object.entries(LOOPS)) {
    const want = !!(S.mode && !S.muted && CLIPS[name] && !(name === "music" && S.noMusic));
    try {
      if (want && !loops[name]) {
        if (actx.state === "suspended") actx.resume();
        const src = actx.createBufferSource(), g = actx.createGain(), now = actx.currentTime;
        src.buffer = CLIPS[name]; src.loop = true; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(vol, now + (name === "music" ? 8 : 2.5));
        src.connect(g).connect(actx.destination); src.start(); loops[name] = { src, g };
      } else if (!want && loops[name]) {
        const { src, g } = loops[name], now = actx.currentTime; delete loops[name];
        g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0, now + 0.6); src.stop(now + 0.7);
      }
    } catch {}
  }
}
function duck(secs, to = 0.3) { // lower the music and chatter under a big sound, then bring them back
  try {
    const now = actx.currentTime;
    for (const [name, l] of Object.entries(loops)) {
      const full = LOOPS[name], g = l.g.gain;
      g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(full * to, now + 0.15); g.setValueAtTime(full * to, now + secs); g.linearRampToValueAtTime(full, now + secs + 1.2);
    }
  } catch {}
}
// soft click on every button, except ones that already make their own sound
document.addEventListener("pointerdown", (e) => {
  const b = e.target.closest?.("button, .swatch, [data-act]"); if (!b || b.disabled) return;
  if (b.closest("[data-cupgrab], [data-peek]") || ["bid", "sound"].includes(b.dataset.act)) return;
  SFX.ui(b);
});
function playClip(name, vol = 1, { rate = 1, delay = 0 } = {}) { // returns false if the clip isn't loaded yet
  const buf = CLIPS[name]; if (!buf) return false; if (S.muted) return true;
  try {
    if (actx.state === "suspended") actx.resume();
    const src = actx.createBufferSource(), g = actx.createGain(); src.buffer = buf; src.playbackRate.value = rate; g.gain.value = vol;
    src.connect(g).connect(actx.destination); src.start(actx.currentTime + delay);
  } catch {}
  return true;
}
const voiceFor = (id) => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0; return "voice" + (1 + (Math.abs(h) % 3)); };
document.addEventListener("pointerdown", wantClips, { once: true });
document.addEventListener("keydown", wantClips, { once: true });

function noise(dur) { // dice rattling in a cup: wooden clacks over a low cup rumble
  if (S.muted) return;
  if (CLIPS.shake) return playSlice(CLIPS.shake, Math.max(0.16, dur), 0.9);
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const sr = actx.sampleRate, n = Math.floor(sr * dur), buf = actx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    let b = 0; // cup body: soft brown noise that swells and fades
    for (let i = 0; i < n; i++) { const t = i / n; b = (b + (Math.random() * 2 - 1) * 0.04) * 0.985; d[i] = b * 2.2 * Math.sin(Math.PI * Math.min(1, t * 1.4)) * (1 - t * 0.5); }
    const hits = Math.max(3, Math.round(dur * 34)); // dice knocking into each other and the cup wall
    for (let h = 0; h < hits; h++) {
      const at = Math.floor(Math.random() * (n - sr * 0.03)), f = 700 + Math.random() * 1500, f2 = f * (2.3 + Math.random() * 0.6);
      const amp = 0.25 + Math.random() * 0.45, len = Math.floor(sr * 0.028);
      for (let i = 0; i < len; i++) {
        const t = i / sr, env = Math.exp(-t * 170);
        d[at + i] += amp * env * (0.7 * Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f2 * t) + (i < sr * 0.002 ? (Math.random() * 2 - 1) * 0.8 : 0));
      }
    }
    const src = actx.createBufferSource(), lp = actx.createBiquadFilter(), low = actx.createBiquadFilter(), g = actx.createGain();
    lp.type = "lowpass"; lp.frequency.value = 3800; low.type = "lowshelf"; low.frequency.value = 300; low.gain.value = 6; g.gain.value = 0.32;
    src.buffer = buf; src.connect(low).connect(lp).connect(g).connect(actx.destination); src.start();
  } catch {}
}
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
  turn: () => playClip("turn", 0.7) || beep([[660, 0.12], [880, 0.18]]),
  bid: () => playClip("chip", 0.8, { rate: 0.9 + Math.random() * 0.25 }) || beep([[520, 0.06, "triangle"]]),
  dudo: (caller) => { duck(3.2); if (!playClip("slap", 0.55)) return beep([[110, 0.18, "square"], [70, 0.35, "sawtooth"]]); playClip(voiceFor(caller), 0.75, { delay: 0.05 }); playClip("sting", 0.25, { delay: 0.75 }); },
  lift: (vol = 0.8) => playClip("lift", vol, { rate: 0.92 + Math.random() * 0.16 }) || beep([[300 + Math.random() * 120, 0.06, "triangle"]]),
  good: () => (duck(1.2), playClip("win", 0.6)) || beep([[523, 0.1], [659, 0.1], [784, 0.2]]),
  bad: () => (duck(3), playClip("lose", 0.6)) || beep([[392, 0.15], [311, 0.3]]),
  gameWin: () => (duck(2.3, 0.15), playClip("gamewin", 0.7)) || beep([[523, 0.12], [659, 0.12], [784, 0.12], [1046, 0.3]]),
  count: (i) => playClip(["die1", "die2", "die3"][Math.floor(Math.random() * 3)], 0.8, { rate: Math.pow(2, Math.min(i, 12) / 24) }) || beep([[440 * Math.pow(2, Math.min(i, 24) / 12), 0.07, "triangle"]]),
  rattle: () => noise(0.5),
  rattleHit: () => (me()?.diceCount === 1 && CLIPS.shake1 && !S.muted ? playSlice(CLIPS.shake1, 0.22, 0.9) : noise(0.13)),
  slam: () => playClip("slam", 0.9) || (beep([[80, 0.09, "sine"], [52, 0.22, "sine"]]), noise(0.07)),
  clink: () => playClip(["die1", "die2", "die3"][Math.floor(Math.random() * 3)], 0.45, { rate: 1.1 + Math.random() * 0.2 }) || beep([[1800 + Math.random() * 600, 0.04, "triangle"]]),
  ui: (b) => { // each kind of button has its own sound
    const act = b.dataset?.act || "", r = 0.96 + Math.random() * 0.08;
    const [name, vol, rate] =
      act === "ani-prev" || act === "ani-next" ? ["flick", 0.5, r] :
      act === "bots+" || act === "q+" ? ["tick", 0.45, 1.2 * r] :
      act === "bots-" || act === "q-" ? ["tick", 0.45, 0.85 * r] :
      b.classList.contains("swatch") ? ["pop", 0.4, r] :
      b.dataset?.face ? ["tick", 0.35, 1.05 * r] :
      b.classList.contains("ib") || b.classList.contains("iconbtn") || ["leave", "rules", "help", "close", "emote", "music"].includes(act) ? ["tick", 0.35, 0.7 * r] :
      ["press", 0.55, r];
    return playClip(name, vol, { rate }) || beep([[1400, 0.025, "triangle"]]);
  },
  start: () => (duck(1.8), playClip("start", 0.7)),
  ready: () => playClip("ready", 0.8) || beep([[988, 0.08], [1319, 0.14]]),
  made: () => playClip("made", 0.55) || beep([[1319, 0.12, "triangle"]]),
  out: () => playClip("out", 0.8),
  join: () => playClip("join", 0.7) || beep([[784, 0.08], [1046, 0.1]]),
};

// ---------------------------------------------------------------- view helpers
const V = () => S.v;
const me = () => S.v?.players.find((p) => p.id === S.v.meId);
const pById = (id) => S.v?.players.find((p) => p.id === id);
const nm = (id) => (id === S.v?.meId ? "You" : esc(pById(id)?.name ?? "Someone"));
const colourOf = (id) => pById(id)?.colour ?? "#888";
const amIn = () => (me()?.diceCount ?? 0) > 0;
const matches = (d, res) => d === res.face || (res.face !== 1 && d === 1);

function resetRoundUI() {
  Object.assign(S.ui, { shakenRound: null, inCup: null, looseFor: null, sel: null, selKey: null, turnSeen: null, rattledRound: null });
}
function setView(v) {
  const prev = S.v; S.v = v;
  const hk = v.bid ? `${v.round}-${v.bid.qty}-${v.bid.face}-${v.bid.by}` : null;
  if (hk && hk !== S.ui.bidKey) { S.ui.bidKey = hk; S.ui.bidAt = Date.now(); if (prev) SFX.bid(); setTimeout(render, 4600); }
  const r = v.lastResult, rk = r ? (r.id || `${v.round}-${r.caller}-${r.qty}-${r.face}-${r.actual}`) : null;
  const newGame = v.status === "bidding" && (prev ? (prev.status === "finished" || prev.status === "lobby" || v.round < prev.round) : v.round <= 1 && v.history.length === 0);
  if (newGame) { if (prev) resetRoundUI(); SFX.start(); }
  // remember the order people are knocked out, for the podium at the end
  if (newGame || !S.ui.outOrder) S.ui.outOrder = [];
  if (prev) for (const p of v.players) { const q = prev.players.find((x) => x.id === p.id); if (q && q.diceCount > 0 && p.diceCount === 0 && !S.ui.outOrder.includes(p.id)) S.ui.outOrder.push(p.id); }
  if ((v.status === "bidding" || !r) && S.ui.reveal) { S.ui.reveal = null; clearInterval(S.ui.revealTimer); clearTimeout(S.ui.liftAllT); }
  if (r && (v.status === "reveal" || v.status === "finished") && rk !== S.ui.revealKey) startReveal(rk, r);
  if (prev && S.mode === "online" && (v.status === "lobby" || v.status === "finished") && v.players.length > prev.players.length) SFX.join();
  const myTurn = v.status === "bidding" && v.turnId === v.meId;
  if (v.status === "bidding" && v.history.length === 0 && S.ui.rattledRound !== v.round + "-" + (v.lastResult?.id || v.lastResult?.actual || "")) { S.ui.rattledRound = v.round + "-" + (v.lastResult?.id || v.lastResult?.actual || ""); S.ui.roundAt = Date.now(); if (prev) SFX.rattle(); }
  if (myTurn && S.ui.turnSeen !== `${v.round}-${v.history.length}`) { S.ui.turnSeen = `${v.round}-${v.history.length}`; if (prev) SFX.turn(); }
  document.title = myTurn ? "● Your turn – Perudo" : "Perudo";
  render();
  if (S.mode === "demo") demoTick();
}

// ---------------------------------------------------------------- reveal: each player lifts their own cup
const T_CALL = 1900, T_VERDICT = 4500, FLY_DUR = 1000, T_FLY = 1300, T_GAP = 380;
function startReveal(key, res) {
  clearTimeout(S.ui.liftAllT);
  if (S.mode === "online" && S.v?.hostId === S.v?.meId) S.ui.liftAllT = setTimeout(() => { const st = revealState(); if (S.ui.revealKey === key && st?.stage === "open") rpc("reveal_all", {}); }, 20000);
  const stg = document.getElementById("stage"); if (stg) { stg.classList.remove("slam"); void stg.offsetWidth; stg.classList.add("slam"); }
  S.ui.revealKey = key; S.ui.reveal = { res, start: Date.now(), verdictAt: null, sig: "" };
  // if you wander off (e.g. back to Teams), your own cup lifts itself after 25s so the round never waits on you
  clearTimeout(S.ui.autoLiftT);
  if (S.mode === "online" && res.players.some((x) => x.id === S.v?.meId))
    S.ui.autoLiftT = setTimeout(() => { const st = revealState(); if (S.ui.revealKey === key && st?.stage === "open" && !st.lifted.includes(S.v?.meId)) act.lift(); }, 25000);
  SFX.dudo(res.caller);
  if (S.mode === "demo") demoScheduleLifts(res);
  clearInterval(S.ui.revealTimer);
  S.ui.revealTimer = setInterval(() => {
    const st = revealState(); if (!st) return clearInterval(S.ui.revealTimer);
    const sig = `${st.stage}-${st.lifted.length}`;
    if (sig !== S.ui.reveal.sig) {
      const prevLifted = +(S.ui.reveal.sig.split("-")[1] || 0);
      if (st.lifted.length > prevLifted) { SFX.lift(); const c = countNow(); for (let i = S.ui.reveal.ticked || 0; i < c; i++) { const at = FAN_HOLD + FLY_DUR * 0.72 + (i - (S.ui.reveal.ticked || 0)) * T_GAP; setTimeout(() => SFX.count(i), at); if (i + 1 === res.qty) setTimeout(SFX.made, at + 90); } S.ui.reveal.ticked = c; }
      if (st.stage === "verdict" && !S.ui.reveal.sounded) {
        S.ui.reveal.sounded = true; res.loser === S.v?.meId ? SFX.bad() : SFX.good();
        if (pById(res.loser)?.diceCount === 0) setTimeout(SFX.out, 900);
        if (S.mode === "demo") demoEmotes(res);
      }
      S.ui.reveal.sig = sig; render();
    }
    if (st.stage === "done") { clearInterval(S.ui.revealTimer); if (S.v?.status === "finished" && S.ui.fanfareFor !== key) { S.ui.fanfareFor = key; SFX.gameWin(); } render(); if (S.mode === "demo") demoTick(); else onlineAutoNext(); }
  }, 80);
}
// cups lift one at a time, in the order people pressed: if two go at once, the second waits its turn
const LIFT_SHOW = 900, LIFT_PAUSE = 700, FAN_HOLD = 1100; // FAN_HOLD: how long the fanned-out dice sit before the counted ones are picked out
function shownLifts(R) {
  R.shown ||= []; R.liftedAt ||= {}; R.nextAt ||= 0;
  const ids = R.res.players.map((p) => p.id), raw = (S.v.revealed || []).filter((id) => ids.includes(id));
  const next = raw.find((id) => !R.shown.includes(id));
  if (next && Date.now() >= R.nextAt && Date.now() - R.start >= T_CALL) {
    R.shown.push(next); R.liftedAt[next] = Date.now();
    const n = R.res.players.find((p) => p.id === next).dice.filter((d) => matches(d, R.res)).length;
    const f = Math.max(0.55, Math.min(1, 6 / ids.length)); // big tables keep moving
    R.nextAt = Date.now() + FAN_HOLD + (n ? (n - 1) * T_GAP + FLY_DUR : 0) + LIFT_PAUSE * f;
  }
  return R.shown;
}
function countNow() {
  const R = S.ui.reveal; if (!R || !S.v) return 0;
  const shown = shownLifts(R);
  return R.res.players.filter((p) => shown.includes(p.id)).reduce((a, p) => a + p.dice.filter((d) => matches(d, R.res)).length, 0);
}
function revealState() {
  const R = S.ui.reveal; if (!R || !S.v) return null;
  const ids = R.res.players.map((p) => p.id), t = Date.now() - R.start;
  const lifted = t < T_CALL ? [] : [...shownLifts(R)];
  if (t < T_CALL) return { stage: "call", lifted: [], t };
  const counted = R.res.players.filter((p) => lifted.includes(p.id)).reduce((a, p) => a + p.dice.filter((d) => matches(d, R.res)).length, 0);
  // the bid is made as soon as enough dice are showing; a short count waits for every cup
  if (lifted.length < ids.length && counted < R.res.qty) return { stage: "open", lifted, t };
  if (!R.verdictAt) { // let the last cup's dice finish flying in before the result
    const lastId = lifted[lifted.length - 1], lp = R.res.players.find((p) => p.id === lastId);
    const n = lp ? lp.dice.filter((d) => matches(d, R.res)).length : 0;
    R.verdictAt = Math.max(Date.now() + 300, (R.liftedAt?.[lastId] || Date.now()) + FAN_HOLD + (n ? (n - 1) * T_GAP + FLY_DUR : 0) + 400);
  }
  if (Date.now() < R.verdictAt) return { stage: "settle", lifted, t };
  return { stage: Date.now() - R.verdictAt < T_VERDICT ? "verdict" : "done", lifted, t };
}

// ---------------------------------------------------------------- layout: a fixed 1440x900 stage, scaled to fit
const LAYOUTS = {
  land: { W: 1440, H: 900, table: [70, 70, 1300, 610], cx: 720, cy: 380, sr: [575, 265], cr: [420, 135], me: [720, 640], mez: 738, centre: 345, dudo: [236, 680], dock: [960, 640], ang: [160, 220] },
  port: { W: 1000, H: 1530, table: [70, 90, 860, 1000], cx: 500, cy: 590, sr: [395, 480], cr: [270, 330], me: [500, 1075], mez: 1165, centre: 560, dudo: [70, 1290], dock: [320, 1262], ang: [140, 260] },
};
let L = LAYOUTS.land;
// angles for `count` seats spaced evenly by distance round the oval (not by angle), leaving a gap at the bottom for you
function seatAngles(count) {
  if (count <= 1) return [270];
  const span = count > 8 ? 290 : L.ang[1], a0 = count > 8 ? 90 + (360 - span) / 2 : L.ang[0];
  const pts = [], N = 400; let len = 0, prev = null;
  for (let i = 0; i <= N; i++) {
    const d = a0 + (span * i) / N, a = (d * Math.PI) / 180, p = [L.sr[0] * Math.cos(a), L.sr[1] * Math.sin(a)];
    if (prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1]); pts.push([d, len]); prev = p;
  }
  return Array.from({ length: count }, (_, k) => { const t = (len * k) / (count - 1); return pts.find((q) => q[1] >= t - 0.001)[0]; });
}
const pickLayout = () => (L = window.innerWidth / window.innerHeight < 0.95 ? LAYOUTS.port : LAYOUTS.land);
function seatLayout() {
  const v = V(), sorted = [...v.players].sort((a, b) => a.seat - b.seat);
  let start = sorted.findIndex((p) => p.id === v.meId); if (start < 0) start = 0;
  const n = sorted.length, others = n - 1;
  return sorted.map((p, i) => {
    const k = (i - start + n) % n;
    if (k === 0 && p.id === v.meId) return { p, me: true, x: L.me[0], y: L.me[1], cx: L.cx, cy: L.cy };
    const kk = p.id === v.meId ? k : (v.players.some((q) => q.id === v.meId) ? k - 1 : k);
    const deg = seatAngles(others)[kk];
    const a = (deg * Math.PI) / 180, c = Math.cos(a), si = Math.sin(a);
    const x = L.cx + L.sr[0] * c, y = L.cy + L.sr[1] * si;
    return { p, x, y, cx: L.cx + L.cr[0] * c, cy: L.cy + L.cr[1] * si, top: si < -0.6 };
  });
}
function fitStage() {
  const st = document.getElementById("stage"); if (!st) return;
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  const k = Math.min(vw / L.W, vh / L.H) * 0.98;
  st.style.transform = `scale(${k})`; st.parentElement.style.height = L.H * k + "px"; st.parentElement.style.width = L.W * k + "px";
}
window.addEventListener("resize", () => { const was = L; pickLayout(); if (was !== L && S.ui.view !== null) { S.ui.view = S.ui.view === "join" ? null : S.ui.view; render(); } else fitStage(); });

// ---------------------------------------------------------------- render
function render() {
  syncAmbience();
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
  const joining = S.mode === "online" && S.v && !me() && (S.v.status === "lobby" || S.v.status === "finished");
  top.style.display = S.mode && S.v && !joining ? "none" : "";
  let right = "";
  if (S.mode === "online" && S.code) right = `<span class="chip">Room <b>${S.code}</b></span>
    <span class="chip" title="${S.online.live ? "Live updates connected" : "Live connection blocked, refreshing every few seconds"}">${S.online.live ? "● Live" : "○ Polling"}</span>
    <button class="iconbtn" data-act="copy">Copy invite link</button>`;
  if (S.mode === "demo") right = `<span class="chip">Practice game</span>`;
  if (S.mode) right += `<button class="iconbtn ghost" data-act="music">${S.noMusic ? "🎵 Music off" : "🎵 Music on"}</button><button class="iconbtn ghost" data-act="sound">${S.muted ? "🔇 Sound off" : "🔊 Sound on"}</button><button class="iconbtn ghost" data-act="leave">Leave</button>`;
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

function homeStage(joinRoom) {
  pickLayout();
  const T = L.table, port = L === LAYOUTS.port, Lk = S.look, me0 = { animal: Lk.animal, colour: Lk.colour };
  const cx = L.cx, cy = port ? 470 : 300;
  // empty seats round the table for practice opponents
  const n = S.demo.bots, fresh = S.ui.ghostN !== n; S.ui.ghostN = n;
  const seats = Array.from({ length: n }, (_, kk) => {
    const deg = seatAngles(n)[kk], a = (deg * Math.PI) / 180;
    return `<div class="ghostseat ${fresh ? "fresh" : ""}" style="left:${L.cx + L.sr[0] * Math.cos(a)}px;top:${L.cy + L.sr[1] * Math.sin(a)}px"></div>`;
  }).join("");
  const buttons = joinRoom
    ? `<div class="homebtns"><span class="roomchip">Room ${esc(S.code)}</span><button class="hbtn green" data-act="join-room">Take a seat</button></div>`
    : S.ui.joining
      ? `<div class="homebtns"><input id="code" class="codebox" maxlength="4" autocomplete="off" spellcheck="false" aria-label="Room code" placeholder="····" value="${esc(S.ui.codeDraft || "")}">
          <button class="hbtn gold" data-act="join">Join</button><button class="ib big" data-act="join-close" aria-label="Back">✕</button></div>`
      : `<div class="homebtns"><button class="hbtn orange" data-act="create">Host game</button><button class="hbtn gold" data-act="join-open">Join game</button>
          <div class="practise"><button class="hbtn green" data-act="demo">Practise</button>
            <div class="mini"><button data-act="bots-" aria-label="Fewer opponents">−</button><span>${n}</span><button data-act="bots+" aria-label="More opponents">+</button></div></div></div>`;
  const rules = S.ui.panel === "rules" ? `<div class="panelpop rules"><b>How to play</b><ul>
      <li>Shake your five dice under your cup and keep them secret.</li>
      <li>Take turns to bid how many of one face are on the whole table, e.g. "five fours". Ones are wild.</li>
      <li>Beat the last bid with more dice, or the same number of a higher face. Switching to ones halves the number; coming off ones doubles it plus one.</li>
      <li>Think it's a bluff? Call Dudo. Cups come up and the dice are counted. Wrong side loses a die.</li>
      <li>Lose all five and you're out. Last one standing wins.</li></ul></div>` : "";
  app.innerHTML = `${SVG_DEFS}<div class="stagewrap"><div id="stage" class="stage menu ${port ? "port" : ""}" style="width:${L.W}px;height:${L.H}px;--mc:${Lk.colour}">
    <div class="table" style="left:${T[0]}px;top:${T[1]}px;width:${T[2]}px;height:${T[3]}px"></div>
    ${joinRoom ? "" : seats}
    <div class="brand"><span class="band"></span>Perudo</div>
    <div class="tools"><button class="ib" data-act="rules" aria-label="How to play">?</button></div>${rules}
    <div class="hero-me" style="left:${cx}px;top:${cy}px;--c:${Lk.colour}">
      <button class="arrow left" data-act="ani-prev" aria-label="Previous animal">‹</button>
      <div class="ring big">${faceHTML(me0, "happy")}</div>
      <button class="arrow right" data-act="ani-next" aria-label="Next animal">›</button>
      <div class="plate"><input id="nm" maxlength="20" value="${esc(S.name)}" placeholder="Your name" aria-label="Your name" autocomplete="off"></div>
      <div class="kit">${cupMine(Lk.colour)}${[6, 3, 1].map((d) => die(d, 34, Lk.colour, "", d === 1)).join("")}</div>
      <div class="swatches">${COLOURS.map((c) => `<button class="swatch ${Lk.colour === c.id ? "sel" : ""}" data-colour="${c.id}" aria-label="${c.name}" style="background:${c.id}"></button>`).join("")}</div>
    </div>
    ${buttons}
  </div></div>`;
  fitStage();
  top.style.display = "none";
  $("#nm").oninput = (e) => { S.name = e.target.value; store.set("perudo_name2", S.name.trim()); };
  const code = $("#code");
  if (code) { code.focus(); code.oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); S.ui.codeDraft = e.target.value; if (e.target.value.length === 4) document.querySelector('[data-act="join"]')?.click(); }; }
}
function renderHome() { homeStage(false); }
function renderJoin() { homeStage(true); }

// ---- table pieces (mirrors the approved mockups)
const PEEK = {}; // id -> until timestamp
const peeking = (id) => (PEEK[id] || 0) > Date.now();
function pips(p, count, losing) {
  return `<div class="pips">${Array.from({ length: S.v?.startDice || 5 }, (_, i) => `<i class="${i >= count ? "gone" : losing && i === count - 1 ? "losing" : ""}"></i>`).join("")}</div>`;
}
function seatHTML(s, st) {
  const v = V(), p = s.p, res = S.ui.reveal?.res;
  const inReveal = !!st && res?.players.some((x) => x.id === p.id);
  const out = v.status !== "lobby" && p.diceCount === 0 && !inReveal;
  const turn = v.status === "bidding" && v.turnId === p.id;
  let mood = "";
  if (st && (st.stage === "verdict" || st.stage === "done") && res) mood = res.loser === p.id ? "sad" : res.caller === p.id || res.bidder === p.id ? "happy" : "";
  if (v.status === "finished" && (!st || st.stage === "done")) mood = v.winnerId === p.id ? "happy" : "sad";
  let count = p.diceCount, losing = false;
  if (st && res?.loser === p.id) { count = p.diceCount + 1; losing = st.stage === "verdict" || st.stage === "done"; }
  const tag = st && res?.caller === p.id ? `<span class="tag dudo">DUDO!</span>` : out ? `<span class="tag">OUT</span>` : "";
  // animations resume where they were on a redraw instead of starting again
  const vAge = Math.max(0, Date.now() - (S.ui.reveal?.verdictAt || Date.now()));
  const minus = losing ? `<span class="minus" style="animation-delay:-${vAge}ms">−1</span>${vAge < 2400 ? `<span class="rolloff" style="animation-delay:${350 - vAge}ms">${die(1 + (p.id.length % 6), 34, p.colour)}</span>` : ""}` : "";
  const dots = turn && !s.me ? `<div class="dots" style="--c:${p.colour}"><i></i><i></i><i></i></div>` : "";
  return `<div class="pod ${s.me ? "me" : ""} ${turn ? "turn" : ""} ${out ? "out" : ""} ${p.diceCount === 1 && v.status === "bidding" ? "lastdie" : ""} ${v.status === "bidding" && !turn ? "dim" : ""}" style="left:${s.x}px;top:${s.y}px;--c:${p.colour}">
    <div class="ring">${faceHTML(p, mood)}${tag}${minus}</div>
    <div class="plate"><div class="nm">${s.me ? "You" : esc(p.name)}</div>${v.status === "lobby" ? (p.id === v.hostId ? `<div class="sub">Host</div>` : "") : pips(p, count, losing)}</div>${dots}</div>`;
}
function bubbleHTML(s) {
  const v = V(), p = s.p;
  if (v.status !== "bidding" || !v.bid || v.bid.by !== p.id || s.me) return "";
  const age = Date.now() - S.ui.bidAt; if (age > 4500) return "";
  const y = s.top ? s.y + 92 : s.y - 104;
  return `<div class="bubble ${age < 400 ? "fresh" : ""}" style="left:${Math.min(L.W - 130, Math.max(130, s.x))}px;top:${y}px;--c:${p.colour}">${bidText(v.bid.qty, v.bid.face)} ${die(v.bid.face, 22)}</div>`;
}
// where die j of n sits when a player's dice fan out: an arc round their character, opening towards the middle of the table
function fanSpot(sp, j, n) {
  const a0 = Math.atan2(sp.cy - sp.y, sp.cx - sp.x), step = n > 1 ? Math.min(0.52, 2.4 / (n - 1)) : 0;
  const a = a0 + (j - (n - 1) / 2) * step, r = (sp.me ? 116 : 86) + 34 * Math.max(0, Math.sin(a)); // a little further out below, clear of the name plate
  return [sp.x + r * Math.cos(a), sp.y + r * Math.sin(a)];
}
function cupHTML(s, st) {
  const v = V(), p = s.p, res = S.ui.reveal?.res;
  if (v.status === "lobby") return "";
  if (s.me && !(st && res && st.lifted.includes(p.id))) return "";
  const pos = `left:${s.cx}px;top:${s.cy}px`;
  if (st && res) {
    const rp = res.players.find((x) => x.id === p.id); if (!rp) return "";
    if (st.lifted.includes(p.id)) {
      const L0 = S.ui.reveal?.liftedAt?.[p.id] || Date.now(), now = Date.now(), n = rp.dice.length; let k = 0;
      const fan = rp.dice.map((d, j) => {
        const m = matches(d, res), pk = m ? L0 + FAN_HOLD + (k++) * T_GAP - now : 0, r = ((j - (n - 1) / 2) * 7).toFixed(0);
        const [fx, fy] = fanSpot(s, j, n);
        return `<span class="fd ${m ? "pick" : ""} ${s.me ? "mine" : ""}" style="left:${fx}px;top:${fy}px;--fa:${250 + j * 45 - (now - L0)}ms;--pk:${pk}ms;--r:${r}deg">${die(d, s.me ? 40 : 30, p.colour)}</span>`;
      }).join("");
      return `<div class="fanwrap">${fan}</div>`;
    }
    return `<div class="cupspot ${st.stage === "open" ? "wobble" : ""}" style="${pos}">${cup(p.colour)}</div>`;
  }
  if (p.diceCount === 0 || v.status === "finished") return "";
  const pk = peeking(p.id);
  const shake = v.status === "bidding" && v.history.length === 0 && Date.now() - S.ui.roundAt < 1200;
  // a peek tips the cup up on the side facing whoever owns it
  const ddx = s.x - s.cx, ddy = s.y - s.cy, dl = Math.hypot(ddx, ddy) || 1, ux = ddx / dl, uy = ddy / dl;
  const tip = `--pr:${(26 * ux).toFixed(1)}deg;--po:${(50 - 34 * ux).toFixed(0)}%;--pt:${(10 * ux).toFixed(1)}px;--ps:${(1 - 0.22 * Math.max(0, -uy)).toFixed(2)}`;
  return `<div data-pid="${p.id}" class="cupspot ${pk ? "peek" : ""} ${shake ? "shake" : ""} ${p.diceCount === 1 && v.status === "bidding" ? "last" : ""}" style="${pos};${tip};--sd:${(p.seat % 8) * 70}ms">${pk ? `<span class="peektag" style="--c:${p.colour}">${EYE} peeking</span>` : ""}${cup(p.colour)}</div>`;
}
const SHAKE = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M3 8c2-2 4-2 6 0M3 16c2 2 4 2 6 0M15 8c2-2 4-2 6 0M15 16c2 2 4 2 6 0"/></svg>`;
const EYE = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;

function centreHTML(st) {
  const v = V();
  if (v.status === "lobby") {
    const isHost = v.hostId === v.meId;
    return `<div class="centre" style="${cpos()}"><div class="code">${S.code}</div>${isHost ? `<button class="go big" data-act="start" ${v.players.length < 2 ? "disabled" : ""}>Start game</button>` : ""}</div>`;
  }
  if (v.status === "finished" && (!st || st.stage === "done")) {
    const w = pById(v.winnerId) || { animal: "fox", colour: "#888" };
    // 2nd and 3rd: the last two knocked out (anyone we missed goes after, in table order)
    const known = [...(S.ui.outOrder || [])].reverse().filter((id) => id !== v.winnerId && pById(id));
    const rest = v.players.filter((p) => p.id !== v.winnerId && !known.includes(p.id)).map((p) => p.id);
    const [second, third] = [...known, ...rest].map(pById);
    const place = (p, n) => p ? `<div class="place p${n}" style="--c:${p.colour}">${faceHTML(p, "")}<div class="pname">${p.id === v.meId ? "You" : esc(p.name)}</div><div class="plinth" style="color:${contrastInk(p.colour)}">${n}</div></div>` : `<div class="place p${n} empty"></div>`;
    return `<div class="centre" style="${cpos()}"><div class="podium">${place(second, 2)}<div class="place p1" style="--c:${w.colour}">${faceHTML(w, "happy")}<div class="pname">${w.id === v.meId ? "You" : esc(w.name)}</div><div class="plinth" style="color:${contrastInk(w.colour)}">1</div></div>${place(third, 3)}</div>
      <div class="words">${v.winnerId === v.meId ? "You win!" : `${nm(v.winnerId)} wins!`}</div></div>`;
  }
  if (st) {
    const res = S.ui.reveal.res, order = res.players.map((p) => p.id);
    const slots = [];
    const R = S.ui.reveal; R.liftedAt = R.liftedAt || {};
    const seatsNow = seatLayout();
    st.lifted.forEach((id, i) => { if (!R.liftedAt[id]) R.liftedAt[id] = Date.now() + i * 0.001; });
    const byLift = [...st.lifted].sort((a, b) => R.liftedAt[a] - R.liftedAt[b]);
    const now = Date.now();
    for (const id of byLift) {
      const p = res.players.find((x) => x.id === id), sp = seatsNow.find((x) => x.p.id === id);
      const n = p.dice.length, base = sp ? (sp.me ? [L.me[0], L.mez + 34] : [sp.cx, sp.cy]) : [L.cx, L.cy], step = sp?.me ? 80 : 36;
      let k = 0;
      p.dice.forEach((d, j) => {
        if (!matches(d, res)) return;
        const startAt = R.liftedAt[id] + FAN_HOLD + k * T_GAP;
        slots.push({ d, c: pById(id)?.colour || "#fbf5e8", from: sp ? fanSpot(sp, j, n) : [base[0] + (j - (n - 1) / 2) * step, base[1]], fresh: now < startAt + FLY_DUR, dl: startAt - now, k: k++ });
      });
    }
    const verdict = st.stage === "verdict" || st.stage === "done", short = verdict && res.actual < res.qty, made = slots.length >= res.qty;
    const n = Math.max(res.qty, slots.length), sz = n > 14 ? 30 : 40, q = res.qty;
    const dieAt = (sl, cls = "") => `<span class="slotwrap ${cls} ${sl.fresh ? "fly" : ""}" data-fx="${sl.from[0]}" data-fy="${sl.from[1]}" style="--dl:${sl.dl ?? sl.k * T_GAP}ms">${die(sl.d, sz, sl.c, "slotdie")}</span>`;
    // the bid's dice fill its box; anything beyond the bid lands outside it, marked +N
    const row = Array.from({ length: q }, (_, i) => slots[i] ? dieAt(slots[i]) : `<span class="slot ${short && i >= slots.length ? "miss" : ""} ${!verdict && i === q - 1 ? "goal" : ""}" style="width:${sz}px;height:${sz}px"></span>`).join("");
    const extra = slots.slice(q);
    const extras = extra.length ? `<div class="extras"><span class="plus">+${extra.length}</span>${extra.map((sl) => dieAt(sl, "extra")).join("")}</div>` : "";
    return `<div class="centre" style="${cpos()}"><div class="words ${short ? "short" : made ? "made" : ""}">${bidText(res.qty, res.face)}</div>
      <div class="slotrow"><div class="slots ${made ? "made" : short ? "short" : ""}" style="${made ? `animation-delay:-${Date.now() - (R.madeAt ||= Date.now())}ms` : ""}">${row}</div>${extras}</div><div class="bar ${made ? "made" : ""}" style="width:${Math.min(q, 16) * (sz + 6) + 14}px"><div style="width:${Math.min(100, (100 * slots.length) / q)}%" class="${short ? "short" : ""}"></div></div>
      ${made ? `<div class="tick" style="animation-delay:-${Date.now() - (R.madeAt ||= Date.now())}ms">✓</div>` : ""}</div>${verdict ? winnerPop(res) : ""}`;
  }
  if (!v.bid) return "";
  const b = v.bid, sz = b.qty > 12 ? 24 : 34;
  return `<div class="centre" style="${cpos()}"><div class="words ${Date.now() - S.ui.bidAt < 350 ? "pop" : ""}">${bidText(b.qty, b.face)}</div>
    <div class="bidrow">${Array.from({ length: b.qty }, () => die(b.face, sz)).join("")}</div></div>`;
}

function winnerPop(res) {
  const wid = res.actual >= res.qty ? res.bidder : res.caller, w = pById(wid); if (!w) return "";
  const age = Date.now() - (S.ui.reveal?.verdictAt || 0); if (age < 0 || age > 4200) return "";
  return `<div class="winpop" style="--c:${w.colour};left:${L.cx}px;top:${L.centre}px;animation-delay:-${age}ms,-${age}ms"><div class="burst"></div>${faceHTML(w, "happy")}<div class="wn">${wid === S.v.meId ? "You win" : esc(w.name) + " wins"} the round</div></div>`;
}
const cpos = () => `left:${L.cx}px;top:${L.centre}px`;
function bannerHTML(st) {
  const v = V(), res = S.ui.reveal?.res;
  if (v.status === "lobby") return "";
  if (st && st.stage !== "done" && res) { const c = pById(res.caller); return `<div class="banner red">${c ? faceHTML(c) : ""} DUDO!</div>`; }
  if (v.status !== "bidding") return "";
  if (v.turnId === v.meId) { const m = me(); return `<div class="banner mine" style="--c:${m.colour}">${faceHTML(m)} Your turn</div>`; }
  const t = pById(v.turnId); if (!t) return "";
  return `<div class="banner" style="--c:${t.colour}">${faceHTML(t)} ${esc(t.name)} is thinking</div>`;
}

function meHTML(s, st) {
  const v = V(), m = s.p, res = S.ui.reveal?.res;
  let row = "", under = "";
  const btn = (label, act, cls) => `<button class="action ${cls}" data-act="${act}">${label}</button>`;
  if (v.status === "lobby") row = "";
  else if (st && res && res.players.some((x) => x.id === m.id)) {
    const rp = res.players.find((x) => x.id === m.id), lifted = st.lifted.includes(m.id);
    const L0 = S.ui.reveal?.liftedAt?.[m.id] || Date.now(), now = Date.now(); let k = 0;
    if (lifted) row = `<div class="mydice"></div>`;
    else row = `<div class="mydice">${rp.dice.map((d) => {
      const pick = lifted && matches(d, res), pk = pick ? L0 + FAN_HOLD + (k++) * T_GAP - now : 0;
      return `<span class="fd own ${pick ? "pick" : ""}" style="--pk:${pk}ms">${die(d, 68, m.colour, "", d === 1 && !lifted)}</span>`;
    }).join("")}</div>`;
    if (!lifted && st.stage === "open" && !(v.revealed || []).includes(m.id)) under = btn("Reveal your dice", "lift", "green");
    else if (st.stage === "open" && S.mode === "online" && v.hostId === v.meId && st.t > 8000) under = btn("Reveal all dice", "liftall", "green");
    if (st.stage === "done" && v.status === "reveal") under = btn("Next round", "next", "orange");
  } else if (v.status === "reveal" && (!st || st.stage === "done")) {
    under = btn("Next round", "next", "orange");
  } else if (v.status === "finished" && (!st || st.stage === "done")) {
    if (S.mode === "demo" || v.hostId === v.meId) under = btn("Play again", "again", "green");
  } else if (m.diceCount > 0 && v.status === "bidding") {
    const dice = `<div class="mydice">${m.dice.map((d) => die(d, 68, m.colour, "", d === 1)).join("")}</div>`;
    const shaken = S.ui.shakenRound === v.round;
    if (v.turnId === v.meId && shaken) row = dice;
    else if (shaken) {
      row = `<div class="covered ${S.ui.peeking ? "peeking" : ""} justslammed" id="mycup">${dice}<div class="bigcup" data-peek>${cupMine(m.colour)}</div></div>`;
      under = `<button class="peekbtn" data-peek style="--c:${m.colour}">${EYE} Hold to peek</button>`;
    } else {
      // dice loose on the table, cup standing upright beside them: press, wiggle, let go
      const scooped = S.ui.inCup?.round === v.round && S.ui.inCup.set.length >= m.dice.length, loose = S.ui.looseFor === v.round ? S.ui.loose : (S.ui.looseFor = v.round, S.ui.loose = m.dice.map(() => 1 + Math.floor(Math.random() * 6)));
      row = `<div class="pickup ${scooped ? "scooped" : ""}" id="mycup" style="--c:${m.colour}">
        <div class="loose">${loose.map((d, i) => `<span class="${S.ui.inCup?.round === v.round && S.ui.inCup.set.includes(i) ? "in done" : ""}" style="--i:${i}">${die(d, 54, m.colour)}</span>`).join("")}</div>
        <div class="upcup" data-cupgrab role="button" tabindex="0" aria-label="Pick up your cup and shake it">
          ${store.get("perudo_shook", false) ? "" : `<div class="guide" aria-hidden="true"><div class="hand"><svg width="56" height="56" viewBox="0 0 24 24" fill="#fff" stroke="#231a15" stroke-width="1.3" stroke-linejoin="round"><path d="M9 11V4.5a1.5 1.5 0 0 1 3 0V10h.5V3.5a1.5 1.5 0 0 1 3 0V10h.5V5a1.5 1.5 0 0 1 3 0v8.5c0 4-2.5 7.5-6.5 7.5-3 0-4.8-1.4-6.2-3.6L3.6 13a1.5 1.5 0 0 1 2.4-1.8L9 14z"/></svg></div>
            <div class="steps"><span>Press and hold</span><span>Scoop up your dice</span><span>Shake</span><span>Let go</span></div></div>`}
          <div class="letgo" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15M5 12l7 7 7-7"/></svg></div>
          <svg class="ringmeter" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54"/><circle class="fill" cx="60" cy="60" r="54" pathLength="100" style="stroke-dashoffset:100"/></svg>
          <div class="rim">${Array.from({ length: Math.min(3, m.dice.length) }, (_, i) => i).map((i) => `<span style="--i:${i}">${die(1 + i * 2, 18, m.colour)}</span>`).join("")}</div>${cupUp(m.colour)}</div></div>`;
    }
  } else if (m.diceCount === 0 && v.status === "bidding") {
    row = `<div class="spect">${v.players.filter((p) => p.diceCount > 0).map((p) => `<span>${p.dice.map((d) => die(d, 20, p.colour)).join("")}</span>`).join("")}</div>`;
  }
  return `${seatHTML(s, st)}<div class="mezone" style="left:${s.x}px;top:${L.mez}px">${row}${under}</div>`;
}

function dockHTML() {
  const v = V(), m = me(); if (!m || v.status !== "bidding" || m.diceCount === 0) return "";
  const myTurn = v.turnId === v.meId;
  const dudo = `<button class="dudo" style="left:${L.dudo[0]}px;top:${L.dudo[1]}px" data-act="dudo" ${myTurn && v.bid ? "" : "disabled"}>${S.ui.dudoArm > Date.now() ? "SURE?" : "DUDO!"}</button>`;
  if (!myTurn || S.ui.shakenRound !== v.round) return dudo; // shake your cup before you bid
  const key = `${v.round}-${v.history.length}`, unknown = v.totalDice - m.dice.length;
  const legal = (q, f) => !E.bidError(v.bid, q, f, v.totalDice);
  const bestFace = (q) => { let best = null; for (let f = 2; f <= 6; f++) if (legal(q, f)) { const h = E.countFace(m.dice, f); if (!best || h > best.h) best = { f, h }; } if (!best && legal(q, 1)) best = { f: 1 }; return best?.f ?? null; };
  const minAny = Math.min(...[1, 2, 3, 4, 5, 6].map((f) => E.minQtyFor(v.bid, f, v.totalDice) ?? 99));
  let enter = false;
  if (S.ui.selKey !== key || !S.ui.sel) {
    S.ui.selKey = key; S.ui.dudoArm = 0; enter = true;
    if (!v.bid) { const f = bestFace(1); let q = 1; for (let k = 1; k <= Math.ceil(v.totalDice / 3); k++) if (E.bidChance(m.dice, unknown, k, f) >= 0.55) q = k; S.ui.sel = { qty: q, face: f }; }
    else { const q = Math.min(...[2, 3, 4, 5, 6].map((f) => E.minQtyFor(v.bid, f, v.totalDice) ?? 99)); S.ui.sel = q < 99 ? { qty: q, face: bestFace(q) } : { qty: E.minQtyFor(v.bid, 1, v.totalDice), face: 1 }; }
  }
  const sel = S.ui.sel, err = !sel.face || E.bidError(v.bid, sel.qty, sel.face, v.totalDice);
  return `${dudo}<div class="dock ${enter ? "enter" : ""}" style="--c:${m.colour};left:${L.dock[0]}px;top:${L.dock[1]}px">
    <div class="qty"><button data-act="q-" aria-label="One fewer" ${sel.qty <= minAny ? "disabled" : ""}>−</button><span>${sel.qty}</span><button data-act="q+" aria-label="One more" ${sel.qty >= v.totalDice ? "disabled" : ""}>+</button></div>
    <div class="faces">${[1, 2, 3, 4, 5, 6].map((f) => `<button class="${sel.face === f ? "sel" : ""}" data-face="${f}" aria-label="${FACE_MANY[f]}" ${legal(sel.qty, f) ? "" : "disabled"}>${die(f, 40, m.colour)}</button>`).join("")}</div>
    <button class="bid" data-act="bid" ${err ? "disabled" : ""}>Bid</button></div>`;
}

function panelHTML() {
  const v = V();
  if (S.ui.panel === "log") {
    const items = v.history.map((h) => `<div class="li"><i style="background:${colourOf(h.by)}"></i>${nm(h.by)}<b>${bidText(h.qty, h.face)}</b></div>`).join("") || `<div class="li muted">No bids yet</div>`;
    const people = S.mode === "online" && v.hostId === v.meId ? v.players.filter((p) => p.id !== v.meId).map((p) => `<div class="li">${esc(p.name)}<button class="x" data-kick="${p.id}">Remove</button></div>`).join("") : "";
    return `<div class="panelpop">${items}${people ? `<div class="sep"></div>${people}` : ""}<div class="sep"></div><label class="li"><input type="checkbox" data-act="odds" ${S.odds ? "checked" : ""}> Odds helper</label></div>`;
  }
  if (S.ui.panel === "emo") return `<div class="panelpop emo">${["👏", "😂", "😱", "🤔", "🙈", "🔥"].map((e) => `<button data-emote="${e}">${e}</button>`).join("")}</div>`;
  return "";
}

function renderGame() {
  const v = V(), st = S.ui.reveal ? revealState() : null;
  const revealSt = st && (v.status === "reveal" || (v.status === "finished" && st.stage !== "done")) ? st : null;
  pickLayout();
  const seats = seatLayout(), mine = seats.find((s) => s.me);
  const myTurn = v.status === "bidding" && v.turnId === v.meId;
  const turnSeat = seats.find((s) => !s.me && s.p.id === v.turnId && v.status === "bidding");
  pickLayout(); const T = L.table;
  app.innerHTML = `${SVG_DEFS}<div class="stagewrap"><div id="stage" class="stage ${L === LAYOUTS.port ? "port" : ""} ${myTurn ? "myturn" : ""} ${v.players.length > 8 ? "crowd" : ""} ${v.status === "finished" && (!revealState() || revealState().stage === "done") ? "podiumview" : ""}" style="--mc:${me()?.colour || "#888"};width:${L.W}px;height:${L.H}px">
    <div class="table" style="left:${T[0]}px;top:${T[1]}px;width:${T[2]}px;height:${T[3]}px"></div>${turnSeat ? `<div class="spot" style="left:${turnSeat.x}px;top:${turnSeat.y}px;--c:${turnSeat.p.colour}"></div>` : ""}
    ${seats.map((s) => cupHTML(s, revealSt)).join("")}${centreHTML(revealSt)}
    ${seats.filter((s) => !s.me).map((s) => seatHTML(s, revealSt) + bubbleHTML(s)).join("")}
    ${mine ? meHTML(mine, revealSt) : ""}${dockHTML()}${bannerHTML(revealSt)}
    <div class="tools">${S.mode === "online" ? `<button class="chip" data-act="copy">Room ${S.code} · copy link</button>` : ""}
      <button class="ib" data-act="panel-log" aria-label="Bids and settings">☰</button><button class="ib" data-act="panel-emo" aria-label="Reactions">☺</button>
      <button class="ib ${S.noMusic || S.muted ? "off" : ""}" data-act="music" aria-label="Music">🎵</button><button class="ib" data-act="sound" aria-label="Sound">${S.muted ? "🔇" : "🔊"}</button><button class="ib" data-act="leave" aria-label="Leave">✕</button></div>
    <div class="brand"><span class="band"></span>Perudo</div>
    ${panelHTML()}
  </div></div>`;
  fitStage();
  // fly freshly counted dice from where they were sitting into their slot
  const stage = document.getElementById("stage"), sr = stage.getBoundingClientRect(), k = sr.width / L.W;
  stage.querySelectorAll(".slotwrap.fly").forEach((el) => {
    const r = el.getBoundingClientRect(), tx = (r.left + r.width / 2 - sr.left) / k, ty = (r.top + r.height / 2 - sr.top) / k;
    el.style.setProperty("--dx", `${+el.dataset.fx - tx}px`); el.style.setProperty("--dy", `${+el.dataset.fy - ty}px`); el.classList.add("launch");
  });
}

// ---------------------------------------------------------------- emotes
function showEmote(id, e) {
  if (!S.v) return;
  const s = seatLayout().find((x) => x.p.id === id), t = $("#stage"); if (!s || !t) return;
  const el = document.createElement("div"); el.className = "emote"; el.textContent = e;
  el.style.left = s.x + "px"; el.style.top = s.y - 70 + "px"; t.appendChild(el); setTimeout(() => el.remove(), 2300);
}
function sendEmote(e) {
  showEmote(S.v.meId, e);
  if (S.mode === "online" && S.online.channel) S.online.channel.send({ type: "broadcast", event: "emote", payload: { id: S.v.meId, e } });
}
function setPeek(on) {
  if (S.ui.peeking === on) return;
  S.ui.peeking = on; document.getElementById("mycup")?.classList.toggle("peeking", on);
  if (on) SFX.lift(0.4);
  if (S.mode === "online" && S.online.channel) S.online.channel.send({ type: "broadcast", event: "peek", payload: { id: S.v.meId, on } });
}
const NEED = 6; // wiggles needed for a proper shake
const DIE_X = [-184, -122, 60, 122, 184]; // where each loose die sits, relative to the cup
document.addEventListener("pointerdown", (e) => {
  if (e.target.closest("[data-peek]")) { e.preventDefault(); setPeek(true); }
  const g = e.target.closest("[data-cupgrab]");
  if (g) {
    e.preventDefault(); g.setPointerCapture?.(e.pointerId);
    const box = document.getElementById("mycup"), n = me()?.dice.length || 5;
    if (S.ui.inCup?.round !== S.v.round) S.ui.inCup = { round: S.v.round, set: [] };
    const full = S.ui.inCup.set.length >= n;
    box.classList.add("held"); box.classList.toggle("scooped", full);
    // where each loose die actually sits, measured from the screen (the layout changes with how many dice you have)
    const k0 = (document.getElementById("stage")?.getBoundingClientRect().width || L.W) / L.W, gr = g.getBoundingClientRect(), gx = gr.left + gr.width / 2;
    const dieX = [...box.querySelectorAll(".loose span")].map((sp) => { const r = sp.getBoundingClientRect(); return (r.left + r.width / 2 - gx) / k0; });
    S.ui.drag = { el: g, box, n, dieX, x0: e.clientX, y0: e.clientY, lastX: e.clientX, dir: 0, travel: 0, energy: 0, lastBeat: 0, tilt: full ? 0 : 70, phase: full ? "shake" : "scoop" };
    moveCup(S.ui.drag, 0, 0, 0);
  }
});
function moveCup(D, dx, dy, rot) {
  D.tgt = { x: dx, y: dy - 26, r: rot }; D.cur = D.cur || { ...D.tgt };
  if (D.raf) return;
  const step = () => {
    if (S.ui.drag !== D) { D.raf = 0; return; }
    const c = D.cur, t = D.tgt;
    c.x += (t.x - c.x) * 0.32; c.y += (t.y - c.y) * 0.32; c.r += (t.r - c.r) * 0.22;
    D.el.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px) rotate(${c.r.toFixed(1)}deg)`;
    D.raf = requestAnimationFrame(step);
  };
  D.raf = requestAnimationFrame(step);
}
document.addEventListener("pointermove", (e) => {
  const D = S.ui.drag; if (!D) return;
  const k = (document.getElementById("stage")?.getBoundingClientRect().width || L.W) / L.W;
  const dx = Math.max(-250, Math.min(250, (e.clientX - D.x0) / k)), dy = Math.max(-50, Math.min(20, (e.clientY - D.y0) / k));
  const vx = (e.clientX - D.lastX) / k, dir = Math.sign(vx); D.lastX = e.clientX;
  if (D.phase === "scoop") {
    if (Math.abs(vx) > 0.5) D.tilt += ((vx > 0 ? 75 : -75) - D.tilt) * 0.35; // lean the mouth the way you're moving
    moveCup(D, dx, dy + 24, D.tilt);
    const spans = D.box.querySelectorAll(".loose span");
    (D.dieX?.length ? D.dieX : DIE_X).forEach((x, i) => {
      if (i >= D.n || S.ui.inCup.set.includes(i) || Math.abs((D.cur?.x ?? dx) - x) > 60) return;
      S.ui.inCup.set.push(i); spans[i]?.classList.add("in"); SFX.clink();
    });
    if (S.ui.inCup.set.length >= D.n) { D.phase = "shake"; D.box.classList.add("scooped"); D.travel = 0; D.dir = 0; SFX.clink(); }
    return;
  }
  if (dir && dir !== D.dir) {
    if (D.travel > 10) {
      D.energy++; SFX.rattleHit(); D.box.classList.remove("bounce"); void D.box.offsetWidth; D.box.classList.add("bounce");
      if (Date.now() - D.lastBeat > 250) { D.lastBeat = Date.now(); broadcastShake(); }
      if (D.energy === NEED) SFX.ready();
    }
    D.dir = dir; D.travel = 0;
  }
  D.travel += Math.abs(vx);
  moveCup(D, dx * 0.6, dy * 0.6, Math.max(-18, Math.min(18, vx * 1.1)));
  D.el.querySelector(".fill").style.strokeDashoffset = 100 - Math.min(100, (100 * D.energy) / NEED);
  D.box.classList.toggle("ready", D.energy >= NEED);
});
function endDrag() {
  const D = S.ui.drag; if (!D) return; S.ui.drag = null;
  D.box.classList.remove("held");
  if (D.phase === "shake" && D.energy >= NEED) slamDown(D.el);
  else { D.el.style.transform = ""; D.box.classList.remove("ready"); D.el.querySelector(".fill").style.strokeDashoffset = 100; }
}
function slamDown(el) { // flip the cup mouth-down onto the table
  store.set("perudo_shook", true);
  el.style.transform = ""; el.classList.add("slamming", "slamA"); broadcastShake(true);
  // halfway over, when it's side-on, swap the open cup for the mouth-down one so it lands in the same perspective it's lifted in
  setTimeout(() => {
    const sv = el.querySelector("svg.cupup"), m = me(); if (sv && m) sv.outerHTML = cupMine(m.colour).replace('class="cup mine"', 'class="cupup"');
    el.classList.remove("slamA"); void el.offsetWidth; el.classList.add("slamB");
  }, 300);
  setTimeout(() => { SFX.slam(); const st = document.getElementById("stage"); st?.classList.remove("thump"); void st?.offsetWidth; st?.classList.add("thump"); }, 470);
  setTimeout(() => { S.ui.shakenRound = S.v?.round; render(); }, 760);
}
document.addEventListener("pointerup", endDrag);
document.addEventListener("pointercancel", endDrag);
document.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && e.target.closest?.("[data-cupgrab]")) { e.preventDefault(); autoShake(); } });
function broadcastShake(done) { if (S.mode === "online" && S.online.channel) S.online.channel.send({ type: "broadcast", event: "shake", payload: { id: S.v.meId, done: !!done } }); }
function autoShake() { // when your turn comes first, or from the keyboard: a quick shake done for you
  const box = document.getElementById("mycup"), cupEl = box?.querySelector("[data-cupgrab]");
  if (!box || !cupEl) { S.ui.shakenRound = S.v?.round; return render(); }
  S.ui.inCup = { round: S.v.round, set: [0, 1, 2, 3, 4] };
  box.querySelectorAll(".loose span").forEach((sp) => sp.classList.add("in")); box.classList.add("scooped", "held", "auto");
  [0, 160, 320, 480, 640].forEach((t) => setTimeout(() => SFX.rattleHit(), 300 + t)); broadcastShake();
  setTimeout(() => { box.classList.remove("held"); slamDown(cupEl); }, 1150);
}
function remoteShake(id, done) {
  const el = document.querySelector(`[data-pid="${id}"]`); if (!el) return;
  if (done) { el.classList.remove("upright"); return; }
  el.classList.add("upright"); el.classList.remove("rattle"); void el.offsetWidth; el.classList.add("rattle");
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("upright", "rattle"), 1600);
}
document.addEventListener("pointerup", () => S.ui.peeking && setPeek(false));
document.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && e.target.closest?.("[data-peek]")) { e.preventDefault(); setPeek(true); } });
document.addEventListener("keyup", (e) => { if ((e.key === " " || e.key === "Enter") && S.ui.peeking) setPeek(false); });
window.addEventListener("blur", () => S.ui.peeking && setPeek(false));
document.addEventListener("pointercancel", () => S.ui.peeking && setPeek(false));
function remotePeek(id, on) {
  PEEK[id] = on ? Date.now() + 6000 : 0;
  const el = document.querySelector(`[data-pid="${id}"]`);
  if (el) { el.classList.toggle("peek", on); if (on && !el.querySelector(".peektag")) { const p = pById(id); el.insertAdjacentHTML("afterbegin", `<span class="peektag" style="--c:${p?.colour}">${EYE} peeking</span>`); } }
  if (on) setTimeout(() => { if (!peeking(id)) remotePeek(id, false); }, 6100); else el?.querySelector(".peektag")?.remove();
}

// ---------------------------------------------------------------- actions
const act = {
  bid: (q, f) => S.mode === "demo" ? demoAct(() => E.applyBid(S.demo.game, "me", q, f)) : rpc("place_bid", { p_qty: q, p_face: f }),
  dudo: () => S.mode === "demo" ? demoAct(() => E.applyDudo(S.demo.game, "me")) : rpc("call_dudo", {}),
  lift: () => S.mode === "demo" ? demoLift("me") : rpc("reveal_cup", {}),
  liftAll: () => rpc("reveal_all", {}),
  next: () => S.mode === "demo" ? demoNext() : rpc("next_round", { p_round: S.v.round }),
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
    case "ani-prev": case "ani-next": { const i = ANIMAL_IDS.indexOf(S.look.animal), d = a === "ani-next" ? 1 : -1; S.look.animal = ANIMAL_IDS[(i + d + ANIMAL_IDS.length) % ANIMAL_IDS.length]; store.set("perudo_look", S.look); S.ui.view = null; return render(); }
    case "join-open": S.ui.joining = true; return render();
    case "join-close": S.ui.joining = false; return render();
    case "rules": S.ui.panel = S.ui.panel === "rules" ? null : "rules"; return render();
    case "panel-log": S.ui.panel = S.ui.panel === "log" ? null : "log"; return render();
    case "panel-emo": S.ui.panel = S.ui.panel === "emo" ? null : "emo"; return render();
    case "liftall": return act.liftAll();
    case "next": return act.next();
    case "again": return act.again();
    case "start": return act.start();
    case "music": S.noMusic = !S.noMusic; store.set("perudo_nomusic", S.noMusic); syncAmbience(); render(); return renderTop();
    case "sound": S.muted = !S.muted; store.set("perudo_muted", S.muted); syncAmbience(); render(); return renderTop();
    case "odds": S.odds = b.checked; store.set("perudo_odds", S.odds); return render();
    case "copy": return navigator.clipboard.writeText(location.origin + location.pathname + "?room=" + S.code).then(() => toast("Invite link copied – paste it in the Teams chat", true));
    case "leave": if (S.mode === "online" && S.v?.status === "bidding" && amIn() && !confirm("Leave the game? You'll be out.")) return; return leaveRoom();
    case "bots-": S.demo.bots = Math.max(1, S.demo.bots - 1); return render();
    case "bots+": S.demo.bots = Math.min(11, S.demo.bots + 1); return render();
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
      const c = ($("#code")?.value || "").trim().toUpperCase(); if (c.length !== 4) return toast("Room codes are 4 letters");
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

async function leaveRoom() {
  if (S.mode === "online" && S.code) await sb.rpc("leave_room", { p_code: S.code, p_client: S.client });
  leave();
}
function leave() {
  clearTimeout(S.demo.timer); S.demo.liftTimers.forEach(clearTimeout); clearInterval(S.ui.revealTimer); clearTimeout(S.ui.liftAllT); resetRoundUI();
  if (S.online.channel) sb.removeChannel(S.online.channel);
  S.mode = null; S.v = null; S.code = null; S.online = { sig: null, channel: null, live: false };
  S.ui = { ...S.ui, reveal: null, revealKey: null, bidKey: null, selKey: null, view: null }; resetRoundUI();
  document.title = "Perudo"; history.replaceState(null, "", location.pathname); render();
}

// ---------------------------------------------------------------- practice mode (all in the browser)
const ROSTER = [
  { name: "Abuela", style: "Cautious", p: E.PERSONALITIES.cautious }, { name: "Capitán", style: "Bold", p: E.PERSONALITIES.bold },
  { name: "La Zorra", style: "Shrewd", p: E.PERSONALITIES.shrewd }, { name: "Pablo", style: "Steady", p: E.PERSONALITIES.steady },
  { name: "Rosa", style: "Bold", p: E.PERSONALITIES.bold }, { name: "Don Miguel", style: "Cautious", p: E.PERSONALITIES.cautious },
  { name: "Lucía", style: "Shrewd", p: E.PERSONALITIES.shrewd },
  { name: "Tío Pepe", style: "Steady", p: E.PERSONALITIES.steady }, { name: "Marisol", style: "Bold", p: E.PERSONALITIES.bold },
  { name: "Inés", style: "Cautious", p: E.PERSONALITIES.cautious }, { name: "Paco", style: "Shrewd", p: E.PERSONALITIES.shrewd },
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
  history.replaceState(null, "", location.pathname); publishDemo(); botShakes();
}
function publishDemo() {
  const g = S.demo.game, iAmOut = g.players.find((p) => p.id === "me").diceCount === 0;
  setView({
    status: g.status, round: g.round, hostId: "me", meId: "me", turnId: g.turnId, starterId: g.starterId,
    bid: g.bid, history: g.history.map((h) => ({ ...h })), lastResult: g.lastResult, winnerId: g.winnerId,
    totalDice: E.totalDiceOf(g), revealed: [...S.demo.revealed], startDice: g.startDice,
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
  let t = T_CALL + 500; const step = Math.min(1, 6 / Math.max(1, order.length)); // whole table lifts within ~12s
  for (const id of order) { t += (1500 + Math.random() * 1300) * step; S.demo.liftTimers.push(setTimeout(() => demoLift(id), t)); }
}
function demoNext() { const g = S.demo.game; if (g.status !== "reveal") return; S.ui.reveal = null; S.demo.revealed = []; E.startRound(g); S.ui.roundAt = Date.now(); publishDemo(); botShakes(); }
function botShakes() { for (const p of S.demo.game.players) if (p.bot && p.diceCount > 0) { const t = 300 + Math.random() * 2500; S.demo.liftTimers.push(setTimeout(() => remoteShake(p.id), t), setTimeout(() => remoteShake(p.id), t + 700)); } }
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
  const wait = store.get("perudo_fast", false) ? 700 : 10000 + Math.random() * 5000 + (g.history.length === 0 ? 2500 : 0);
  if (Math.random() < 0.7) { const t0 = 1500 + Math.random() * 5000; setTimeout(() => remotePeek(bot.id, true), t0); setTimeout(() => remotePeek(bot.id, false), t0 + 1800 + Math.random() * 1500); }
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
  // two players can't share a colour: whoever joined later moves to the first free one
  if (mine && (room.status === "lobby" || room.status === "finished") && !S.ui.recolouring) {
    const earlier = p.data.slice(0, p.data.indexOf(mine)), taken = new Set(p.data.filter((x) => x.id !== S.client).map((x) => x.colour));
    if (earlier.some((x) => x.colour === mine.colour)) {
      const free = COLOURS.map((c) => c.id).find((c) => !taken.has(c));
      if (free) {
        S.ui.recolouring = true;
        sb.rpc("set_look", { p_code: S.code, p_client: S.client, p_animal: mine.animal, p_colour: free })
          .then(() => { S.ui.recolouring = false; toast(`${COLOURS.find((c) => c.id === mine.colour)?.name || "That colour"} was taken, so you're ${COLOURS.find((c) => c.id === free)?.name}`); soon(); });
      }
    }
  }
  if (room.status === "bidding" && room.round !== S.ui.lastRound) { S.ui.lastRound = room.round; S.ui.roundAt = Date.now(); }
  const lr = room.last_result;
  setView({
    status: room.status, round: room.round, hostId: room.host_id, meId: S.client, turnId: room.turn_id, starterId: room.starter_id,
    bid: room.bid_qty ? { qty: room.bid_qty, face: room.bid_face, by: room.bid_by } : null,
    history: b.data.filter((x) => x.round === room.round).map((x) => ({ qty: x.qty, face: x.face, by: x.player_id })),
    lastResult: lr ? { id: lr.id, caller: lr.caller, bidder: lr.bidder, qty: lr.qty, face: lr.face, actual: lr.actual, loser: lr.loser,
      players: (lr.players || []).map((x) => ({ ...x, dice: [...x.dice].sort((a, c) => a - c) })) } : null,
    winnerId: room.winner_id, revealed: room.revealed || [], startDice: room.start_dice || 5,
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
    .on("broadcast", { event: "peek" }, ({ payload }) => remotePeek(payload.id, payload.on))
    .on("broadcast", { event: "shake" }, ({ payload }) => remoteShake(payload.id, payload.done))
    .subscribe((status) => { S.online.live = status === "SUBSCRIBED"; renderTop(); });
  refresh();
}
function onlineAutoNext() {
  const v = S.v; if (S.mode !== "online" || v?.status !== "reveal" || v.hostId !== v.meId) return;
  const round = v.round; setTimeout(() => { if (S.v?.status === "reveal" && S.v.round === round) rpc("next_round", { p_round: round }); }, 8000);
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
