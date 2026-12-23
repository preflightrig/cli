// One timeline for both drawings: svg(t) here, for web and video, and terminal(t) in term.js. Everything is a pure function of time.
// 0 fill · 300 paths · 600 scripts · 900 specs · 1200 verdict · 1360 still (a tube broken by the last check lands at 1600).
const FILL = 300, STEP = 300, MOVE = 190; // each check moves for MOVE, then rests, so the three steps can be counted
const SHAKE = 200, BURST = 500, POP = 160;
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

// ---- web and video: the same moments on the logo
const V = { purple: "#c084fc", green: "#10b981", amber: "#fbbf24", red: "#f87171" };
const rim = "M12.4 5.4h7.2", tube = "M13.6 5.4v17.7a2.4 2.4 0 0 0 4.8 0V5.4", hole = "M13.6 5.4h4.8v17.7a2.4 2.4 0 0 1-4.8 0z";
const crack = "M13.6 15.4l1.5 1.5 1-2.6 1.1 1.2 1.2-4.3", stump = "M13.6 15.4v7.7a2.4 2.4 0 0 0 4.8 0V11.2"; // the break climbs to the right
const neckFace = "M-2.4 0h4.8v3l-1.2 1.6-1.1-1.2-1 2.6-1.5-1.5z", neck = "M-3.6 0h7.2M-2.4 0v4.5M2.4 0v3";
const star = (r) => Array.from({ length: 20 }, (_, i) => { const a = (i * Math.PI) / 10, k = i % 2 ? r * 0.5 : r * (i % 4 ? 0.8 : 1); return `${(Math.sin(a) * k).toFixed(2)},${(-Math.cos(a) * k).toFixed(2)}`; }).join(" ");
const V_DROPS = [[10.8, 28.2, 0.7], [20.6, 28, 0.6], [-4, 20, 1.1], [35, 14, 1.2], [28, 36, 1], [3, 36, 1.1], [24, 36, 0.8], [35, 26, 0.9], [-3, 10, 0.8]], V_SHARDS = [[12.6, 27.6, 40], [21.8, 26.6, 200], [-4, 26, 300], [36, 20, 260]];
export function svg(t, result, at, id = "x") {
  const s = state(t, result, at), broken = s.burst > 0, dx = s.shake > 0 && !broken ? Math.sin(t / 14) * 0.5 * s.shake : 0;
  const n = (x) => +x.toFixed(2), base = 25.6, full = 13.2, top = broken ? 19 : base - s.level * full - s.shake * 5;
  const layer = (y, c) => `<rect x="13" y="${n(y)}" width="6" height="${n(base - y)}" fill="${c}"/>`;
  let liquid = layer(top, broken || s.shake > 0.35 ? V.red : V.purple); // it turns red, then it breaks
  if (s.green > 0 && !broken && s.shake <= 0.35) liquid += layer(base - s.green * full, V.green);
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
    V_DROPS.forEach(([x1, y1, r], i) => { const [x, y] = arc(from, [x1, y1], 8 + (i % 3) * 3, p); bits += `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${V.red}"/>`; });
    V_SHARDS.forEach(([x1, y1, turn], i) => { const [x, y] = arc(from, [x1, y1], 8 + i * 2, p); bits += `<path d="M-1 .7L.2-1 1 .8z" fill="#fff" transform="translate(${n(x)} ${n(y)}) rotate(${n(turn * p)})"/>`; });
    const x = 16 - 11.7 * ease(p * 1.3), y = arc([0, 5.4], [0, 25], 3, p)[1];
    bits += `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(-62 * ease(p))})"><path d="${neckFace}" ${line.replace('"none"', '"#93b4f5"')} stroke-width="1"/><path ${line} stroke-width="1.7" d="${neck}"/></g>`;
    if (k > 0) bits += `<g transform="translate(16 10.5) scale(${n(k)})"><polygon points="${star(9.5)}" fill="#fff"/><polygon points="${star(6.2)}" fill="${V.red}"/></g>`;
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
  const s = state(t, result, at), text = Array.from({ length: 12 }, () => []);
  text[2] = [["preflightrig check", null, true]];
  GROUPS.forEach((name, i) => {
    const sign = s.signs[i], now = t >= start(i);
    text[4 + i] = sign ? [[SIGN[sign], INK[sign], true], [" " + name, null]] : [[now ? "•" : "·", now ? INK.now : INK.dim, now], [" " + name, now ? null : INK.dim]];
  });
  if (s.done) text[8] = [[`${SIGN[result]} ${SAY[result]}`, INK[result], true]];
  return text;
}
