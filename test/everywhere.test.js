// specs/0007-the-agent-can-trust-the-answer.md, part 1: every instruction file an agent would load.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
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
  const unread = [".claude/agents/a.md", ".claude/commands/b.md", "web/.claude/skills/c/SKILL.md", ".github/instructions/d.instructions.md", "CLAUDE.local.md"];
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

// What an independent review of this part broke.
describe("instructions that are not about this project, or are there twice", () => {
  const wrong = "[x](gone.md) and `npm run lint`\n";
  const base = { "AGENTS.md": "# A\n", "package.json": pkg("test") };
  const unread = (r) => r.notChecked.filter((i) => i.code === "unread-instructions").map((i) => i.file);

  test("the worktrees of an agent are left out, ignored or not", () => {
    const tree = { ".claude/worktrees/w/.git": "gitdir: x\n", ".claude/worktrees/w/AGENTS.md": wrong, ".claude/worktrees/w/.claude/rules/a.md": wrong };
    for (const more of [{}, { ".gitignore": ".claude/worktrees/\n" }]) assert.deepEqual(look({ ...base, ...tree, ...more }).problems, []);
  });

  test("an ignored folder is not read, but the root's own .claude/ is", () => {
    assert.deepEqual(look({ ...base, ".gitignore": "/copies/\n", "copies/CLAUDE.md": "`npm run lint`\n" }).problems, []);
    assert.equal(look({ ...base, ".gitignore": ".claude/\n", ".claude/rules/a.md": "`npm run lint`\n" }).problems.length, 1);
  });

  for (const folder of ["vendor/z", "third_party/lib", "packages/create-x/template-react", "boilerplate", "starters/x", "tests/data", "src/__tests__", "testdata", "scaffolds/a", ".claude/skills/s/templates"]) {
    test(`${folder}/ is named, not read`, () => {
      const r = look({ ...base, [`${folder}/CLAUDE.md`]: wrong });
      assert.deepEqual([r.problems, unread(r)], [[], [`${folder}/CLAUDE.md`]]);
    });
  }

  test("a rule about templates is a rule", () => assert.equal(look({ ...base, ".claude/rules/templates/a.md": wrong }).problems.length, 2));

  test("the rules of other tools in a subfolder are named", () => {
    const others = ["a/.clinerules", "a/.cursor/rules/x.mdc", "a/.cursorrules", "a/.windsurfrules", "a/GEMINI.md"];
    assert.deepEqual(unread(look({ ...base, ...Object.fromEntries(others.map((f) => [f, wrong])) })).sort(), others);
  });

  test("an example without its package.json is asked about", () => {
    const r = look({ ...base, "examples/app/AGENTS.md": "`npm run lint`\n" });
    assert.deepEqual([r.problems, codes(r.questions)], [[], ["no-package-json"]]);
  });

  test("a link to another file is read once, where the file is", { skip: process.platform === "win32" }, () => {
    const files = { "AGENTS.md": "[a](docs/a.md)\n", "docs/a.md": "", "shared/AGENTS.md": "[s](setup.md) and `src/one.js`\n", "shared/setup.md": "", "shared/src/z.js": "", "packages/api/src/one.js": "" };
    withRepo(files, (root) => {
      fs.mkdirSync(path.join(root, ".claude"));
      fs.symlinkSync("../AGENTS.md", path.join(root, ".claude/CLAUDE.md"));
      fs.symlinkSync("../../shared/AGENTS.md", path.join(root, "packages/api/CLAUDE.md"));
      const r = inspect(root);
      // docs/a.md, shared/setup.md, and packages/api/src/one.js, which the shared file means there.
      assert.deepEqual([r.problems, r.questions, r.verified.paths], [[], [], 3]);
    });
  });

  test("a folder of rules shared with a link is read, and a loop is not", { skip: process.platform === "win32" }, () => {
    withRepo({ ...base, "shared/a.md": "`npm run lint`\n", ".claude/rules/b.md": "x\n" }, (root) => {
      fs.symlinkSync("../../shared", path.join(root, ".claude/rules/shared"));
      fs.symlinkSync("..", path.join(root, ".claude/rules/up"));
      assert.deepEqual(brief(inspect(root).problems), [["missing-script", "shared/a.md", 1, "npm run lint"]]);
    });
  });
});

describe("a file speaks from the place that loads it", () => {
  const placeholder = { scripts: { test: 'echo "Error: no test specified" && exit 1' } };

  test("a script that works wins over a placeholder", () => {
    const files = { "package.json": pkg("test"), "packages/api/package.json": placeholder };
    assert.deepEqual(look({ ...files, "packages/api/AGENTS.md": "`npm test`\n" }).problems, []);
    assert.deepEqual(codes(look({ ...files, "package.json": pkg("build"), "packages/api/AGENTS.md": "`npm test`\n" }).problems), ["placeholder-script"]);
  });

  test("a document that the root imports is about the root", () => {
    const files = { "AGENTS.md": "@docs/agents.md\n", "package.json": pkg("test"), "docs/package.json": pkg("lint") };
    const r = look({ ...files, "docs/agents.md": "Read `PLAN.md` first, then `npm run lint`.\n" });
    assert.deepEqual(codes(r.questions).sort(), ["missing-path", "script-in-other-package"]);
  });

  test("a document that a package imports is about the package", () => {
    const r = look({ "packages/api/CLAUDE.md": "@docs/a.md\n", "packages/api/docs/a.md": "`src/a.js` and `npm test`\n", "packages/api/src/a.js": "", "packages/api/package.json": pkg("test"), "package.json": pkg("lint") });
    assert.deepEqual([r.problems, r.questions, r.verified.paths, r.verified.scripts], [[], [], 1, 1]);
  });

  test("a file with the name of the spec folder is not the folder", () =>
    assert.deepEqual(codes(look({ "AGENTS.md": "Specs are in `specs/`.\n", "specs.md": "# S\n" }).questions), ["missing-spec-folder"]));

  test("many folders deep it is still fast, and it looks near and at the root", () => {
    const deep = Array.from({ length: 20 }, (_, i) => `d${i}`).join("/");
    const lines = Array.from({ length: 400 }, (_, i) => `\`src/x/gone${i}.js\` and \`npm run test:n${i}\`\n`).join("");
    const start = performance.now();
    const r = look({ "package.json": pkg("test"), "src/x/a.js": "", [`${deep}/b.js`]: "", [`${deep}/AGENTS.md`]: `\`b.js\` \`src/x/a.js\`\n${lines}` });
    assert.equal(r.verified.paths, 2);
    assert.equal(r.problems.length, 400);
    assert.ok(performance.now() - start < 3000);
  });
});

describe("--changed knows which package changed", () => {
  const changed = (files, list) => withRepo(files, (root) => inspect(root, readChanged(list)));
  const both = { "src/index.ts": "", "packages/api/src/index.ts": "", "packages/api/AGENTS.md": "`src/index.ts`\n" };

  test("the file of the package comes first", () => {
    assert.deepEqual(codes(changed(both, "packages/api/src/index.ts\n").review), ["cites-changed-file"]);
    assert.deepEqual(changed(both, "src/index.ts\n").review, []);
  });

  test("when the package's is gone, the root's does not hide it", () => {
    const rest = { "src/index.ts": "", "packages/api/AGENTS.md": both["packages/api/AGENTS.md"] };
    assert.deepEqual(codes(changed(rest, "packages/api/src/index.ts\n").review), ["names-removed-file"]);
  });

  test("a file removed elsewhere is asked about, not a problem", () => {
    const r = changed({ "packages/web/AGENTS.md": "`src/old.ts`\n", "packages/web/src/a.ts": "" }, "src/old.ts\n");
    assert.deepEqual([r.problems, codes(r.questions)], [[], ["missing-path"]]);
  });

  test("plain text about a file that is there is not about another package's", () => {
    const files = { "packages/web/AGENTS.md": "See src/index.ts here.\n", "packages/web/src/index.ts": "" };
    assert.deepEqual(changed(files, "packages/api/src/index.ts\n").review, []);
  });

  test("the Makefile of the package", () =>
    assert.deepEqual(codes(changed({ "a/Makefile": "test:\n", "a/AGENTS.md": "`make test`\n" }, "a/Makefile\n").review), ["runs-changed-script"]));
});

test("a file deeper than anyone works is named, not read", () => {
  const r = look({ "AGENTS.md": "# A\n", [`${"d/".repeat(40)}AGENTS.md`]: "[x](gone.md)\n" });
  assert.deepEqual([r.problems, r.notChecked.filter((i) => i.code === "unread-instructions").length], [[], 1]);
});

test("the root's files are read before those of the packages", () => {
  const many = Object.fromEntries(Array.from({ length: 205 }, (_, i) => [`a/p${i}/AGENTS.md`, "x\n"]));
  const r = look({ ...many, "z/CLAUDE.md": "x\n", ".claude/rules/z.md": "x\n" });
  const unread = r.notChecked.filter((i) => i.code === "unread-instructions").map((i) => i.file);
  assert.equal(unread.length, 7);
  assert.ok(unread.every((f) => f.startsWith("a/")));
});

test("linked documents have their own limit", () => {
  const docs = Array.from({ length: 53 }, (_, i) => `docs/d${i}.md`);
  const r = look({ "AGENTS.md": docs.map((d) => `[d](${d})\n`).join(""), ...Object.fromEntries(docs.map((d) => [d, "x\n"])) });
  assert.deepEqual(r.notChecked.filter((i) => i.code === "too-many-files").map((i) => i.value), ["3"]);
});
