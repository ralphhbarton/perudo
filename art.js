// Everything that's drawn: dice, cups, faces, icons. Pure functions returning SVG/HTML strings.
import { animalSVG, contrastInk } from "./characters.js?v=80";

const PIPS = { 1: [[50,50]], 2: [[28,28],[72,72]], 3: [[28,28],[50,50],[72,72]], 4: [[28,28],[72,28],[28,72],[72,72]],
  5: [[28,28],[72,28],[50,50],[28,72],[72,72]], 6: [[28,26],[72,26],[28,50],[72,50],[28,74],[72,74]] };
const NEUTRAL = "#fbf5e8";
export function die(v, size = 40, colour = NEUTRAL, cls = "", wild = false) {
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
export const cup = (c) => cupSVG(c, 0.3, false, "cup");          // across the table
export const cupMine = (c) => cupSVG(c, 0.58, false, "cup mine"); // yours, upside down in front of you
export const cupUp = (c) => cupSVG(c, 0.62, true, "cupup");       // yours, held open while you scoop and shake
export const SVG_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="cupSide" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".18" stop-color="#fff" stop-opacity=".30"/><stop offset=".34" stop-color="#fff" stop-opacity=".06"/><stop offset=".7" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>
  <linearGradient id="cupTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".6" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".15"/></linearGradient>
  <radialGradient id="cupInside" cx=".5" cy=".7" r=".7"><stop offset="0" stop-color="#050302"/><stop offset=".75" stop-color="#1a120d"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></radialGradient>
  <radialGradient id="cupShadow"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".6" stop-color="#000" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs></svg>`;
export const faceHTML = (p, mood = "", cls = "") => `<div class="face ${cls}" style="--c:${p.colour}">${animalSVG(p.animal, mood)}</div>`;


// black is lovely for dice but disappears on a dark table, so rims, pips and glows use a lighter version of it
export const accent = (c) => (c === "#2b2d42" ? "#8f96c4" : c === "#8b5e34" ? "#b98552" : c);
export const tone = (c) => `--c:${c};--a:${accent(c)};--ink:${contrastInk(c)}`;

const icon = (d, extra = "") => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${extra}</svg>`;
export const ICON = {
  menu: icon('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  smile: icon('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.3 2.1 2 3.5 2s2.5-.7 3.5-2M9 9.5v.01M15 9.5v.01"/>'),
  music: icon('<path d="M9 18V6l11-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="15" r="2.5"/>'),
  sound: icon('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'),
  mute: icon('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  close: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  help: icon('<path d="M8.8 9a3.2 3.2 0 1 1 4.6 2.9c-1 .5-1.4 1.1-1.4 2.1M12 17.5v.01"/>'),
  link: icon('<path d="M10 14a4 4 0 0 0 6 .4l2.6-2.6a4 4 0 0 0-5.7-5.7L11.700 7.300M14 10a4 4 0 0 0-6-.4L5.400 12.200a4 4 0 0 0 5.700 5.700l1.200-1.200"/>'),
  eye: icon('<path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
};
