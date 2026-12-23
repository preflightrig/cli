// specs/0004-check-for-agents.md, part 2: problems, questions and what was not checked.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "../src/checks.js";
import { CODES } from "../src/codes.js";
import { run } from "../src/cli.js";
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
const has = (items, code) => items.some((i) => i.code === code);

function cli(files, ...options) {
  return withRepo(files, (root) => {
    let out = "";
    const code = run(["check", root, ...options], { cwd: root, env: {}, isTTY: false, stdout: (s) => (out += s), stderr() {} });
    return { code, out };
  });
}

const good = {
  "AGENTS.md": "# Rules\n\n- Specs: `specs/`\n- Tests: `npm test`\n- Lint: `npm run lint`\n",
  "specs/0001-login.md": "# Login\n",
  "package.json": { scripts: { test: "node --test", lint: "eslint ." } },
};

describe("problems: the files contradict the instructions", () => {
  test("a cited path that does not exist, with its file and line", () => {
    const r = look({ "AGENTS.md": "# A\nRun `scripts/old-sync.mjs`.\n", "scripts/new.mjs": "" });
    assert.deepEqual(brief(r.problems), [["missing-path", "AGENTS.md", 2, "scripts/old-sync.mjs"]]);
  });

  test("every broken path is listed, not only the first five", () => {
    const cited = [1, 2, 3, 4, 5, 6, 7].map((n) => `\`src/gone${n}.js\``).join("\n");
    assert.equal(look({ "AGENTS.md": cited, "src/a.js": "" }).problems.length, 7);
  });

  test("a declared script that is not in package.json", () => {
    const r = look({ "AGENTS.md": "Run `npm run test:all` and `npm run lint:css`.\n", "package.json": { scripts: { test: "vitest" } } });
    assert.deepEqual(brief(r.problems), [
      ["missing-script", "AGENTS.md", 1, "npm run test:all"],
      ["missing-script", "AGENTS.md", 1, "npm run lint:css"],
    ]);
    assert.equal(r.problems[0].evidence[0].file, "package.json");
  });

  test("a declared npm test that is still npm's placeholder", () => {
    const r = look({ "AGENTS.md": "Run `npm test`.\n", "package.json": { scripts: { test: 'echo "Error: no test specified" && exit 1' } } });
    assert.deepEqual(brief(r.problems), [["placeholder-script", "AGENTS.md", 1, "npm test"]]);
  });

  test("pnpm, yarn and bun also run installed tools, so those are not missing scripts", () => {
    const r = look({
      "AGENTS.md": "`pnpm vitest` `yarn my-lint` `bun run eslint` `yarn test:gone`\n",
      "package.json": { scripts: {}, devDependencies: { "my-lint": "1" } },
    });
    assert.deepEqual(brief(r.problems), [["missing-script", "AGENTS.md", 1, "yarn test:gone"]]);
  });
});

describe("questions: signs the files cannot settle", () => {
  test("no agent instructions, or only empty ones", () => {
    for (const files of [{}, { "AGENTS.md": " \n" }, { ".cursor/rules/": null }]) {
      const r = look(files);
      assert.deepEqual(brief(r.questions), [["no-instructions", null, null, null]]);
      assert.deepEqual(r.problems, []);
    }
  });

  test("a spec folder the instructions name and is not there, or holds nothing", () => {
    assert.deepEqual(brief(look({ "AGENTS.md": "Specs live in `specs/`.\n" }).questions), [
      ["missing-spec-folder", "AGENTS.md", 1, "specs"],
    ]);
    for (const files of [{ "specs/": null }, { "specs/README.md": "x" }]) {
      assert.ok(has(look({ "AGENTS.md": "Specs live in `specs/`.\n", ...files }).questions, "empty-spec-folder"));
    }
  });

  test("one finding for one fact: a missing spec folder is not also a missing path or not checked", () => {
    const r = look({ "AGENTS.md": "Specs live in `docs/specs/`.\n", "docs/a.md": "" });
    assert.deepEqual(brief(r.problems), [["missing-path", "AGENTS.md", 1, "docs/specs"]]);
    assert.deepEqual(r.questions, []);
    const s = look({ "AGENTS.md": "Specs live in `specs/`.\n" });
    assert.ok(!s.notChecked.some((i) => i.value === "specs"));
  });

  test("a folder of spec-style tests is not an empty spec folder", () =>
    assert.deepEqual(look({ "AGENTS.md": "Browser tests: `e2e/specs/`.\n", "e2e/specs/a.spec.ts": "" }).questions, []));

  test("wording alone never verifies specs", () => {
    const r = look({ "AGENTS.md": "## Requirements\n\nRead `docs/setup.md` first.\n", "docs/setup.md": "# Setup\n" });
    assert.equal(r.verified.specs, 0);
    assert.deepEqual(brief(r.questions), [["specs-by-wording", "AGENTS.md", 3, "docs/setup.md"]]);
  });

  test("an npm script, and no package.json at the root", () =>
    assert.ok(has(look({ "AGENTS.md": "Run `npm test`.\n", "web/package.json": "{}" }).questions, "no-package-json")));
});

describe("not checked, with the reason", () => {
  test("paths: optional, ignored by git, in another repository, or in no known folder", () => {
    const r = look({
      "AGENTS.md": [
        "Private context if present: `_docs/private.md`.",
        "Local notes: `notes/mine.md`.",
        "It lives in the vault's",
        "`_docs/three-pillars-os.md`.",
        "Push to `origin/main`.",
      ].join("\n"),
      ".gitignore": "notes/\n",
      "_docs/a.md": "",
      "notes/": null,
    });
    assert.deepEqual(r.problems, []);
    assert.deepEqual(brief(r.notChecked).filter(([c]) => !c.endsWith("-not-declared")), [
      ["optional-path", "AGENTS.md", 1, "_docs/private.md"],
      ["ignored-by-git", "AGENTS.md", 2, "notes/mine.md"],
      ["other-repository", "AGENTS.md", 4, "_docs/three-pillars-os.md"],
      ["unknown-folder", "AGENTS.md", 5, "origin/main"],
    ]);
  });

  test("a command that runs a tool directly is not called verified", () => {
    const r = look({ "AGENTS.md": "Tests: `pytest -q`\n", "tests/test_a.py": "" });
    assert.equal(r.verified.scripts, 0);
    assert.ok(brief(r.notChecked).some(([c, , , v]) => c === "tool-command" && v === "pytest -q"));
    assert.ok(!has(r.notChecked, "tests-not-declared"));
  });

  test("commands that are not tests or linters, and docs the instructions link to", () => {
    const r = look({ "AGENTS.md": "See `plan.md`. Start with `npm run dev`.\n", "plan.md": "Run `npm test`.\n" });
    assert.ok(has(r.notChecked, "other-command"));
    assert.ok(brief(r.notChecked).some(([c, f]) => c === "linked-doc" && f === "plan.md"));
    assert.deepEqual(r.problems, []);
  });

  test("a package.json that is not valid JSON proves nothing about its scripts", () => {
    const r = look({ "AGENTS.md": "Run `npm test`.\n", "package.json": "{ not json" });
    assert.deepEqual(r.problems, []);
    assert.ok(has(r.notChecked, "invalid-json"));
  });

  test("a line too long to read whole", () =>
    assert.ok(has(look({ "AGENTS.md": `a\n${"x".repeat(10_001)}\n` }).notChecked, "long-line")));

  test("specs, tests and a linter that nobody declares, with what was found", () => {
    const r = look({
      "AGENTS.md": "# Rules\n",
      "docs/adr/0001-db.md": "# DB\n",
      "package.json": { scripts: { "test:unit": "vitest" } },
      "ruff.toml": "",
    });
    const found = Object.fromEntries(r.notChecked.map((i) => [i.code, i.evidence.map((e) => e.file + (e.value ? ` ${e.value}` : ""))]));
    assert.deepEqual(found, {
      "specs-not-declared": ["docs/adr/"],
      "tests-not-declared": ["package.json test:unit"],
      "linter-not-declared": ["ruff.toml"],
    });
    assert.deepEqual([...r.problems, ...r.questions], []);
  });
});

describe("verified means a named thing was found where the instructions say", () => {
  test("counts paths, scripts and spec folders", () =>
    assert.deepEqual(look(good).verified, { paths: 1, scripts: 2, specs: 1 }));

  test("a spec folder named in a linked doc, or through one of its files", () => {
    const r = look({ "AGENTS.md": "Read `AI_PROTOCOL.md`.\n", "AI_PROTOCOL.md": "Specs live in `work/specs/`.\n", "work/specs/a.md": "x" });
    assert.equal(r.verified.specs, 1);
    assert.equal(look({ "CLAUDE.md": "`decisions/0002-a.md`\n", "decisions/0002-a.md": "x" }).verified.specs, 1);
  });
});

test("every item has the same shape and a known code of its kind", () => {
  const r = look({
    "AGENTS.md": "`src/gone.js` `npm run test:x` `pytest` specs in `specs/` `origin/main`\n",
    "src/a.js": "",
    "package.json": {},
  });
  for (const [list, kind] of [["problems", "problem"], ["questions", "question"], ["notChecked", "not checked"]]) {
    assert.ok(r[list].length > 0, list);
    for (const item of r[list]) {
      assert.deepEqual(Object.keys(item), ["code", "file", "line", "value", "evidence"]);
      assert.equal(CODES[item.code].kind, kind, item.code);
      for (const e of item.evidence) assert.deepEqual(Object.keys(e), ["file", "line", "value"]);
    }
  }
});

describe("exit codes", () => {
  const question = { ...good, "AGENTS.md": `${good["AGENTS.md"]}- Plans: \`plans/\`\n` };
  const problem = { ...good, "AGENTS.md": `${good["AGENTS.md"]}- \`specs/gone.md\`\n` };
  for (const [name, files, normal, strict] of [
    ["nothing to report", good, 0, 0],
    ["a question", question, 0, 1],
    ["a problem", problem, 1, 1],
    ["no specs and no linter", { "AGENTS.md": "Use pnpm.\n" }, 0, 0],
    ["no instructions", {}, 0, 1],
  ]) {
    test(name, () => {
      assert.equal(cli(files).code, normal);
      assert.equal(cli(files, "--strict").code, strict);
    });
  }
});

describe("text output", () => {
  test("nothing to report: one line, and no score", () => {
    const { out } = cli(good);
    assert.equal(out.trim().split("\n").length, 1);
    assert.match(out, /No problems/);
    assert.doesNotMatch(out, /\d of \d|verified · /);
  });

  test("a repository without specs or a linter: one line that says so", () => {
    const { out } = cli({ "AGENTS.md": "Run `npm test`.\n", "package.json": { scripts: { test: "x" } } });
    assert.equal(out.trim().split("\n").length, 1);
    assert.match(out, /Not declared: specs, linter\./);
  });

  test("a problem shows where, what and what to do", () => {
    const { out } = cli({ "AGENTS.md": "`src/gone.js`\n", "src/a.js": "" });
    assert.match(out, /✗ AGENTS\.md:1 {2}src\/gone\.js\n.*does not exist/);
    assert.match(out, /1 problem\b/);
  });

  test("a question is marked apart", () => assert.match(cli({}).out, /\? /));
});

test("--json carries the four lists", () => {
  const report = JSON.parse(cli(good, "--json").out);
  assert.deepEqual(Object.keys(report), ["version", "root", "verified", "problems", "questions", "notChecked"]);
});
