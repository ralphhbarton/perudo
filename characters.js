// Flat-vector animal busts (viewBox 0 0 100 100). The ring/backdrop in the player's colour is drawn by the seat.
// mood: "" | "happy" | "sad"

export const COLOURS = [
  { id: "#e4572e", name: "Red" }, { id: "#f3a712", name: "Amber" }, { id: "#ffd23f", name: "Yellow" },
  { id: "#6cc551", name: "Green" }, { id: "#2ec4b6", name: "Teal" }, { id: "#3a86ff", name: "Blue" },
  { id: "#8f5cf0", name: "Violet" }, { id: "#ff5d8f", name: "Pink" }, { id: "#f4f1ea", name: "White" }, { id: "#2b2d42", name: "Black" }, { id: "#8b5e34", name: "Brown" }, { id: "#b5e61d", name: "Lime" },
];

const INK = "#231a15";
function eyes(l, r, rad = 3.2, mood = "", col = INK) {
  if (mood === "happy") return [l, r].map(([x, y]) => `<path d="M${x - rad - 1} ${y + 1} q${rad + 1} ${-rad - 2} ${2 * rad + 2} 0" stroke="${col}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`).join("");
  const brows = mood === "sad" ? [l, r].map(([x, y], i) => `<path d="M${x - 5} ${y - rad - 3 + (i ? -2 : 2)} L${x + 5} ${y - rad - 3 + (i ? 2 : -2)}" stroke="${col}" stroke-width="2.2" stroke-linecap="round"/>`).join("") : "";
  return brows + `<g class="eyes">` + [l, r].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${rad}" fill="${col}"/><circle cx="${x + rad * 0.35}" cy="${y - rad * 0.35}" r="${rad * 0.3}" fill="#fff" opacity=".85"/>`).join("") + `</g>`;
}
function mouth(x, y, mood = "", w = 6, col = INK) {
  if (mood === "happy") return `<path d="M${x - w} ${y - 1} q${w} ${w + 3} ${2 * w} 0 z" fill="${col}"/>`;
  if (mood === "sad") return `<path d="M${x - w + 1} ${y + 3} q${w - 1} -5 ${2 * w - 2} 0" stroke="${col}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  return `<path d="M${x - w + 1} ${y} q${w - 1} 4 ${2 * w - 2} 0" stroke="${col}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
}
const shoulders = (fill, extra = "") => `<path d="M14 100 C15 80 31 72 50 72 C69 72 85 80 86 100 Z" fill="${fill}"/>${extra}`;

export const ANIMALS = {
  fox: { name: "Fox", draw: (m) => `
    ${shoulders("#b9502a", `<path d="M34 73 L66 73 L50 90 Z" fill="#264653"/><circle cx="50" cy="79" r="2" fill="#e9c46a"/>`)}
    <path d="M22 20 L38 42 L18 46 Z" fill="#e06a2c"/><path d="M78 20 L62 42 L82 46 Z" fill="#e06a2c"/>
    <path d="M24 28 L33 41 L22 43 Z" fill="#3a2418"/><path d="M76 28 L67 41 L78 43 Z" fill="#3a2418"/>
    <path d="M18 46 Q20 29 50 29 Q80 29 82 46 Q80 62 50 77 Q20 62 18 46 Z" fill="#ec7a32"/>
    <path d="M20 50 Q36 52 50 77 Q28 67 20 50 Z M80 50 Q64 52 50 77 Q72 67 80 50 Z" fill="#fbeadb"/>
    ${eyes([40, 49], [60, 49], 3.4, m)}<ellipse cx="50" cy="64" rx="4.2" ry="3" fill="${INK}"/>${mouth(50, 69, m, 4)}` },

  llama: { name: "Llama", draw: (m) => `
    ${shoulders("#efe3cf", `<path d="M20 86 H80 M18 93 H82" stroke="#d9643a" stroke-width="4"/><path d="M20 86 H80" stroke="#2ec4b6" stroke-width="4" stroke-dasharray="6 6"/>`)}
    <rect x="39" y="60" width="22" height="16" fill="#e9dcc6"/>
    <ellipse cx="29" cy="30" rx="5" ry="12" transform="rotate(-24 29 30)" fill="#e9dcc6"/><ellipse cx="71" cy="30" rx="5" ry="12" transform="rotate(24 71 30)" fill="#e9dcc6"/>
    <ellipse cx="50" cy="50" rx="18" ry="21" fill="#f3e9d6"/>
    <path d="M32 37 C31 15 69 15 68 37 Z" fill="#c8323c"/><path d="M33 31 H67" stroke="#ffd23f" stroke-width="3" stroke-dasharray="4 3"/>
    <path d="M32 35 L30 50 L37 40 Z M68 35 L70 50 L63 40 Z" fill="#c8323c"/><circle cx="50" cy="16" r="4.5" fill="#2ec4b6"/>
    <ellipse cx="50" cy="61" rx="11" ry="8" fill="#e5d3b6"/>
    ${eyes([42, 47], [58, 47], 3.2, m)}<path d="M47 59 l3 2 l3 -2" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>${mouth(50, 65, m, 4)}` },

  owl: { name: "Owl", draw: (m) => `
    ${shoulders("#7a5233", `<ellipse cx="50" cy="92" rx="18" ry="14" fill="#d8b98c"/><path d="M42 86 l3 3 l3 -3 M52 86 l3 3 l3 -3 M47 93 l3 3 l3 -3" stroke="#7a5233" stroke-width="1.8" fill="none"/>`)}
    <path d="M26 30 L32 12 L42 26 Z M74 30 L68 12 L58 26 Z" fill="#7a5233"/>
    <circle cx="50" cy="47" r="27" fill="#8f6440"/>
    <circle cx="39" cy="47" r="11.5" fill="#f5ead6"/><circle cx="61" cy="47" r="11.5" fill="#f5ead6"/>
    ${eyes([39, 47], [61, 47], 5.2, m)}
    <circle cx="61" cy="47" r="12.5" fill="none" stroke="#e9c46a" stroke-width="2.4"/><path d="M73 49 Q80 62 74 72" stroke="#e9c46a" stroke-width="1.6" fill="none"/>
    <path d="M46 56 L54 56 L50 64 Z" fill="#f3a712"/>` },

  bear: { name: "Bear", draw: (m) => `
    ${shoulders("#5c3f2b", `<path d="M44 74 L50 80 L56 74 L56 84 L50 80 L44 84 Z" fill="#e4572e"/>`)}
    <circle cx="29" cy="33" r="9.5" fill="#8b5e3c"/><circle cx="71" cy="33" r="9.5" fill="#8b5e3c"/>
    <circle cx="29" cy="33" r="5" fill="#c99a6b"/><circle cx="71" cy="33" r="5" fill="#c99a6b"/>
    <circle cx="50" cy="52" r="25" fill="#8b5e3c"/>
    <path d="M35 32 C35 12 65 12 65 32 Z" fill="#2a211b"/><ellipse cx="50" cy="32" rx="22" ry="4.5" fill="#2a211b"/><path d="M35 28 H65" stroke="#e9c46a" stroke-width="3"/>
    <ellipse cx="50" cy="62" rx="12" ry="9" fill="#d9b48a"/><ellipse cx="50" cy="58" rx="4.5" ry="3.2" fill="${INK}"/>
    ${eyes([41, 48], [59, 48], 3.2, m)}${mouth(50, 66, m, 4)}` },

  frog: { name: "Frog", draw: (m) => `
    ${shoulders("#3f8a3c", `<path d="M40 75 Q50 82 60 75" stroke="#ffd23f" stroke-width="3" fill="none"/>`)}
    <ellipse cx="50" cy="57" rx="29" ry="20" fill="#6cc04a"/>
    <circle cx="35" cy="38" r="11" fill="#6cc04a"/><circle cx="65" cy="38" r="11" fill="#6cc04a"/>
    <circle cx="35" cy="38" r="7.5" fill="#fff"/><circle cx="65" cy="38" r="7.5" fill="#fff"/>
    ${eyes([35, 38], [65, 38], 3.8, m)}
    <path d="M41 27 L44 18 L50 24 L56 18 L59 27 Z" fill="#f2c14e"/><circle cx="50" cy="21" r="1.8" fill="#e4572e"/>
    <circle cx="31" cy="60" r="4" fill="#ff8fa3" opacity=".55"/><circle cx="69" cy="60" r="4" fill="#ff8fa3" opacity=".55"/>
    ${m === "sad" ? `<path d="M38 66 Q50 58 62 66" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>` : m === "happy" ? `<path d="M36 58 Q50 74 64 58 Z" fill="${INK}"/>` : `<path d="M36 60 Q50 70 64 60" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`}` },

  cat: { name: "Cat", draw: (m) => `
    ${shoulders("#6b7385", `<path d="M36 74 H64" stroke="#e4572e" stroke-width="4"/><circle cx="50" cy="80" r="3.5" fill="#ffd23f"/>`)}
    <path d="M28 42 L30 17 L47 32 Z M72 42 L70 17 L53 32 Z" fill="#a3aab8"/><path d="M31 37 L32 23 L42 32 Z M69 37 L68 23 L58 32 Z" fill="#f4a3b5"/>
    <circle cx="50" cy="51" r="23" fill="#b3b9c6"/>
    <ellipse cx="38" cy="30" rx="19" ry="7" transform="rotate(-14 38 30)" fill="#b23a48"/><circle cx="31" cy="25" r="2.5" fill="#b23a48"/>
    ${eyes([41, 50], [59, 50], 3.3, m)}
    <path d="M47 58 L53 58 L50 61 Z" fill="#f08aa0"/>${mouth(50, 63, m, 4)}
    <path d="M30 58 H40 M30 62 L40 60 M70 58 H60 M70 62 L60 60" stroke="#6b7385" stroke-width="1.4"/>` },

  raccoon: { name: "Raccoon", draw: (m) => `
    ${shoulders("#555b66", `<path d="M30 84 H70" stroke="#2a2a2e" stroke-width="5"/>`)}
    <circle cx="29" cy="33" r="8.5" fill="#6b717a"/><circle cx="71" cy="33" r="8.5" fill="#6b717a"/><circle cx="29" cy="33" r="4" fill="#f0eee9"/><circle cx="71" cy="33" r="4" fill="#f0eee9"/>
    <ellipse cx="50" cy="52" rx="26" ry="22" fill="#9aa0a8"/>
    <path d="M26 47 Q50 37 74 47 Q74 58 61 57 Q50 51 39 57 Q26 58 26 47 Z" fill="#2a2a2e"/>
    <ellipse cx="50" cy="64" rx="10" ry="7.5" fill="#f0eee9"/><ellipse cx="50" cy="60" rx="4" ry="3" fill="${INK}"/>
    ${eyes([40, 49], [60, 49], 3.2, m, "#f7f3ea")}${mouth(50, 67, m, 3.6)}` },

  panda: { name: "Panda", draw: (m) => `
    ${shoulders("#2a2a2e", `<path d="M40 73 L50 79 L60 73 L60 85 L50 79 L40 85 Z" fill="#e4572e"/><circle cx="50" cy="79" r="2.5" fill="#b23a48"/>`)}
    <circle cx="29" cy="31" r="9" fill="#2a2a2e"/><circle cx="71" cy="31" r="9" fill="#2a2a2e"/>
    <circle cx="50" cy="50" r="25" fill="#f6f5f0"/>
    <ellipse cx="40" cy="50" rx="7.5" ry="9.5" transform="rotate(25 40 50)" fill="#2a2a2e"/><ellipse cx="60" cy="50" rx="7.5" ry="9.5" transform="rotate(-25 60 50)" fill="#2a2a2e"/>
    ${eyes([41, 49], [59, 49], 3, m, "#f6f5f0")}<ellipse cx="50" cy="60" rx="4" ry="3" fill="${INK}"/>${mouth(50, 65, m, 4)}` },
  tiger: { name: "Tiger", draw: (m) => `
    ${shoulders("#d9822b", `<path d="M24 80 L32 90 M76 80 L68 90" stroke="#2a1a10" stroke-width="4" stroke-linecap="round"/><path d="M36 74 Q50 88 64 74" stroke="#1f7a6d" stroke-width="6" fill="none"/>`)}
    <circle cx="28" cy="32" r="9.5" fill="#f09a37"/><circle cx="72" cy="32" r="9.5" fill="#f09a37"/><circle cx="28" cy="32" r="4.6" fill="#fbeadb"/><circle cx="72" cy="32" r="4.6" fill="#fbeadb"/>
    <circle cx="50" cy="50" r="26" fill="#f5a742"/>
    <path d="M50 24 V34 M41 26 L43 34 M59 26 L57 34 M25 45 L34 48 M25 54 L33 55 M75 45 L66 48 M75 54 L67 55" stroke="#2a1a10" stroke-width="3.4" stroke-linecap="round"/>
    <ellipse cx="44" cy="62" rx="8.5" ry="7.5" fill="#fff3e2"/><ellipse cx="56" cy="62" rx="8.5" ry="7.5" fill="#fff3e2"/>
    <path d="M45.500 56 H54.500 L50 61 Z" fill="#e0607a"/>${eyes([40, 47], [60, 47], 3.5, m)}${mouth(50, 65, m, 4)}` },

  rabbit: { name: "Rabbit", draw: (m) => `
    ${shoulders("#4a6fa5", `<path d="M50 74 V100" stroke="#35527c" stroke-width="2"/><circle cx="50" cy="83" r="2.200" fill="#ffd23f"/><circle cx="50" cy="92" r="2.200" fill="#ffd23f"/>`)}
    <ellipse cx="38" cy="22" rx="7" ry="18" transform="rotate(-8 38 22)" fill="#e6d8c8"/><ellipse cx="38" cy="23" rx="3.200" ry="12.500" transform="rotate(-8 38 23)" fill="#f4a3b5"/>
    <path d="M56 36 Q54 8 65 9 Q74 10 80 24 Q70 20 69 36 Z" fill="#e6d8c8"/><path d="M80 24 Q83 33 76 33 Q70 28 69 21 Z" fill="#cdbca8"/>
    <ellipse cx="50" cy="52" rx="23" ry="22" fill="#f3e8da"/>
    <circle cx="33" cy="59" r="4" fill="#f4a3b5" opacity=".6"/><circle cx="67" cy="59" r="4" fill="#f4a3b5" opacity=".6"/>
    ${eyes([41, 48], [59, 48], 3.4, m)}<path d="M47 56 H53 L50 59.500 Z" fill="#e0607a"/>${mouth(50, 62, m, 4)}${m === "" ? `<path d="M47.500 65 H52.500 V69 H47.500 Z" fill="#fff"/>` : ""}` },

  penguin: { name: "Penguin", draw: (m) => `
    ${shoulders("#28324a", `<path d="M36 100 Q36 78 50 76 Q64 78 64 100 Z" fill="#f6f5f0"/>`)}
    <ellipse cx="50" cy="48" rx="25" ry="27" fill="#28324a"/>
    <path d="M50 38 Q42 28 33 38 Q28 52 38 63 Q50 71 62 63 Q72 52 67 38 Q58 28 50 38 Z" fill="#f6f5f0"/>
    <path d="M28 70 Q50 82 72 70 L72 78 Q50 90 28 78 Z" fill="#e4572e"/><path d="M62 78 L74 80 L71 97 L61 95 Z" fill="#c8432a"/>
    ${eyes([41, 47], [59, 47], 3.4, m)}
    ${m === "happy" ? `<path d="M42 55 H58 L50 67 Z" fill="#c97a10"/><path d="M42 55 H58 L50 60 Z" fill="#f3a712"/>` : m === "sad" ? `<path d="M43 59 Q50 53 57 59 L50 63 Z" fill="#f3a712"/>` : `<path d="M42.500 55 H57.500 L50 63 Z" fill="#f3a712"/>`}` },

  pig: { name: "Pig", draw: (m) => `
    ${shoulders("#5b8e5a", `<path d="M36 73 L34 100 M64 73 L66 100" stroke="#416b41" stroke-width="5"/>`)}
    <path d="M25 40 L24 21 L42 30 Z M75 40 L76 21 L58 30 Z" fill="#e88aa0"/>
    <circle cx="50" cy="51" r="25" fill="#f7a9ba"/>
    <path d="M27 33 Q50 24 73 33 L70 27 Q64 25 63 14 Q50 9 37 14 Q36 25 30 27 Z" fill="#e9c46a"/><path d="M36 25 Q50 20 64 25" stroke="#a8542e" stroke-width="3" fill="none"/>
    <ellipse cx="50" cy="58" rx="10.500" ry="7.500" fill="#e88aa0"/><ellipse cx="46" cy="58" rx="1.900" ry="2.800" fill="#8d3f55"/><ellipse cx="54" cy="58" rx="1.900" ry="2.800" fill="#8d3f55"/>
    ${eyes([39, 46], [61, 46], 3.4, m)}${mouth(50, 69, m, 5)}` },
};
export const ANIMAL_IDS = Object.keys(ANIMALS);

export function animalSVG(id, mood = "") {
  const a = ANIMALS[id] || ANIMALS.fox;
  return `<svg viewBox="0 0 100 100" aria-label="${a.name}">${a.draw(mood)}</svg>`;
}

/** Readable pip colour for a die/cup in this colour. */
export function contrastInk(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? "#231a15" : "#ffffff";
}
