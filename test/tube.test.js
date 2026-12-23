// specs/0006-the-tube-in-the-terminal.md
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { CODES, GROUP_OF } from "../src/codes.js";
import { run } from "../src/cli.js";
import { main } from "../src/main.js";
import { ROWS, frame, picture, stillAt } from "../src/tube.js";
import { NOBODY_WATCHING, fits, play, watched } from "../src/play.js";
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
const liquid = (v, t) => new Set(picture(v, t).slice(6, 8).flatMap((row) => row.slice(7, 11)).map(([, , back]) => back));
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

  test("and it does not say that all is well", () => {
    const { view: v } = check({ "AGENTS.md": "Be kind.\n" });
    assert.match(text(v), /– Nothing checked/);
    assert.doesNotMatch(text(v), /✓/);
  });

  test("every result belongs to a group, so the tube can say where it is", () => {
    const named = Object.keys(CODES).filter((c) => CODES[c].kind !== "not checked" && c !== "no-instructions");
    assert.deepEqual(Object.keys(GROUP_OF).sort(), named.sort());
    for (const [code, group] of Object.entries(GROUP_OF)) {
      const expected = /script|package-json|target|makefile/.test(code) ? "scripts" : /spec/.test(code) ? "specs" : "paths";
      assert.equal(group, expected, code);
    }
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

  test("--changed: no tick for a group with something wrong that the change did not touch", () => {
    const files = {
      ...GOOD,
      "AGENTS.md": "Code in `src/a.js`. See [x](src/gone.md). Run `npm test` and `npm run test:nope`. Specs live in `specs/`.\n",
    };
    const { view: v, out } = check(files, { args: ["--changed", "-"], stdin: "README.md\n" });
    assert.deepEqual(signs(v), { paths: null, scripts: null, specs: "pass" });
    assert.match(out, /No instructions to update/);
    assert.match(text(v), /✓ No instructions to update/);
  });

  test("--changed with nothing to update ends green, also when no group has a sign", () => {
    const { view: v } = check({ "AGENTS.md": "Be kind.\n" }, { args: ["--changed", "-"], stdin: "src/a.js\n" });
    assert.match(text(v), /✓ No instructions to update/);
    assert.deepEqual(liquid(v, stillAt(v)), new Set([GREEN]));
  });

  test("--changed with an empty list and no instructions: the question is shown, as in the report", () => {
    const { view: v } = check({ "README.md": "x" }, { args: ["--changed", "-"], stdin: "" });
    assert.match(text(v), /\? 1 question/);
  });

  test("--changed with an empty list checks nothing", () => {
    const { view: v } = check(GOOD, { args: ["--changed", "-"], stdin: "" });
    assert.deepEqual(signs(v), { paths: null, scripts: null, specs: null });
    assert.match(text(v), /– Nothing checked/);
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
      const backs = new Set(picture(v, at).slice(2, 8).flatMap((row) => row.slice(7, 11)).map((c) => c[2]));
      assert.deepEqual(backs, new Set([PURPLE, GREEN]));
    }
  });

  test("the bubbles move until the end", () => {
    const v = view("pass", "pass", "pass");
    const where = (t) => JSON.stringify(picture(v, t).map((row) => row.map(([ch]) => ch)));
    for (let t = 100; t < 1300; t += 150) assert.notEqual(where(t), where(t + 150), `${t} ms`);
  });

  test("no cell flashes more than three times in a second", () => {
    const light = (hex) => {
      const [red, green, blue] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    for (const ground of ["#111317", "#ffffff"]) {
      for (const [name, , v] of cases) {
        const shots = [];
        for (let t = 0; t <= 1700; t += 10) shots.push(picture(v, t).map((row) => row.map((c) => light(c[2] ?? ground))));
        for (let y = 0; y < ROWS; y++) {
          for (let x = 0; x < shots[0][0].length; x++) {
            const turns = []; // moments when the light changes direction by 0.1 or more
            let from = shots[0][y][x];
            let way = 0;
            shots.forEach((shot, i) => {
              const by = shot[y][x] - from;
              if (Math.sign(by) === way || Math.abs(by) < 0.1) {
                if (Math.sign(by) === way && way !== 0) from = shot[y][x];
                return;
              }
              turns.push(i * 10);
              way = Math.sign(by);
              from = shot[y][x];
            });
            for (const at of turns) {
              const flashes = Math.floor(turns.filter((u) => u >= at && u < at + 1000).length / 2);
              assert.ok(flashes <= 3, `${name} on ${ground}: cell ${x},${y} flashes ${flashes} times`);
            }
          }
        }
      }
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

  test("the brackets are centred on the tube, and the text on both", () => {
    const v = view("pass", "pass", "pass");
    const grid = picture(v, stillAt(v));
    const centre = (colour) => {
      const cells = grid.flatMap((row, y) => row.flatMap((c, x) => (c[2] === colour ? [[x, y]] : [])));
      return [0, 1].map((i) => (Math.min(...cells.map((c) => c[i])) + Math.max(...cells.map((c) => c[i]))) / 2);
    };
    const middle = [(grid[0].length - 1) / 2, (ROWS - 1) / 2];
    assert.deepEqual(centre("#8b9bb4"), middle);
    assert.deepEqual(centre("#3b82f6"), middle);
    const lines = text(v).split("\n").flatMap((line, y) => (/[a-z]/i.test(line) ? [y] : []));
    assert.equal((lines[0] + lines.at(-1)) / 2, middle[1]);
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
    assert.equal(watched({}, tty(), tty()), true);
    assert.equal(watched({}, { isTTY: false }, tty()), false);
    assert.equal(watched({}, tty(), { isTTY: false }), false);
    assert.equal(watched({}, tty(), tty({ getColorDepth: () => 4 })), false);
    assert.equal(watched({ NO_COLOR: "1" }, tty(), tty()), false);
    assert.equal(watched({ TERM: "dumb" }, tty(), tty()), false);
    assert.deepEqual(NOBODY_WATCHING, ["CI", "CLAUDECODE", "CURSOR_AGENT", "GEMINI_CLI", "CODEX_SANDBOX", "AI_AGENT"]);
    for (const name of NOBODY_WATCHING) assert.equal(watched({ [name]: "1" }, tty(), tty()), false, name);
    assert.equal(fits(v, tty()), true);
    assert.equal(fits(v, tty({ columns: 48 })), false);
    assert.equal(fits(v, tty({ rows: 10 })), false);
  });

  /** The command with two pretend terminals: what each one got, in order. */
  async function atTerminal(files, args = [], env = {}, screen = {}) {
    const root = makeRepo(files);
    const log = [];
    const pretend = (name, over) => tty({ write: (s) => void log.push([name, s]), ...over });
    try {
      const code = await main(["check", root, ...args], { cwd: root, env, stdin: () => null, out: pretend("out"), screen: pretend("screen", screen) });
      return { code, log, of: (name) => log.filter(([n]) => n === name).map(([, s]) => s).join("") };
    } finally {
      removeRepo(root);
    }
  }

  test("a person sees the tube on standard error, and then the usual result on standard output", async () => {
    const got = await atTerminal(GOOD);
    assert.match(plain(got.of("screen")), /✓ paths/);
    assert.equal(plain(got.of("out")), plain(check(GOOD).out));
    assert.equal(got.log.at(-1)[0], "out");
    assert.equal(got.log.filter(([n]) => n === "out").length, 1);
    assert.equal(got.code, 0);
  });

  test("an agent, a small window and --no-animation get the result alone", async () => {
    for (const got of [
      await atTerminal(GOOD, [], { CLAUDECODE: "1" }),
      await atTerminal(GOOD, [], {}, { columns: 30 }),
      await atTerminal(GOOD, ["--no-animation"]),
      await atTerminal(GOOD, ["--json"]),
    ]) {
      assert.equal(got.of("screen"), "");
      assert.ok(got.of("out").length > 0);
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

  test("a terminal that goes away does not take the result with it", async () => {
    const throws = { write: () => { throw new Error("EIO"); } };
    const screen = new Writable({ write: (chunk, enc, done) => done(new Error("EIO")) });
    const emits = { write: (s) => screen.write(s), on: (...a) => screen.on(...a) };
    for (const broken of [throws, emits]) {
      const got = await atTerminal(GOOD, [], {}, broken);
      assert.match(plain(got.of("out")), /No problems or questions/);
      assert.equal(got.code, 0);
    }
  });

  test("the cursor comes back when the command is stopped", () => {
    const at = (file) => JSON.stringify(new URL(`../src/${file}`, import.meta.url).href);
    for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143]]) {
      const program = `
        const { play } = await import(${at("play.js")});
        setTimeout(() => process.emit("${signal}"), 150);
        const write = (s) => process.stdout.write(s);
        await play(${JSON.stringify(v)}, { write, getColorDepth: () => 24 });
        write("NOT STOPPED");`;
      const got = spawnSync(process.execPath, ["--input-type=module", "-e", program], { encoding: "utf8" });
      assert.equal(got.status, code, got.stderr);
      assert.ok(got.stdout.lastIndexOf("\x1b[?25h") > got.stdout.lastIndexOf("\x1b[?25l"), signal);
      assert.doesNotMatch(got.stdout, /NOT STOPPED/);
    }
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
});
