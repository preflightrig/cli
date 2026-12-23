// specs/0007-the-agent-can-trust-the-answer.md, part 1: every instruction file an agent would load.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "../src/checks.js";
import { run } from "../src/cli.js";
import { readChanged } from "../src/changed.js";
import { makeRepo, removeRepo } from "./helpers.js";

function withRepo(files, fn) {
  const root = makeRepo(files);
  try {
    return fn(root);
  } finally {
    removeRepo(root);
  }
}
const look = (files) => withRepo(files, inspect);
const brief = (items) => items.map((i) => [i.code, i.file, i.line, i.value]);
const codes = (items) => items.map((i) => i.code);
const cli = (files, ...options) =>
  withRepo(files, (root) => {
    let out = "";
    const code = run(["check", root, ...options], { cwd: root, env: {}, isTTY: false, stdout: (s) => (out += s), stderr() {} });
    return { code, out };
  });

const pkg = (...names) => ({ scripts: Object.fromEntries(names.map((n) => [n, "x"])) });
const PLACES = [
  "AGENTS.md",
  ".claude/CLAUDE.md",
  ".claude/AGENTS.md",
  ".claude/rules/a.md",
  ".claude/rules/web/deep/b.md",
  "packages/api/AGENTS.md",
  "packages/api/CLAUDE.md",
  "packages/api/.claude/CLAUDE.md",
  "packages/api/.claude/rules/c.md",
];

describe("the same false line gives the same result wherever it is", () => {
  const wrong = "See [x](gone/no.md).\nRun `npm run lint`.\nThe entry is `src/old.js`.\n";
  for (const place of PLACES) {
    test(place, () => {
      const r = look({ [place]: wrong, "package.json": pkg("test"), "src/a.js": "", "packages/api/src/b.js": "" });
      assert.deepEqual(codes(r.problems), ["broken-link", "missing-script"]);
      assert.deepEqual(brief(r.questions), [["missing-path", place, 3, "src/old.js"]]);
      assert.ok([...r.problems, ...r.questions].every((i) => i.file === place));
    });
  }

  test("a correct root file does not hide the others", () => {
    const r = look({ "CLAUDE.md": "# Fine\n", "packages/api/CLAUDE.md": wrong, "package.json": pkg("test") });
    assert.equal(r.problems.length, 2);
  });
});

describe("a path or command in a subfolder", () => {
  const files = {
    "package.json": pkg("test", "lint"),
    "packages/api/package.json": pkg("test:unit"),
    "packages/api/src/a.js": "",
    "tools/run.js": "",
    "packages/shared.md": "",
  };

  test("is right from its folder, from the root, or from one between", () => {
    const r = look({ ...files, "packages/api/AGENTS.md": "`src/a.js`, `tools/run.js`, `shared.md`, `npm run lint` and `npm run test:unit`\n" });
    assert.deepEqual([r.problems, r.questions], [[], []]);
    assert.deepEqual([r.verified.paths, r.verified.scripts], [3, 2]);
  });

  test("a rule in a package is about that package", () => {
    const r = look({ ...files, "packages/api/.claude/rules/x.md": "`src/a.js` and `npm run test:unit`\n" });
    assert.deepEqual([r.problems, r.questions, r.verified.paths, r.verified.scripts], [[], [], 1, 1]);
  });

  test("a missing script names the nearest package.json", () => {
    const r = look({ ...files, "packages/api/AGENTS.md": "`npm run test:gone`\n" });
    assert.deepEqual(brief(r.problems), [["missing-script", "packages/api/AGENTS.md", 1, "npm run test:gone"]]);
    assert.equal(r.problems[0].evidence[0].file, "packages/api/package.json");
  });

  test("another package's script is a question, not a problem", () => {
    const r = look({ ...files, "packages/web/package.json": pkg("test:e2e"), "packages/api/AGENTS.md": "`npm run test:e2e`\n" });
    assert.deepEqual([codes(r.problems), codes(r.questions)], [[], ["script-in-other-package"]]);
  });

  test("a package.json that cannot be read decides nothing", () => {
    const r = look({ ...files, "packages/api/package.json": "{", "packages/api/AGENTS.md": "`npm run test:gone`\n" });
    assert.deepEqual([r.problems, r.questions], [[], []]);
    assert.ok(r.notChecked.some((i) => i.code === "invalid-json" && i.file === "packages/api/package.json"));
  });

  test("a link that works from the folder of the package is a question", () => {
    const r = look({ "packages/api/.claude/rules/x.md": "[a](docs/a.md)\n", "packages/api/docs/a.md": "" });
    assert.deepEqual([codes(r.problems), codes(r.questions)], [[], ["missing-path"]]);
    assert.equal(r.questions[0].evidence[0].file, "packages/api/docs/a.md");
  });

  test("what the .gitignore of the package leaves out is not asked about", () =>
    assert.deepEqual(look({ ...files, "packages/api/.gitignore": "out/\n", "packages/api/AGENTS.md": "It goes to `src/out/a.js`.\n" }).questions, []));

  test("a name that is only like a path is not asked about", () => {
    const more = { "packages/api/login/a.js": "", "packages/api/AGENTS.md": "`login/options` answers, `SOUL.md` is a kind, `package.json/bin` too.\n" };
    assert.deepEqual(look({ ...files, ...more }).questions, []);
    const asked = look({ ...files, ...more, "packages/api/AGENTS.md": "`login/options.js` and `login/old/`\n" }).questions;
    assert.deepEqual(asked.map((i) => i.value), ["login/options.js", "login/old"]);
  });

  test("specs of a package are found", () => {
    const r = look({ "packages/api/AGENTS.md": "Specs are in `specs/`.\n", "packages/api/specs/0001-a.md": "# A\n" });
    assert.deepEqual([r.questions, r.verified.specs], [[], 1]);
  });
});

describe("--changed sees them too", () => {
  const changed = (files, list) => withRepo(files, (root) => inspect(root, readChanged(list)));

  test("a line to read again, and a file that is gone", () => {
    const files = { "packages/api/AGENTS.md": "`src/a.js` and `src/b.js`\n", "packages/api/src/a.js": "" };
    const r = changed(files, "packages/api/src/a.js\npackages/api/src/b.js\n");
    assert.deepEqual(brief(r.problems), [["removed-path", "packages/api/AGENTS.md", 1, "src/b.js"]]);
    assert.deepEqual(brief(r.review), [["cites-changed-file", "packages/api/AGENTS.md", 1, "src/a.js"]]);
  });

  test("the package.json of the package", () => {
    const files = { "package.json": pkg("test"), "packages/api/package.json": pkg("test"), "packages/api/AGENTS.md": "`npm run lint` and `npm test`\n" };
    const r = changed(files, "packages/api/package.json\n");
    assert.deepEqual(codes(r.problems), ["missing-script"]);
    assert.deepEqual(brief(r.review), [["runs-changed-script", "packages/api/AGENTS.md", 1, "packages/api/package.json"]]);
  });
});

describe("copies and examples are not this repository's instructions", () => {
  const wrong = "[x](no.md)\n";
  const skipped = {
    "node_modules/x/AGENTS.md": wrong,
    "vendor/lib/.git": "gitdir: elsewhere\n",
    "vendor/lib/AGENTS.md": wrong,
    ".gitignore": "/copies/\n",
    "copies/one/CLAUDE.md": wrong,
  };

  test("dependencies, other repositories and ignored folders are left out", () => {
    const r = look({ "AGENTS.md": "# A\n", ...skipped });
    assert.deepEqual([r.problems, r.notChecked.filter((i) => i.code === "unread-instructions")], [[], []]);
  });

  test("those of a template or a fixture are named and not read", () => {
    for (const place of ["templates/app/AGENTS.md", "test/fixtures/one/CLAUDE.md", "src/__fixtures__/AGENTS.md"]) {
      const r = look({ "AGENTS.md": "# A\n", [place]: wrong });
      assert.deepEqual(r.problems, []);
      assert.deepEqual(brief(r.notChecked.filter((i) => i.code === "unread-instructions")), [["unread-instructions", place, null, null]]);
    }
  });
});

describe("it says what it did not read", () => {
  const unread = [".claude/agents/a.md", ".claude/commands/b.md", ".claude/skills/c/SKILL.md", ".github/instructions/d.instructions.md", "CLAUDE.local.md"];
  const files = { "AGENTS.md": "# A\n", ...Object.fromEntries(unread.map((f) => [f, "[x](no.md)\n"])) };

  test("each file is named in --json", () => {
    const found = JSON.parse(cli(files, "--json").out).notChecked.find((n) => n.code === "unread-instructions");
    assert.equal(found.count, unread.length);
    assert.deepEqual(found.examples.map((e) => e.file).sort(), [...unread].sort());
  });

  test("the line at the end says how many", () => {
    assert.match(cli(files).out, /Instruction files not read: 5\./);
    assert.match(cli({ "AGENTS.md": "# A\n", "CLAUDE.local.md": "x" }).out, /Instruction files not read: 1\./);
    assert.doesNotMatch(cli({ "AGENTS.md": "# A\n" }).out, /not read/);
  });

  test("those over the limit count too", () => {
    const many = Object.fromEntries(Array.from({ length: 203 }, (_, i) => [`.claude/rules/r${i}.md`, "x\n"]));
    assert.match(cli(many).out, /Instruction files not read: 3\./);
  });
});

test("imports are followed four levels deep, as Claude Code does", () => {
  const chain = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`d${n}.md`, `@d${n + 1}.md\n[x](no${n}.md)\n`]));
  const r = look({ "CLAUDE.md": "@d1.md\n", ...chain });
  assert.deepEqual(r.problems.map((i) => i.value), ["no1.md", "no2.md", "no3.md", "no4.md"]);
});
