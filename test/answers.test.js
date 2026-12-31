// specs/0004-check-for-agents.md, part 2: problems, questions and what was not checked.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "../src/checks.js";
import { CODES } from "../src/codes.js";
import { run } from "../src/cli.js";
import { link, makeRepo, removeRepo } from "./helpers.js";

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
  test("a link to a file that does not exist, with its file and line", () => {
    const r = look({ "AGENTS.md": "# A\nRead [it](docs/old.md) and [that](GONE.md).\n", "docs/new.md": "" });
    assert.deepEqual(brief(r.problems), [
      ["broken-link", "AGENTS.md", 2, "docs/old.md"],
      ["broken-link", "AGENTS.md", 2, "GONE.md"],
    ]);
  });

  test("a link that only works on one computer", () => {
    for (const to of ["file:///home/ana/x/a.js", "/Users/ana/x/a.js", "C:/work/a.js"]) {
      assert.deepEqual(brief(look({ "AGENTS.md": `[a](${to})\n` }).problems), [["local-link", "AGENTS.md", 1, to]]);
    }
  });

  test("a link written as an example inside code is not a link", () =>
    assert.deepEqual(look({ "AGENTS.md": "Write `[title](docs/gone.md)`.\n", "docs/a.md": "" }).problems, []));

  test("every broken link is listed, not only the first five", () => {
    const cited = [1, 2, 3, 4, 5, 6, 7].map((n) => `[x](src/gone${n}.js)`).join("\n");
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
    assert.deepEqual(brief(r.questions), [["missing-path", "AGENTS.md", 1, "docs/specs"]]);
    assert.deepEqual(r.problems, []);
    const s = look({ "AGENTS.md": "Specs live in `specs/`.\n" });
    assert.ok(!s.notChecked.some((i) => i.value === "specs"));
  });

  test("a folder of spec-style tests is not an empty spec folder", () =>
    assert.deepEqual(look({ "AGENTS.md": "Browser tests: `e2e/specs/`.\n", "e2e/specs/a.spec.ts": "" }).questions, []));

  test("wording alone never verifies specs", () => {
    const r = look({ "AGENTS.md": "## Requirements\n\nRead `docs/setup.md` first.\n", "docs/setup.md": "# Setup\n" });
    assert.equal(r.verified.specs, 0);
    assert.deepEqual(r.questions, []);
    const [undeclared] = r.notChecked.filter((i) => i.code === "specs-not-declared");
    assert.deepEqual(undeclared.evidence, [{ file: "docs/setup.md", line: null, value: null }]);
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
    const r = look({ "AGENTS.md": "See `plan.md`. Start with `yarn dev`.\n", "plan.md": "Run `npm test`.\n" });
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
    "AGENTS.md": "[x](src/gone.js) `src/gone.js` `npm run test:x` `pytest` specs in `specs/` `origin/main`\n",
    "src/a.js": "",
    "package.json": {},
  });
  for (const [list, kind] of [["problems", "problem"], ["questions", "question"], ["notChecked", "not checked"]]) {
    assert.ok(r[list].length > 0, list);
    for (const item of r[list]) {
      assert.deepEqual(Object.keys(item), ["code", "file", "line", "value", "also", "evidence"]);
      assert.equal(CODES[item.code].kind, kind, item.code);
      for (const e of item.evidence) assert.deepEqual(Object.keys(e), ["file", "line", "value"]);
    }
  }
});

describe("exit codes", () => {
  const question = { ...good, "AGENTS.md": `${good["AGENTS.md"]}- Plans: \`plans/\`\n` };
  const problem = { ...good, "AGENTS.md": `${good["AGENTS.md"]}- [x](specs/gone.md)\n` };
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
    const { out } = cli({ "AGENTS.md": "[x](src/gone.js)\n", "src/a.js": "" });
    assert.match(out, /✗ AGENTS\.md:1 {2}src\/gone\.js\n.*not there/);
    assert.match(out, /1 problem\b/);
  });

  test("a question is marked apart", () => assert.match(cli({}).out, /\? /));
});

// Found by the independent review of part 2.
describe("commands that are not a contradiction", () => {
  const web = { "package.json": { scripts: { test: "x", lint: "x" } }, "web/package.json": { scripts: { "test:e2e": "x", build: "x" } } };
  const codesOf = (text, files = web) => {
    const r = look({ "AGENTS.md": text, ...files });
    return { problems: brief(r.problems).map(([c]) => c), questions: brief(r.questions).map(([c]) => c), notChecked: r.notChecked.map((i) => i.code) };
  };

  test("run in a folder that is not here", () => {
    for (const text of ["`cd site && npm run test:gone`", "```\ncd site\nnpm run test:gone\n```", "`(cd site && npm test)`"]) {
      const r = codesOf(text);
      assert.deepEqual(r.problems, [], text);
      assert.ok(r.notChecked.includes("other-folder"), text);
    }
  });

  test("a script that another package of the repository has is not checked, and says where", () => {
    const r = look({ "AGENTS.md": "Then run `npm run test:e2e`.\n", ...web });
    assert.deepEqual(r.problems, []);
    assert.deepEqual(r.questions, []);
    const [i] = r.notChecked.filter(({ code }) => code === "runs-elsewhere");
    assert.equal(i.evidence[0].file, "web/package.json");
  });

  test("flags before the name", () => {
    const r = look({ "AGENTS.md": "`npm run --silent test` `npm run -s lint` `pnpm run --if-present lint`\n", ...web });
    assert.deepEqual([r.problems, r.verified.scripts], [[], 2]);
  });

  test("patterns, files run by bun, and tools whose package has another name", () => {
    assert.ok(codesOf("`npm run test:<name>` `npm run test:*`").notChecked.includes("command-pattern"));
    for (const text of ["`npm run test:<name>`", "`npm run test:*`", "`bun run test/run.ts`", "`pnpm test-storybook`"]) {
      assert.deepEqual(codesOf(text).problems, [], text);
    }
  });

  test("a line that says it is not there, or not to use it", () => {
    for (const text of ["There is no `npm run lint:css` here.", "Never run `npm run test:prod`.", "`npm run test:old` was removed."]) {
      const r = codesOf(text);
      assert.deepEqual(r.problems, [], text);
      assert.ok(r.notChecked.includes("negated-line"), text);
    }
  });

  test("a script that may not exist, by its flags or its line", () => {
    for (const text of [
      "`npm run test:x --if-present`",
      "`npm run test:x -ws`",
      "The `npm run test:...` scripts.",
      "Create a script such as `npm run test:x`.",
      "Never run:\n\n```\nnpm run test:x\n```",
    ]) {
      assert.deepEqual(codesOf(text).problems, [], text);
    }
    const none = { "package.json": { scripts: { test: 'echo "Error: no test specified" && exit 1' } } };
    assert.deepEqual(codesOf("There are no tests yet: `npm test` is a placeholder.", none).problems, []);
  });

  test("a script name with an install word in it is still a test", () =>
    assert.deepEqual(codesOf("`npm run test:create`").problems, ["missing-script"]));

  test("an empty script runs nothing", () =>
    assert.deepEqual(codesOf("`npm test`", { "package.json": { scripts: { test: " " } } }).problems, ["placeholder-script"]));

  test("tests run through a shell script count as declared, and the script's path is checked", () => {
    assert.ok(!codesOf("`bash scripts/test.sh`", { "scripts/test.sh": "" }).notChecked.includes("tests-not-declared"));
    assert.deepEqual(codesOf("`python scripts/gone.py --all`", { "scripts/test.sh": "" }).questions, ["missing-path"]);
    assert.deepEqual(codesOf("`cd web && python scripts/gone.py`", { "scripts/test.sh": "" }).problems, []);
  });
});

describe("paths that are not a contradiction", () => {
  test("a position or a name after the file", () => {
    const cited = ["src/a.ts:12-20", "src/a.ts:L12", "src/a.ts::foo", "src/a.ts:foo()", "src/a.ts:3:1"];
    const r = look({ "AGENTS.md": cited.map((c) => `\`${c}\``).join("\n"), "src/a.ts": "" });
    assert.deepEqual([r.problems, r.verified.paths], [[], 1]);
  });

  test("an import without its extension", () =>
    assert.equal(look({ "AGENTS.md": "`src/lib/db`\n", "src/lib/db.ts": "" }).verified.paths, 1));

  test("a path that is only named is a question", () => {
    const r = look({ "AGENTS.md": "See `docs/short-title` and `docs/gone.md`.\nFolder `docs/old/`.\n", "docs/a.md": "" });
    assert.deepEqual(brief(r.questions).map(([c, , , v]) => `${c} ${v}`), ["missing-path docs/short-title", "missing-path docs/gone.md", "missing-path docs/old"]);
    assert.deepEqual(r.problems, []);
  });

  test("a link that leaves the repository or a folder without permission is there, unread", { skip: process.platform === "win32" }, () => {
    const r = look({ "AGENTS.md": "`docs/out.md` and `docs/out/x.md`\n", "docs/a.md": "", "docs/out.md": link("/etc/hosts"), "docs/out": link("/etc") });
    assert.deepEqual(r.problems, []);
    assert.deepEqual(r.notChecked.filter((i) => i.code === "unreadable-path").map((i) => i.value), ["docs/out.md", "docs/out/x.md"]);
  });

  test("links in an imported file start from that file", () => {
    const r = look({ "AGENTS.md": "@docs/g.md\n", "docs/g.md": "[x](src/x.md) [y](../src/y.md) [z](src/gone.md)\n", "docs/src/x.md": "", "src/y.md": "" });
    assert.deepEqual([brief(r.problems).map(([, , , v]) => v), r.verified.paths], [["docs/src/gone.md"], 2]);
  });

  test("templates and patterns are listed, not judged", () => {
    const cited = ["docs/NNNN-title.md", "docs/YYYY-MM-DD.md", "src/*.gone", "src/{a,b}.ts", "docs/<name>.md", "docs/.../x.md"];
    const r = look({ "AGENTS.md": cited.map((c) => `\`${c}\``).join("\n"), "src/a.ts": "", "docs/a.md": "" });
    assert.deepEqual(r.problems, []);
    assert.equal(r.notChecked.filter((i) => i.code === "path-pattern").length, cited.length);
  });

  test("the project's own path is not someone else's", () =>
    assert.equal(look({ "AGENTS.md": "The project's `src/gone.ts`.\n", "src/a.ts": "" }).questions.length, 1));

  test("DECISIONS.md says what it is", () =>
    assert.equal(look({ "AGENTS.md": "`docs/DECISIONS.md`\n", "docs/DECISIONS.md": "x" }).verified.specs, 1));
});

describe("nothing is dropped in silence", () => {
  const codes = (files) => look(files).notChecked.map((i) => i.code);

  test("link targets with spaces, a query or a definition elsewhere are read", () => {
    const r = look({ "AGENTS.md": "[a](docs/My%20Gone.md) [b](docs/gone.md?raw=1) [c][ref]\n\n[ref]: docs/ref-gone.md\n", "docs/a.md": "" });
    assert.deepEqual(brief(r.problems).map(([, , , v]) => v), ["docs/My Gone.md", "docs/gone.md", "docs/ref-gone.md"]);
  });

  test("paths above the repository, and code blocks", () => {
    assert.ok(codes({ "AGENTS.md": "`../x/y.md`\n" }).includes("outside-path"));
    assert.ok(codes({ "AGENTS.md": "```\nsrc/a.js  the entry\n```\n" }).includes("code-block"));
  });

  test("the end of a very large file, and files over the limit", () => {
    assert.ok(codes({ "AGENTS.md": "word\n".repeat(120_000) }).includes("large-file"));
    const big = codes({ "AGENTS.md": "`npm test`", "package.json": `{"a":"${"x".repeat(600_000)}"}` });
    assert.ok(big.includes("large-file") && !big.includes("invalid-json"));
    const rules = Object.fromEntries([...Array(210).keys()].map((i) => [`.cursor/rules/${i}.mdc`, "x"]));
    assert.equal(codes(rules).filter((c) => c === "unread-instructions").length, 10);
  });

  test("a package.json that is not an object", () => {
    for (const text of ["null", "0", '""', "[]"]) assert.ok(codes({ "AGENTS.md": "`npm test`", "package.json": text }).includes("invalid-json"), text);
  });

  test("a spec folder with other kinds of files does not hide that no specs were found", () =>
    assert.ok(codes({ "AGENTS.md": "`api/specs/`\n", "api/specs/a.yaml": "" }).includes("specs-not-declared")));

  test("rules in a .clinerules folder are instructions", () =>
    assert.deepEqual(look({ ".clinerules/a.md": "x" }).questions, []));
});

test("many paths and ignore rules stay fast", () => {
  const n = [...Array(8000).keys()];
  const files = { "AGENTS.md": n.map((i) => `\`src/f${i}.js\``).join("\n"), ".gitignore": n.map((i) => `/x/${i}`).join("\n"), "src/a.js": "" };
  // The best of three: a busy CI machine can stall one run, and slow code is slow in all of them.
  let best = Infinity;
  for (let i = 0; i < 3 && best >= 2500; i++) {
    const from = performance.now();
    look(files);
    best = Math.min(best, performance.now() - from);
  }
  assert.ok(best < 2500, `${Math.round(best)} ms`);
});

// Part 3. Each case comes from a repository of the 2026-12-23 sample.
describe("a path that is not there, and why", () => {
  const why = (text, files = {}) => {
    const r = look({ "AGENTS.md": text, "src/a.ts": "", "docs/a.md": "", ...files });
    assert.deepEqual(r.problems, []);
    return [...r.questions, ...r.foundElsewhere, ...r.notChecked].filter((i) => !/-(declared|doc)$/.test(i.code)).map((i) => `${i.code} ${i.value}`);
  };

  test("cited in part: it is somewhere else in the repository", () =>
    assert.deepEqual(why("`x11/dri3.rs` `platform.sh` `core/db/`", { "src/x11/dri3.rs": "", "ops/platform.sh": "", "src/core/db/x.ts": "" }), [
      "found-elsewhere x11/dri3.rs",
      "found-elsewhere platform.sh",
      "found-elsewhere core/db",
    ]));

  test("moved: the question says where a file with that name is", () => {
    const r = look({ "AGENTS.md": "`docs/setup.md`", "docs/a.md": "", "guides/setup.md": "" });
    assert.deepEqual(r.questions[0].evidence.map((e) => e.file), ["guides/setup.md"]);
  });

  test("ignored by git with a pattern, a folder's content or a nested file", () => {
    const ignore = { ".gitignore": "*.local.md\nprivate/*\n!private/kept.md\n", "private/kept.md": "", "app/.gitignore": "/local.properties\n", "app/x": "" };
    assert.deepEqual(why("`docs/hosting.local.md` `private/history.md` `app/local.properties`", ignore), [
      "ignored-by-git docs/hosting.local.md",
      "ignored-by-git private/history.md",
      "ignored-by-git app/local.properties",
    ]);
  });

  test("a document named in capitals at the root is asked about, a data file is not", () =>
    assert.deepEqual(why("`PLAN.md` and `daily.json`"), ["missing-path PLAN.md", "unknown-folder daily.json"]));

  test("the same fact on several lines is one result with every place", () => {
    const r = look({ "AGENTS.md": "`docs/gone.md`\n\n`docs/gone.md`\n", "CLAUDE.md": "`docs/gone.md`\n", "docs/a.md": "" });
    assert.equal(r.questions.length, 1);
    assert.deepEqual([r.questions[0].line, r.questions[0].also], [1, [{ file: "AGENTS.md", line: 3 }, { file: "CLAUDE.md", line: 1 }]]);
  });

  test("inside a submodule", () =>
    assert.deepEqual(why("`vendor/kit/docker/`", { ".gitmodules": '[submodule "kit"]\n\tpath = vendor/kit\n\turl = x\n', "vendor/kit/": null }), [
      "submodule-path vendor/kit/docker",
    ]));

  test("created later, or an example", () => {
    for (const text of ["Put the page in `docs/week.md`.", "Create `docs/plan.md` when there is one.", "A new tool, for example `src/tool.ts`."]) {
      assert.match(why(text)[0], /^later-path /, text);
    }
  });

  test("absent, also when the sentence began on the line before", () => {
    for (const text of ["closed; do not reintroduce `src/x.md` or\n`docs/WORKFLOW.md` as a fallback.", "`docs/old.md` was **removed**.", "Legacy paths: `docs/old.md`."]) {
      assert.ok(why(text).every((w) => /^(negated-line|partial-path)/.test(w)), text);
    }
  });

  test("in another repository", () => {
    for (const text of ["The website reads its `src/source.js`.", "See the private repo's `docs/LICENSES.md`."]) {
      assert.match(why(text)[0], /^other-repository /, text);
    }
  });
});

describe("commands, part 3", () => {
  const codes = (text) => look({ "AGENTS.md": text }).notChecked.map((i) => i.code);
  test("a linter's name alone is not a command", () => assert.ok(codes("We use `biome`.").includes("linter-not-declared")));
  test("tools in a dependency folder, and other linters and type checks", () => {
    assert.ok(!codes("`vendor/bin/phpunit --testdox`").includes("tests-not-declared"));
    for (const cmd of ["go vet ./...", "gofmt -l .", "dotnet format", "tsc --noEmit", "node_modules/.bin/eslint ."]) {
      assert.ok(!codes(`\`${cmd}\``).includes("linter-not-declared"), cmd);
    }
  });
  test("a comment after a command is not part of it", () =>
    assert.equal(look({ "AGENTS.md": "```\npytest -q   # all tests\n```" }).notChecked.find((i) => i.code === "tool-command").value, "pytest -q"));
});
