// The test tube a person sees while `check` answers (specs/0006-the-tube-in-the-terminal.md).
// Everything here is a pure function of time; src/play.js puts it on a terminal.
// It shows only fixed words, signs and counts: no text of the analysed repository.

const FILL = 300; // ms: the liquid rises
const STEP = 300; // then each group has its turn: it moves, and rests so the steps can be counted
const MOVE = 190;
const SHAKE = 200; // a problem: it turns red and cracks, then it breaks
const BURST = 500;
const SETTLE = 160;

export const COLS = 20;
export const ROWS = 12;
const GAP = "    ";
const LIQUID = 9; // rows

const clamp = (x) => Math.max(0, Math.min(1, x));
export const ease = (x) => 1 - (1 - clamp(x)) ** 2;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// ---- what it is told

const GROUP_OF = {
  "broken-link": "paths",
  "local-link": "paths",
  "removed-path": "paths",
  "missing-path": "paths",
  "cites-changed-file": "paths",
  "names-removed-file": "paths",
  "missing-script": "scripts",
  "placeholder-script": "scripts",
  "script-in-other-package": "scripts",
  "no-package-json": "scripts",
  "runs-changed-script": "scripts",
  "missing-spec-folder": "specs",
  "empty-spec-folder": "specs",
};

/** The result in signs: one for each group, null when there was nothing to check, and the verdict. */
export function viewOf({ problems, questions, review = [], stated, changed }) {
  const doubts = [...questions, ...review];
  const has = (items, name) => items.some((i) => GROUP_OF[i.code] === name);
  const groups = ["paths", "scripts", "specs"].map((name) => ({
    name,
    sign: has(problems, name) ? "problem" : has(doubts, name) ? "question" : stated[name] > 0 ? "pass" : null,
  }));
  // A result that belongs to no group still has to be seen in the liquid.
  if (problems.some((i) => !GROUP_OF[i.code])) groups.push({ name: null, sign: "problem" });
  if (doubts.some((i) => !GROUP_OF[i.code])) groups.push({ name: null, sign: "question" });

  const counts = [
    problems.length > 0 && plural(problems.length, "problem"),
    questions.length > 0 && plural(questions.length, "question"),
    review.length > 0 && `${plural(review.length, "line")} to read again`,
  ].filter(Boolean);
  const empty = changed && changed.paths + changed.outside === 0;
  const clear = changed ? "No instructions to update" : "No problems or questions";
  return {
    title: `preflightrig check${changed ? " --changed" : ""}`,
    groups: empty ? groups.map((g) => ({ ...g, sign: null })) : groups,
    verdict: {
      sign: empty ? null : problems.length > 0 ? "problem" : doubts.length > 0 ? "question" : "pass",
      text: empty ? "Nothing to check" : counts.join(", ") || clear,
    },
  };
}

// ---- when each thing happens

const stepsOf = (view) => view.groups.filter((g) => g.sign);
export const verdictAt = (view) => FILL + stepsOf(view).length * STEP;

/** The moment from which nothing moves any more. */
export function stillAt(view) {
  const at = stepsOf(view).findIndex((g) => g.sign === "problem");
  const landed = at < 0 ? 0 : FILL + at * STEP + SHAKE + BURST;
  return Math.max(verdictAt(view) + SETTLE, landed);
}

/** What is known at time t, from 0 to 1. The first problem breaks the tube. */
export function stateAt(view, t) {
  const steps = stepsOf(view);
  const s = { level: ease(t / FILL), green: 0, amber: 0, shake: 0, burst: 0, signs: new Map(), done: t >= verdictAt(view) };
  const share = (i) => Math.round((i * LIQUID) / steps.length) / LIQUID; // whole rows, so no row rests half mixed
  steps.forEach((group, i) => {
    const q = t - (FILL + i * STEP);
    if (q < 0) return;
    const breaks = group.sign === "problem" && s.shake === 0;
    if (q >= (breaks ? SHAKE : MOVE)) s.signs.set(group, group.sign);
    else s.signs.set(group, "now");
    if (breaks) {
      s.shake = Math.max(clamp(q / SHAKE), Number.EPSILON);
      s.burst = clamp((q - SHAKE) / BURST);
      s.green *= 1 - clamp(q / 100); // what was green stops being green before it breaks
    } else if (s.shake === 0 && group.sign === "question") {
      s.amber = Math.max(s.amber, ease(q / MOVE));
    } else if (s.shake === 0) {
      s.green = share(i) + (share(i + 1) - share(i)) * ease(q / MOVE);
    }
  });
  return s;
}

// ---- the drawing: a grid of [character, colour, background]
// Solid shapes are whole cells of background. Block characters would leave gaps:
// some terminals draw them shorter than the line.

const C = {
  purple: "#a855f7",
  green: "#10b981",
  amber: "#f59e0b",
  red: "#ef4444",
  glass: "#8b9bb4",
  blue: "#3b82f6",
  crack: "#f3e8ff",
  spark: "#fecaca",
};
const LEFT = 6;
const RIGHT = 13;
const BASE = 11;
const BRACKET = [[2, 2], [1, 3], [0, 4], [1, 5], [2, 6]];
const CRACK = [[6, 5], [7, 5], [8, 4], [9, 4], [10, 3], [11, 3], [12, 2], [13, 2]];
/** Broken glass, by row: the columns that are left. It breaks along the crack. */
const STUMP = { 2: [13], 3: [13], 4: [12, 13], 5: [6, 12, 13], 6: [6, 7, 11, 12, 13], 7: [6, 7, 8, 12, 13], 8: [6, 13], 9: [6, 13] };
const STAR = [
  ["", ".........oo", ".......oooooo", ".....oooooooooo", ".......oooooo", ".........oo"],
  [".........##", ".....##.#oo#.##", "......#oooooo#", "....#oooooooooo#", "......#oooooo#", ".....##.#oo#.##"],
  ["....#....##....#", "", "", "....#..........#", "", "....#..........#"],
];
/** Thrown pieces: where each lands, how high it goes, and its colour. */
const PIECES = [
  [5, 11, 3.2, C.glass],
  [2, 13, 3.6, C.glass],
  [4, 13, 2.2, C.glass],
  [23, 13, 3.4, C.glass],
  [-6, 9, 2.4, C.red],
  [-3, 12, 1.6, C.red],
  [26, 9, 2.6, C.red],
  [18, 13, 2, C.red],
];
const BUBBLES = [[8, 0.1], [11, 0.38], [9, 0.63], [10, 0.86]]; // column, and where in its climb it starts
const CLIMB = [".", "•", "°"]; // three heights inside one cell

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function mix(a, b, k) {
  const to = channels(b);
  return `#${channels(a).map((v, i) => Math.round(v * (1 - k) + to[i] * k).toString(16).padStart(2, "0")).join("")}`;
}
const holds = (x, y) => (y <= 9 && x > LEFT && x < RIGHT) || (y === 10 && x > LEFT + 1 && x < RIGHT - 1);

/** The tube at time t: ROWS rows of COLS cells. */
export function picture(view, t) {
  const s = stateAt(view, t);
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => [" ", null, null]));
  const back = (x, y) => grid[y]?.[x]?.[2];
  const fill = (x, y, colour) => {
    if (back(x, y) !== undefined) grid[y][x] = [" ", null, colour];
  };
  for (const [x, y] of BRACKET) {
    for (const k of [x, x + 1]) {
      fill(k, y, C.blue);
      fill(COLS - 1 - k, y, C.blue);
    }
  }
  const broken = s.burst > 0;
  const dx = s.shake > 0 && !broken ? Math.floor(t / 50) % 2 : 0;

  for (let y = 0; y <= 9; y++) for (const x of broken ? (STUMP[y] ?? []) : [LEFT, RIGHT]) fill(x + dx, y, C.glass);
  if (!broken) for (const x of [LEFT - 1, RIGHT + 1]) fill(x + dx, 0, C.glass);
  for (const x of [LEFT + 1, RIGHT - 1]) fill(x + dx, 10, C.glass); // it closes in two steps, so it looks round
  for (let x = LEFT + 2; x <= RIGHT - 2; x++) fill(x + dx, BASE, C.glass);

  const top = broken ? 8 : BASE - Math.round(s.level * LIQUID + s.shake * 1.4);
  const reached = (y, k) => clamp(k * LIQUID - (10 - y)); // how much of this row a colour has filled
  const colour = (y) => {
    const calm = mix(mix(C.purple, C.green, reached(y, s.green)), C.amber, reached(y, s.amber));
    return mix(calm, C.red, broken ? 1 : clamp(s.shake * 1.6));
  };
  for (let y = top; y <= 10; y++) for (let x = LEFT + 1; x < RIGHT; x++) if (holds(x, y)) fill(x + dx, y, colour(y));

  if (!broken) {
    for (const [x, from] of BUBBLES) {
      const up = ((Math.min(t, stillAt(view)) / 800 + from) % 1) * (LIQUID + 1);
      const y = 10 - Math.floor(up);
      if (!holds(x, y) || y < top - (s.level === 1 ? 1 : 0)) continue;
      const tint = y < top ? colour(top) : mix(colour(y), "#ffffff", 0.75);
      grid[y][x + dx] = [CLIMB[Math.floor((up % 1) * 3)], tint, back(x + dx, y)];
    }
    if (s.shake > 0.3) for (const [x, y] of CRACK.slice(0, s.shake > 0.6 ? 8 : 4)) fill(x + dx, y, C.crack);
    return grid;
  }

  const p = s.burst;
  if (p < 0.3) {
    STAR[p < 0.08 ? 0 : p < 0.2 ? 1 : 2].forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch !== ".") fill(x, y, ch === "o" ? C.spark : C.red);
      }),
    );
  }
  if (p >= 0.16) {
    for (const [toX, toY, height, c] of PIECES) {
      const x = Math.round(9.5 + (toX - 9.5) * clamp(p * 1.25));
      const y = Math.round(3 + (toY - 3) * p - 4 * height * p * (1 - p));
      const behind = [x - 1, x, x + 1].some((i) => back(i, y) === C.blue);
      if (back(x, y) === null && !behind) fill(x, y, c);
    }
  }
  if (p >= 0.8) for (const x of p < 0.9 ? [1, 2] : [0, 1, 2, 3]) fill(x, BASE, C.red); // what was spilt
  return grid;
}

// ---- the text beside it. A null colour is the terminal's own, so it reads on dark and on light.

const MARK = { pass: "✓", problem: "✗", question: "?", now: "•" };
const INK = { pass: "#059669", problem: "#ef4444", question: "#c26a08", now: "#a855f7", dim: "#718096" };

/** For each row, pieces of [text, colour, bold]. */
function words(view, t) {
  const s = stateAt(view, t);
  const rows = Array.from({ length: ROWS }, () => []);
  rows[2] = [[view.title, null, true]];
  view.groups
    .filter((g) => g.name)
    .forEach((group, i) => {
      const sign = s.signs.get(group);
      rows[4 + i] = sign
        ? [[MARK[sign], INK[sign], true], [` ${group.name}`, null, false]]
        : [[`${group.sign ? "·" : "–"} ${group.name}`, INK.dim, false]];
    });
  const { sign, text } = view.verdict;
  if (s.done) rows[8] = [[`${MARK[sign] ?? "–"} ${text}`, INK[sign ?? "dim"], true]];
  return rows;
}

/** Columns needed so that no line wraps. */
export const widthOf = (view) => COLS + GAP.length + Math.max(view.title.length, view.verdict.text.length + 2) + 1;

/** The closest of the 256 fixed colours. */
function palette(rgb) {
  const levels = [0, 95, 135, 175, 215, 255];
  const [r, g, b] = rgb.map((v) => levels.reduce((best, l, i) => (Math.abs(l - v) < Math.abs(levels[best] - v) ? i : best), 0));
  return 16 + 36 * r + 6 * g + b;
}

/** Everything at time t as text for a terminal with 2^depth colours. ROWS lines, no line break at the end. */
export function frame(view, t, depth) {
  const code = (layer, hex) => (depth >= 24 ? `${layer};2;${channels(hex).join(";")}` : `${layer};5;${palette(channels(hex))}`);
  const paint = (text, front, back, bold) => {
    const codes = [bold && "1", front && code(38, front), back && code(48, back)].filter(Boolean);
    return codes.length > 0 ? `\x1b[${codes.join(";")}m${text}\x1b[0m` : text;
  };
  const beside = words(view, t);
  return picture(view, t)
    .map((row, y) => row.map(([ch, front, back]) => paint(ch, front, back, front)).join("") + GAP + beside[y].map(([text, c, bold]) => paint(text, c, null, bold)).join(""))
    .join("\n");
}
