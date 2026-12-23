// One timeline, two drawings: pixels(t) for a terminal, svg(t) for web and video. Everything is a pure function of time.
// 0 fill · 300 paths · 600 scripts · 900 specs · 1200 verdict · 1360 still (a tube broken by the last check lands at 1600).
const FILL = 300, STEP = 300, MOVE = 190; // each check moves for MOVE, then rests, so the three steps can be counted
const SHAKE = 200, BURST = 500, POP = 160;
const C = { purple: "#a855f7", green: "#10b981", amber: "#f59e0b", glass: "#8b9bb4", blue: "#3b82f6" };
const TINT = { [C.purple]: "#d8b4fe", [C.green]: "#6ee7b7", [C.amber]: "#fde08a" };
const INK = { pass: "#059669", problem: "#ef4444", question: "#c26a08", dim: "#718096", now: "#a855f7" }; // text: reads on dark and on light
const BADGE = { pass: ["#059669", "#ffffff"], problem: ["#dc2626", "#ffffff"], question: ["#fbbf24", "#3b2503"] };
const clamp = (x) => Math.max(0, Math.min(1, x)), ease = (x) => 1 - (1 - clamp(x)) ** 2;
const start = (i) => FILL + i * STEP;
export const GROUPS = ["paths", "scripts", "specs"];
export const END = start(3);
const STILL = END + POP;

/** What is known at time t. at: the group with the problem or question. */
export function state(t, result, at = 1) {
  const s = { level: ease(t / FILL), green: 0, amber: 0, shake: 0, burst: 0, signs: [null, null, null], done: t >= END };
  for (let i = 0; i < 3; i++) {
    const q = t - start(i), bad = result !== "pass" && i === at;
    if (bad && result === "problem") {
      s.shake = clamp(q / SHAKE);
      s.burst = clamp((q - SHAKE) / BURST);
      if (q >= SHAKE) s.signs[i] = "problem";
      if (q > 0) s.green *= 1 - clamp(q / 100); // what was green turns purple again before it breaks
    } else {
      if (q >= MOVE) s.signs[i] = bad ? "question" : "pass";
      if (bad) s.amber = ease(q / MOVE);
      else if (q > 0 && !s.shake) s.green = (i + ease(q / MOVE)) / 3;
    }
  }
  return s;
}

/** Bubbles in the liquid: [lane 0..1, height 0..1, big]. They rise at one speed, evenly spaced, so the eye can follow them. */
const LANES = [[0.12, 0.16, true], [0.95, 0.42, false], [0.62, 0.7, true], [0.05, 0.9, false]];
const bubbles = (t) => LANES.map(([x, phase, big]) => [x, (Math.min(t, STILL) / 760 + phase + 0.2) % 1, big]);
/** A thrown piece: from (x0,y0) to (x1,y1), h above the straight line. It lands exactly at p = 1. */
const arc = ([x0, y0], [x1, y1], h, p) => [x0 + (x1 - x0) * p, y0 + (y1 - y0) * p - 4 * h * p * (1 - p)];

// ---- terminal: half blocks make square pixels, 2 per character
export const W = 24, H = 24;
const FLOOR = H - 1, TOP = 8;
const inside = (x, y) => (y >= 1 && y <= 20 && x >= 10 && x <= 13) || (y === 21 && (x === 11 || x === 12));
const isGlass = (x, y) => (y === 0 && x >= 8 && x <= 15) || (y >= 1 && y <= 20 && (x === 9 || x === 14)) || (y === 21 && (x === 10 || x === 13)) || (y === 22 && (x === 11 || x === 12));
const BRACKET = [[4, 6], [3, 7], [2, 8], [1, 9], [1, 10], [2, 11], [3, 12], [4, 13]];
const EDGE = [[9, 10], [9, 11], [9, 12], [10, 13], [11, 12], [12, 13], [12, 14], [13, 13], [13, 12], [14, 11], [14, 10], [14, 9], [14, 8]]; // where it breaks
const NECK = ["########", ".#....#.", ".#....#.", ".#.#..#.", ".##.#.#.", ".....##."], FALLEN = ["#......", "#######", "#....#.", "#...#..", "#....#.", "#...#..", "#####..", "#......"];
const SHARDS = [[7, 23], [8, 22], [25, 17]], DROPS = [[7, 23], [9, 23], [10, 23], [14, 23], [15, 23], [-3, 20], [26, 14], [20, 26], [4, 26], [24, 24]];
const SIGNS = {
  pass: [".....", "....#", "...#.", "#.#..", ".#..."],
  problem: ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  question: [".###.", "...#.", "..#..", ".....", "..#.."],
};
export function pixels(t, result, at) {
  const s = state(t, result, at), g = Array.from({ length: H }, () => Array(W).fill(null));
  const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
  const sprite = (rows, x, y, c) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === "#") put(x + i, y + j, c); }));
  for (const [x, y] of BRACKET) { put(x, y, C.blue); put(W - 1 - x, y, C.blue); }
  const broken = s.burst > 0, dx = s.shake > 0 && !broken ? (Math.floor(t / 50) % 2 ? 1 : 0) : 0;
  const top = broken ? 16 : Math.round(22 - s.level * (22 - TOP) - s.shake * 5);
  const greenTop = 22 - Math.round(s.green * (22 - TOP)), amberTop = 22 - Math.round(s.amber * (22 - TOP));
  const colour = (y) => (y >= amberTop ? C.amber : y >= greenTop && !broken ? C.green : C.purple);
  for (let y = 0; y < H; y++) for (let x = 8; x <= 15; x++) {
    if (isGlass(x, y) && !(broken && y < 13)) put(x + dx, y, C.glass);
    else if (inside(x, y) && y >= top) put(x + dx, y, y === top ? TINT[colour(y)] : colour(y));
  }
  if (!broken) for (const [lane, up, big] of bubbles(t)) {
    const x = 10 + Math.round(lane * (big ? 2 : 3)), y = 21 - Math.round(up * (22 - TOP + 2));
    for (let j = 0; j <= +big; j++) for (let i = 0; i <= +big; i++) if (inside(x + i, y + j) && y > top + 1) put(x + i + dx, y + j, TINT[colour(y + j)]);
    if (y === top - 2 && s.level === 1) put(x + dx, y, TINT[colour(top)]); // it leaves the liquid
  }
  if (broken || s.shake > 0.5) for (const [x, y] of EDGE) put(x + dx, y, C.glass);
  if (broken) {
    const p = s.burst, from = [11.5, 8];
    if (p > 0.1) DROPS.forEach((to, i) => {
      const [x, y] = arc(from, to, 9 + (i % 3) * 3, p);
      put(x, y, C.purple);
      if (i % 2 && p < 0.8) { put(x + 1, y, C.purple); put(x, y + 1, C.purple); put(x + 1, y + 1, C.purple); }
    });
    if (p > 0.1) SHARDS.forEach((to, i) => { const [x, y] = arc(from, to, 8 + i * 3, p); put(x, y, C.glass); });
    const x = 8 - 8 * ease(p * 1.3), y = arc([0, 0], [0, FLOOR - 7], 3, p)[1];
    if (p < 0.75) sprite(p < 0.4 ? NECK : FALLEN, Math.round(x), Math.round(y), C.glass);
    else for (const [i, j] of [[1, 23], [2, 23], [2, 22], [4, 23], [5, 22], [5, 23]]) put(i, j, C.glass); // it lands in pieces
    if (p < 0.28) for (let y = 0; y < 16; y++) for (let x = 0; x < W; x++) { // the bang: a star with eight points, then only its edge
      const a = x - 11.5, b = y - 7.5, d = Math.hypot(a, b), turn = (Math.atan2(b, a) / Math.PI) * 4;
      const tip = 1 - 2 * Math.abs(turn - Math.round(turn)), size = (p < 0.08 ? 5.5 : 9.5) * (Math.round(turn) % 2 ? 0.92 : 1), reach = size * (0.42 + 0.58 * tip ** 1.5);
      if (d <= reach && !(p >= 0.2 && d < 5)) put(x, y, d < reach * 0.55 ? TINT[C.purple] : C.purple);
    }
  }
  if (s.done) { // the sign: always here
    const [back, ink] = BADGE[result], r = t < END + 60 ? 2 : 3;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.abs(x) + Math.abs(y) < 2 * r) put(20 + x, 20 + y, back);
    if (r === 3) sprite(SIGNS[result], 18, 18, ink);
  }
  return g;
}

// ---- web and video: the same moments on the logo
const V = { purple: "#c084fc", green: "#10b981", amber: "#fbbf24" };
const rim = "M12.4 5.4h7.2", tube = "M13.6 5.4v17.7a2.4 2.4 0 0 0 4.8 0V5.4", hole = "M13.6 5.4h4.8v17.7a2.4 2.4 0 0 1-4.8 0z";
const crack = "M13.6 15.4l1.5 1.5 1-2.6 1.1 1.2 1.2-4.3", stump = "M13.6 15.4v7.7a2.4 2.4 0 0 0 4.8 0V11.2"; // the break climbs to the right
const neckFace = "M-2.4 0h4.8v3l-1.2 1.6-1.1-1.2-1 2.6-1.5-1.5z", neck = "M-3.6 0h7.2M-2.4 0v4.5M2.4 0v3";
const star = (r) => Array.from({ length: 20 }, (_, i) => { const a = (i * Math.PI) / 10, k = i % 2 ? r * 0.5 : r * (i % 4 ? 0.8 : 1); return `${(Math.sin(a) * k).toFixed(2)},${(-Math.cos(a) * k).toFixed(2)}`; }).join(" ");
const V_DROPS = [[10.8, 28.2, 0.7], [20.6, 28, 0.6], [-4, 20, 1.1], [35, 14, 1.2], [28, 36, 1], [3, 36, 1.1], [24, 36, 0.8], [35, 26, 0.9], [-3, 10, 0.8]], V_SHARDS = [[12.6, 27.6, 40], [21.8, 26.6, 200], [-4, 26, 300], [36, 20, 260]];
export function svg(t, result, at, id = "x") {
  const s = state(t, result, at), broken = s.burst > 0, dx = s.shake > 0 && !broken ? Math.sin(t / 14) * 0.5 * s.shake : 0;
  const n = (x) => +x.toFixed(2), base = 25.6, full = 13.2, top = broken ? 19 : base - s.level * full - s.shake * 5;
  const layer = (y, c) => `<rect x="13" y="${n(y)}" width="6" height="${n(base - y)}" fill="${c}"/>`;
  let liquid = layer(top, V.purple);
  if (s.green > 0 && !broken) liquid += layer(base - s.green * full, V.green);
  if (s.amber > 0) liquid += layer(base - s.amber * full, V.amber);
  if (!broken) for (const [lane, up, big] of bubbles(t)) {
    const r = big ? 0.8 : 0.5, y = base - 0.6 - up * full;
    if (y - r > top + 0.2) liquid += `<circle cx="${n(14.9 + lane * 2.2)}" cy="${n(y)}" r="${r}" fill="#fff" opacity=".75"/>`;
  }
  const line = `fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"`;
  let glass = `<path ${line} stroke-width="1.7" d="${broken ? stump : rim + tube}"/>`, bits = "";
  if (s.shake > 0.4) glass += `<path ${line} stroke-width="${broken ? 1.1 : 0.8}" d="${crack}"/>`;
  if (broken) {
    const p = s.burst, from = [16, 10], k = p < 0.12 ? ease(p / 0.12) : 1 - clamp((p - 0.2) / 0.14);
    V_DROPS.forEach(([x1, y1, r], i) => { const [x, y] = arc(from, [x1, y1], 8 + (i % 3) * 3, p); bits += `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${V.purple}"/>`; });
    V_SHARDS.forEach(([x1, y1, turn], i) => { const [x, y] = arc(from, [x1, y1], 8 + i * 2, p); bits += `<path d="M-1 .7L.2-1 1 .8z" fill="#fff" transform="translate(${n(x)} ${n(y)}) rotate(${n(turn * p)})"/>`; });
    const x = 16 - 11.7 * ease(p * 1.3), y = arc([0, 5.4], [0, 25], 3, p)[1];
    bits += `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(-62 * ease(p))})"><path d="${neckFace}" ${line.replace('"none"', '"#93b4f5"')} stroke-width="1"/><path ${line} stroke-width="1.7" d="${neck}"/></g>`;
    if (k > 0) bits += `<g transform="translate(16 10.5) scale(${n(k)})"><polygon points="${star(9.5)}" fill="#fff"/><polygon points="${star(6.2)}" fill="${V.purple}"/></g>`;
  }
  let badge = "";
  if (s.done) {
    const q = clamp((t - END) / POP), k = q < 0.6 ? 0.2 + 1.4 * q : 1.04 - (q - 0.6) / 10, [back, ink] = BADGE[result];
    const d = { pass: "M-2.8 .2l2 2 3.8-4.3", problem: "M-2.2-2.2l4.4 4.4M2.2-2.2l-4.4 4.4", question: "M-1.8-1.5a1.9 1.9 0 1 1 2.8 1.7c-.7.4-1 .8-1 1.4M0 3.4v.01" }[result];
    badge = `<g transform="translate(30.2 30.2) scale(${n(k)})"><circle r="6.5" fill="#fff"/><circle r="5.5" fill="${back}"/><path d="${d}" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37"><defs><clipPath id="h${id}"><path d="${hole}"/></clipPath><clipPath id="k${id}"><rect width="32" height="32" rx="7"/></clipPath></defs><rect width="32" height="32" rx="7" fill="#2563eb"/><path ${line} stroke-width="2.4" d="M9.5 10.5 4.5 16l5 5.5M22.5 10.5l5 5.5-5 5.5"/><g transform="translate(${n(dx)} 0)"><g clip-path="url(#h${id})">${liquid}</g>${glass}</g><g clip-path="url(#k${id})">${bits}</g>${badge}</svg>`;
}

// ---- the two columns: the tube on the left, what is known on the right
const SIGN = { pass: "✓", problem: "✗", question: "?" };
const SAY = { pass: "No problems or questions", problem: "1 problem", question: "1 question" };
/** Lines of [text, colour, bold]. Colour null is the terminal's own text colour, so it reads on dark and on light. */
export function columns(t, result, at) {
  const s = state(t, result, at), text = Array(H / 2).fill(null).map(() => []);
  text[2] = [["preflightrig check", null, true]];
  GROUPS.forEach((name, i) => {
    const sign = s.signs[i], now = t >= start(i);
    text[4 + i] = sign ? [[SIGN[sign], INK[sign], true], [" " + name, null]] : [[now ? "•" : "·", now ? INK.now : INK.dim, now], [" " + name, now ? null : INK.dim]];
  });
  if (s.done) text[8] = [[`${SIGN[result]} ${SAY[result]}`, INK[result], true]];
  return text;
}
/** Rows of cells: [char, foreground, background]. */
export function cells(grid) {
  const rows = [];
  for (let y = 0; y < H; y += 2) rows.push(grid[y].map((a, x) => { const b = grid[y + 1][x]; return a && b ? ["▀", a, b] : a ? ["▀", a, null] : b ? ["▄", b, null] : [" ", null, null]; }));
  return rows;
}
