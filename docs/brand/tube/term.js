// The tube in a terminal. Whole cells of background colour, so no terminal can leave gaps in it; characters only for
// what may float: bubbles, cracks, sparks and the sign. A cell is [character, foreground, background, bold].
import { state, END } from "./tube.js";
export const COLS = 26, ROWS = 12;
const C = { purple: "#a855f7", green: "#10b981", amber: "#f59e0b", glass: "#8b9bb4", blue: "#3b82f6", spark: "#d8b4fe" };
const TINT = { [C.purple]: "#f0dcff", [C.green]: "#d1fae5", [C.amber]: "#fff3cd" };
// The sign is drawn with whole cells and has no box: the shape is the sign. Each colour reads on dark and on light.
const SIGN = {
  pass: ["#059669", [".....##", "....##.", "##.##..", ".####..", "..##..."]],
  problem: ["#ef4444", ["##...##", ".##.##.", "..###..", ".##.##.", "##...##"]],
  question: ["#d97706", [".#####.", "##...##", "...###.", ".......", "...##.."]],
};
const L = 6, R = 13, BASE = 11, FULL = 9; // walls, the row of the bottom glass, rows of liquid: three for each check
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
const inside = (x, y) => (y >= 0 && y <= 9 && x > L && x < R) || (y === 10 && x > L + 1 && x < R - 1);
// The break climbs to the right. The crack is the same line, seen before it opens.
const CRACK = [[6, 5], [7, 5], [8, 4], [9, 4], [10, 3], [11, 3], [12, 2], [13, 2]];
const STUMP = [[6, 5], [6, 6], [7, 6], [6, 7], [7, 7], [8, 7], [6, 8], [6, 9], [13, 2], [13, 3], [12, 4], [13, 4], [12, 5], [13, 5], [11, 6], [12, 6], [13, 6], [12, 7], [13, 7], [13, 8], [13, 9]];
const STAR = [
  ["", ".........oo.........", ".......oooooo.......", ".....oooooooooo.....", ".......oooooo.......", ".........oo........."],
  [".........##.........", ".....##.#oo#.##.....", "......#oooooo#......", "....#oooooooooo#....", "......#oooooo#......", ".....##.#oo#.##....."],
  ["....#....##....#....", "", "", "....#..........#....", "", "....#..........#...."],
];
const BITS = [[5, 11, 3.2, C.glass], [2, 13, 3.6, C.glass], [4, 13, 2.2, C.glass], [-6, 9, 2.4, C.purple], [-3, 12, 1.6, C.purple], [26, 9, 2.6, C.purple], [23, 13, 3.4, C.glass], [18, 13, 2, C.purple]];
const LANES = [[8, 0.1], [11, 0.38], [9, 0.63], [10, 0.86]];
const RISE = [".", "•", "°"]; // three heights inside one cell make a bubble climb smoothly

export function terminal(t, result, at) {
  const s = state(t, result, at), g = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => [" ", null, null, false]));
  const ok = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS;
  const fill = (x, y, c) => { if (ok(x, y)) g[y][x] = [" ", null, c, false]; };
  const mark = (x, y, ch, c, bold = true) => { if (ok(x, y)) g[y][x] = [ch, c, g[y][x][2], bold]; };
  [[2, 2], [1, 3], [0, 4], [1, 5], [2, 6]].forEach(([x, y]) => [0, 1].forEach((k) => { fill(x + k, y, C.blue); fill(L + R - x - k, y, C.blue); }));

  const broken = s.burst > 0, dx = s.shake > 0 && !broken ? Math.floor(t / 50) % 2 : 0;
  if (broken) for (const [x, y] of STUMP) fill(x, y, C.glass);
  else {
    for (let y = 0; y <= 9; y++) { fill(L + dx, y, C.glass); fill(R + dx, y, C.glass); }
    fill(L - 1 + dx, 0, C.glass); fill(R + 1 + dx, 0, C.glass);
  }
  fill(L + 1 + dx, 10, C.glass); fill(R - 1 + dx, 10, C.glass); // the bottom closes in two steps, so it is round
  for (let x = L + 2; x <= R - 2; x++) fill(x + dx, BASE, C.glass);

  const top = broken ? 8 : BASE - Math.round(s.level * FULL + s.shake * 1.4);
  const part = (y, k) => Math.max(0, Math.min(1, k * FULL - (10 - y))); // how much of this row a colour has reached
  const colour = (y) => { const c = broken ? C.purple : mix(C.purple, C.green, part(y, s.green)); return mix(c, C.amber, part(y, s.amber)); };
  for (let y = top; y <= 10; y++) for (let x = L + 1; x < R; x++) if (inside(x, y)) fill(x + dx, y, colour(y));
  if (!broken) for (const [x, phase] of LANES) {
    const up = ((Math.min(t, END + 160) / 800 + phase) % 1) * (FULL + 1), y = 10 - Math.floor(up);
    if (inside(x, y) && y >= top - (s.level === 1)) mark(x + dx, y, RISE[Math.floor((up % 1) * 3)], y < top ? C.purple : TINT[s.amber > 0.5 ? C.amber : part(y, s.green) > 0.5 ? C.green : C.purple]);
  }
  if (s.shake > 0.3 && !broken) CRACK.slice(0, s.shake > 0.6 ? 8 : 4).forEach(([x, y]) => fill(x + dx, y, "#f3e8ff"));

  if (broken) {
    const p = s.burst;
    if (p < 0.3) { // the bang: a star that opens from the crack, then only its points
      const rows = STAR[p < 0.08 ? 0 : p < 0.2 ? 1 : 2];
      rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") fill(x, y, ch === "o" ? C.spark : C.purple); }));
    }
    if (p >= 0.16) for (const [x1, y1, h, c] of BITS) { // whole cells: glass and drops, thrown out and down
      const x = Math.round(9.5 + (x1 - 9.5) * Math.min(1, p * 1.25)), y = Math.round(3 + (y1 - 3) * p - 4 * h * p * (1 - p));
      const near = [x - 1, x, x + 1].some((i) => ok(i, y) && g[y][i][2] === C.blue); // it passes behind the brackets
      if (ok(x, y) && g[y][x][2] === null && !near && !(s.done && x > 16)) fill(x, y, c); // and never touches the sign
    }
    if (p >= 0.8) for (let x = p < 0.9 ? 1 : 0; x <= (p < 0.9 ? 2 : 3); x++) if (g[BASE][x][2] === null) fill(x, BASE, C.purple); // what was spilt
  }
  if (s.done) {
    const [c, rows] = SIGN[result];
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "#") fill(19 + x, 7 + y, c); }));
  }
  return g;
}
