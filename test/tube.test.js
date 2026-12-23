// specs/0006-the-tube-in-the-terminal.md
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { run } from "../src/cli.js";
import { ROWS, frame, picture, stillAt, viewOf } from "../src/tube.js";
import { canPlay, play } from "../src/play.js";
import { makeRepo, removeRepo } from "./helpers.js";

const BIN = fileURLToPath(new URL("../bin/preflightrig.js", import.meta.url));
const RED = "#ef4444";
const AMBER = "#f59e0b";
const GREEN = "#10b981";
const PURPLE = "#a855f7";

/** Runs check on a repo and returns the view it asks to show, with everything it printed. */
function check(files, { args = [], stdin = null } = {}) {
  const root = makeRepo(files);
  const got = { out: "", err: "", view: null };
  try {
    got.code = run(["check", root, ...args], {
      cwd: root,
      env: {},
      isTTY: true,
      stdin: () => stdin,
      stdout: (s) => (got.out += s),
      stderr: (s) => (got.err += s),
      show: (view) => (got.view = view),
    });
  } finally {
    removeRepo(root);
  }
  return got;
}
const signs = (view) => Object.fromEntries(view.groups.filter((g) => g.name).map((g) => [g.name, g.sign]));
const view = (...list) => ({
  title: "preflightrig check",
  groups: ["paths", "scripts", "specs"].map((name, i) => ({ name, sign: list[i] ?? null })),
  verdict: { sign: "pass", text: "No problems or questions" },
});
const liquid = (v, t) => new Set(picture(v, t).slice(8, 11).flatMap((row) => row.slice(8, 12)).map(([, , back]) => back));
// eslint-disable-next-line no-control-regex
const plain = (s) => s.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "");
const text = (v, t = stillAt(v)) => plain(frame(v, t, 24));

const GOOD = {
  "AGENTS.md": "Code in `src/a.js`. Run `npm test`. Specs live in `specs/`.\n",
  "src/a.js": "",
  "specs/login.md": "# Login\n",
  "package.json": { scripts: { test: "node --test" } },
};

describe("what the tube is told", () => {
  test("everything found as stated: three groups pass", () => {
    const { view: v } = check(GOOD);
    assert.deepEqual(signs(v), { paths: "pass", scripts: "pass", specs: "pass" });
    assert.match(text(v), /✓ No problems or questions/);
  });

  test("a group with nothing to check has no sign, and gets no colour", () => {
    const { view: v } = check({ "AGENTS.md": "Code in `src/a.js`.\n", "src/a.js": "" });
    assert.deepEqual(signs(v), { paths: "pass", scripts: null, specs: null });
    assert.match(text(v), /✓ paths[\s\S]*– scripts[\s\S]*– specs/);
  });

  test("nothing at all to check: the liquid stays purple", () => {
    const { view: v } = check({ "AGENTS.md": "Be kind.\n" });
    assert.deepEqual(signs(v), { paths: null, scripts: null, specs: null });
    assert.deepEqual(liquid(v, stillAt(v)), new Set([PURPLE]));
  });

  test("a missing script is a problem in scripts", () => {
    const { view: v } = check({ ...GOOD, "AGENTS.md": "Code in `src/a.js`. Run `npm test`.\n", "package.json": { scripts: {} } });
    assert.equal(signs(v).scripts, "problem");
    assert.equal(signs(v).paths, "pass");
    assert.match(text(v), /✗ scripts/);
    assert.match(text(v), /✗ 1 problem/);
  });

  test("a missing path is a question in paths; both kinds are counted", () => {
    const { view: v } = check({ ...GOOD, "AGENTS.md": "Code in `src/gone.js`. Run `npm test`.\n", "package.json": { scripts: {} } });
    assert.deepEqual(signs(v), { paths: "question", scripts: "problem", specs: null });
    assert.match(text(v), /✗ 1 problem, 1 question/);
  });

  test("no instructions: one question, in no group", () => {
    const { view: v } = check({ "README.md": "x" });
    assert.deepEqual(signs(v), { paths: null, scripts: null, specs: null });
    assert.match(text(v), /\? 1 question/);
    assert.deepEqual(liquid(v, stillAt(v)), new Set([AMBER]));
  });

  test("--changed: a line to read again is a question mark", () => {
    const { view: v } = check(GOOD, { args: ["--changed", "-"], stdin: "src/a.js\n" });
    assert.equal(signs(v).paths, "question");
    assert.match(text(v), /check --changed/);
    assert.match(text(v), /\? 1 line to read again/);
  });

  test("--changed with an empty list checks nothing", () => {
    const { view: v } = check(GOOD, { args: ["--changed", "-"], stdin: "" });
    assert.deepEqual(signs(v), { paths: null, scripts: null, specs: null });
    assert.match(text(v), /– Nothing to check/);
  });

  test("no text of the repository is drawn", () => {
    const { view: v } = check({ "AGENTS.md": "[x](docs/INJECTED.md) `src/INJECTED.js` `npm run INJECTED`\n", "package.json": {}, "src/a.js": "", "docs/a.md": "" });
    assert.ok(v);
    for (let t = 0; t <= 1700; t += 50) assert.doesNotMatch(text(v, t), /INJECTED/);
  });

  test("not shown with --json or --no-animation; the output is the same", () => {
    const shown = check(GOOD);
    for (const option of ["--json", "--no-animation"]) assert.equal(check(GOOD, { args: [option] }).view, null, option);
    const off = check(GOOD, { args: ["--no-animation"] });
    assert.equal(off.out, shown.out);
    assert.equal(off.code, shown.code);
    assert.equal(shown.err, "");
  });
});

describe("what the tube shows", () => {
  const cases = [
    ["pass", GREEN, view("pass", "pass", "pass")],
    ["problem", RED, view("pass", "problem", "pass")],
    ["question", AMBER, view("question", "pass", "pass")],
    ["problem wins over question", RED, view("question", "pass", "problem")],
    ["two problems", RED, view("problem", "problem", null)],
    ["one group", GREEN, view(null, "pass", null)],
  ];
  test("the liquid ends in one colour, the colour of the result", () => {
    for (const [name, colour, v] of cases) assert.deepEqual(liquid(v, stillAt(v)), new Set([colour]), name);
  });

  test("a sign appears only when its group has been reached", () => {
    const v = view("pass", "problem", "pass");
    assert.doesNotMatch(text(v, 300), /[✓✗]/);
    assert.match(text(v, 560), /✓ paths/);
    assert.doesNotMatch(text(v, 560), /✗/);
  });

  test("between two groups the liquid has no half-mixed row", () => {
    for (const v of [view("pass", "pass", "pass"), view("pass", null, "pass")]) {
      const at = 595; // the first group is done, the second has not begun
      const backs = new Set(picture(v, at).slice(2, 11).flatMap((row) => row.slice(8, 12)).map((c) => c[2]));
      assert.deepEqual(backs, new Set([PURPLE, GREEN]));
    }
  });

  test("a bubble is a tint of the liquid around it", () => {
    const hue = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      const max = Math.max(r, g, b);
      const d = max - Math.min(r, g, b);
      const h = max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return (h * 60) % 360;
    };
    let seen = 0;
    for (const [name, , v] of cases) {
      for (let t = 0; t <= 1700; t += 10) {
        const grid = picture(v, t);
        grid.forEach((row, y) => row.forEach(([ch, front, back], x) => {
          if (ch === " ") return;
          seen++;
          const around = back ?? grid.slice(y).map((r) => r[x][2]).find(Boolean);
          const gap = Math.abs(hue(front) - hue(around));
          assert.ok(Math.min(gap, 360 - gap) < 30, `${name} at ${t} ms: ${front} on ${around}`);
        }));
      }
    }
    assert.ok(seen > 1000);
  });

  test("solid shapes are whole cells: no block characters", () => {
    for (const [, , v] of cases) for (let t = 0; t <= 1700; t += 20) assert.doesNotMatch(text(v, t), /[\u2580-\u259f]/);
  });

  test("it is over in 1.6 seconds and always takes the same lines", () => {
    for (const [name, , v] of cases) {
      assert.ok(stillAt(v) <= 1600, name);
      assert.equal(frame(v, stillAt(v), 24), frame(v, 9999, 24), name);
      for (let t = 0; t <= 1700; t += 50) assert.equal(text(v, t).split("\n").length, ROWS);
    }
  });

  test("256 colours use the palette, never 24-bit codes", () => {
    const v = view("pass", "pass", "pass");
    assert.match(frame(v, 1700, 24), /48;2;16;185;129/);
    assert.doesNotMatch(frame(v, 1700, 8), /[34]8;2;/);
    assert.match(frame(v, 1700, 8), /48;5;\d+/);
  });
});

describe("when it plays", () => {
  const tty = (over = {}) => ({ isTTY: true, columns: 100, rows: 40, getColorDepth: () => 24, ...over });
  const v = view("pass", "pass", "pass");

  test("only for a person at a terminal that can show it", () => {
    assert.equal(canPlay(v, {}, tty(), tty()), true);
    assert.equal(canPlay(v, {}, { isTTY: false }, tty()), false);
    assert.equal(canPlay(v, {}, tty(), { isTTY: false }), false);
    assert.equal(canPlay(v, {}, tty(), tty({ columns: 40 })), false);
    assert.equal(canPlay(v, {}, tty(), tty({ rows: 10 })), false);
    assert.equal(canPlay(v, {}, tty(), tty({ getColorDepth: () => 4 })), false);
    for (const env of [{ CI: "true" }, { NO_COLOR: "1" }, { TERM: "dumb" }, { CLAUDECODE: "1" }, { CURSOR_AGENT: "1" }]) {
      assert.equal(canPlay(v, env, tty(), tty()), false, JSON.stringify(env));
    }
  });

  test("it hides the cursor, ends on the last frame and shows the cursor again", async () => {
    let written = "";
    const from = Date.now();
    await play(v, tty({ write: (s) => (written += s) }));
    assert.ok(Date.now() - from < 3000);
    assert.ok(written.startsWith("\x1b[?25l"));
    assert.ok(written.endsWith("\x1b[?25h"));
    assert.ok(written.replaceAll("\x1b[K", "").includes(frame(v, stillAt(v), 24)));
  });

  test("the cursor comes back when writing fails", async () => {
    let written = "";
    let n = 0;
    const write = (s) => {
      if (++n === 3) throw new Error("gone");
      written += s;
    };
    await play(v, tty({ write }));
    assert.ok(written.endsWith("\x1b[?25h"));
  });

  test("the real command writes nothing extra when it is not a terminal", () => {
    const root = makeRepo(GOOD);
    try {
      const go = (...args) => spawnSync(process.execPath, [BIN, "check", root, ...args], { encoding: "utf8", env: { ...process.env, CI: "" } });
      const usual = go();
      assert.equal(usual.stderr, "");
      assert.equal(usual.stdout, go("--no-animation").stdout);
      assert.doesNotMatch(usual.stdout, /\x1b/); // eslint-disable-line no-control-regex
      assert.equal(usual.status, 0);
    } finally {
      removeRepo(root);
    }
  });

  test("the help names --no-animation", () => {
    let out = "";
    run(["--help"], { cwd: ".", env: {}, isTTY: false, stdout: (s) => (out += s), stderr() {} });
    assert.match(out, /--no-animation/);
  });

  test("viewOf needs no terminal", () => assert.equal(typeof viewOf, "function"));
});
