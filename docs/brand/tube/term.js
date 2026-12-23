// The tube in a terminal. Whole cells of background colour, so no terminal can leave gaps in it; characters only for
// what may float: bubbles, cracks, sparks and the sign. A cell is [character, foreground, background, bold].
import { state, END } from "./tube.js";
export const COLS = 24, ROWS = 12;
const C = { purple: "#a855f7", green: "#10b981", amber: "#f59e0b", glass: "#8b9bb4", blue: "#3b82f6", spark: "#d8b4fe" };
const TINT = { [C.purple]: "#f0dcff", [C.green]: "#d1fae5", [C.amber]: "#fff3cd" };
const BADGE = { pass: ["#059669", "#ffffff", "✓"], problem: ["#dc2626", "#ffffff", "✗"], question: ["#fbbf24", "#3b2503", "?"] };
const L = 9, R = 14, BASE = 11, FULL = 8; // walls, the row of the bottom glass, rows of liquid
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
const inside = (x, y) => y >= 0 && y <= 10 && x > L && x < R;
const LANES = [[10, 0.1], [12, 0.38], [11, 0.63], [13, 0.86]];
const RISE = [".", "•", "°"]; // three heights inside one cell make a bubble climb smoothly

export function terminal(t, result, at) {
  const s = state(t, result, at), g = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => [" ", null, null, false]));
  const ok = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS;
  const fill = (x, y, c) => { if (ok(x, y)) g[y][x] = [" ", null, c, false]; };
  const mark = (x, y, ch, c, bold = true) => { if (ok(x, y)) g[y][x] = [ch, c, g[y][x][2], bold]; };
  [[4, 3], [3, 4], [2, 5], [3, 6], [4, 7]].forEach(([x, y]) => [0, 1].forEach((k) => { fill(x + k, y, C.blue); fill(COLS - 1 - x - k, y, C.blue); }));

  const broken = s.burst > 0, dx = s.shake > 0 && !broken ? Math.floor(t / 50) % 2 : 0;
  const lip = broken ? { l: 6, r: 4 } : { l: 0, r: 0 }; // the break climbs to the right
  for (let y = 0; y <= 10; y++) { if (y >= lip.l) fill(L + dx, y, C.glass); if (y >= lip.r) fill(R + dx, y, C.glass); }
  if (!broken) { fill(L - 1 + dx, 0, C.glass); fill(R + 1 + dx, 0, C.glass); }
  for (let x = 10; x <= 13; x++) fill(x + dx, BASE, C.glass);

  const top = broken ? 8 : BASE - Math.round(s.level * FULL + s.shake * 1.4);
  const part = (y, k) => Math.max(0, Math.min(1, k * FULL - (10 - y))); // how much of this row a colour has reached
  const colour = (y) => { const c = broken ? C.purple : mix(C.purple, C.green, part(y, s.green)); return mix(c, C.amber, part(y, s.amber)); };
  for (let y = top; y <= 10; y++) for (let x = 10; x <= 13; x++) if (inside(x, y)) fill(x + dx, y, colour(y));
  if (!broken) for (const [x, phase] of LANES) {
    const up = ((Math.min(t, END + 160) / 800 + phase) % 1) * (FULL + 1), y = 10 - Math.floor(up);
    if (inside(x, y) && y >= top - 1) mark(x + dx, y, RISE[Math.floor((up % 1) * 3)], y < top ? C.spark : TINT[s.amber > 0.5 ? C.amber : part(y, s.green) > 0.5 ? C.green : C.purple]);
  }
  if (s.shake > 0.45 && !broken) ["╲", "╱", "╲", "╱"].forEach((ch, i) => mark(10 + i + dx, 6, ch, "#ffffff"));

  if (broken) {
    const p = s.burst;
    for (const [x, y] of [[10, 7], [12, 7], [13, 6], [13, 5]]) fill(x, y, C.glass); // teeth
    if (p < 0.3) { // the bang
      const c = p < 0.16 ? C.spark : C.purple, big = p >= 0.08;
      for (const [y, a, b] of big ? [[0, 11, 12], [1, 10, 13], [2, 7, 16], [3, 10, 13], [4, 11, 12]] : [[1, 11, 12], [2, 9, 14], [3, 11, 12]]) for (let x = a; x <= b; x++) fill(x, y, c);
      if (big) for (const [x, y] of [[7, 0], [8, 0], [15, 0], [16, 0], [7, 4], [8, 4], [15, 4], [16, 4]]) fill(x, y, C.purple);
    }
    [["╱", 3, 7, C.glass], ["╲", 6, 8, C.glass], ["╱", 16, 6, C.glass], ["•", 5, 5, C.purple], ["•", 7, 9, C.purple], ["•", 16, 7, C.purple], ["•", 1, 8, C.purple], ["•", 8, 9, C.purple], ["•", 11, 12, C.purple], ["•", 13, 11, C.purple]].forEach(([ch, to, h, c], i) => {
      if (p < 0.12) return;
      const x = Math.round(11.5 + (to - 11.5) * p), y = Math.round(3 + (i < 7 ? 8 : 12) * p - 4 * (h / 2.2) * p * (1 - p));
      mark(x, y, ch, c);
    });
  }
  if (s.done) {
    const [back, ink, sign] = BADGE[result];
    for (let y = 9; y <= 11; y++) for (let x = 17; x <= 23; x++) fill(x, y, back);
    mark(20, 10, sign, ink);
  }
  return g;
}
