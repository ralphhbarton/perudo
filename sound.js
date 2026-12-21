// All the sound: recorded clips with synth fallbacks, plus the tavern chatter and music loops.
export const A = { muted: false, noMusic: false, atTable: false, oneDie: false };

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
  if (A.muted) return;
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
function wantClips() { if (clipsAsked) return; clipsAsked = true; CLIP_FILES.forEach((n) => loadClip(n, `./sounds/${n}.mp3?v=81`)); }
const LOOPS = { ambience: 0.06, music: 0.07 }, loops = {};
export function syncAmbience() { // tavern chatter and music, looping quietly while at a table; off on the menu or when muted
  for (const [name, vol] of Object.entries(LOOPS)) {
    const want = !!(A.atTable && !document.hidden && !A.muted && CLIPS[name] && !(name === "music" && A.noMusic));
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
function playClip(name, vol = 1, { rate = 1, delay = 0 } = {}) { // returns false if the clip isn't loaded yet
  const buf = CLIPS[name]; if (!buf) return false; if (A.muted) return true;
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
  if (A.muted) return;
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
  if (A.muted) return;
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
export const SFX = {
  turn: () => playClip("turn", 0.7) || beep([[660, 0.12], [880, 0.18]]),
  bid: () => playClip("chip", 0.8, { rate: 0.9 + Math.random() * 0.25 }) || beep([[520, 0.06, "triangle"]]),
  dudo: (caller) => { duck(3.2); if (!playClip("slap", 0.55)) return beep([[110, 0.18, "square"], [70, 0.35, "sawtooth"]]); playClip(voiceFor(caller), 0.75, { delay: 0.05 }); playClip("sting", 0.25, { delay: 0.75 }); },
  lift: (vol = 0.8) => playClip("lift", vol, { rate: 0.92 + Math.random() * 0.16 }) || beep([[300 + Math.random() * 120, 0.06, "triangle"]]),
  good: () => (duck(1.2), playClip("win", 0.6)) || beep([[523, 0.1], [659, 0.1], [784, 0.2]]),
  bad: () => (duck(3), playClip("lose", 0.6)) || beep([[392, 0.15], [311, 0.3]]),
  gameWin: () => (duck(2.3, 0.15), playClip("gamewin", 0.7)) || beep([[523, 0.12], [659, 0.12], [784, 0.12], [1046, 0.3]]),
  count: (i) => playClip(["die1", "die2", "die3"][Math.floor(Math.random() * 3)], 0.8, { rate: Math.pow(2, Math.min(i, 12) / 24) }) || beep([[440 * Math.pow(2, Math.min(i, 24) / 12), 0.07, "triangle"]]),
  rattle: () => noise(0.5),
  rattleHit: () => (A.oneDie && CLIPS.shake1 && !A.muted ? playSlice(CLIPS.shake1, 0.22, 0.9) : noise(0.13)),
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

document.addEventListener("visibilitychange", syncAmbience); // the band stops when you switch away, so it doesn't play over your call
