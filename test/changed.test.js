// specs/0004-check-for-agents.md, part 5: what did my change make false?
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { run } from "../src/cli.js";
import { makeRepo, removeRepo } from "./helpers.js";

const BIN = fileURLToPath(new URL("../bin/preflightrig.js", import.meta.url));
const repo = {
  "AGENTS.md": [
    "# Rules",
    "The entry point is `src/main.js`; it starts the server.",
    "Dates go through `src/dates.js`.",
    "Old notes: `docs/gone.md`.",
    "Tests: `npm test`. Build: `npm run build`.",
    "Queue code is in `src/queue/`.",
    "Everything is in `src/`.",
  ].join("\n"),
  "src/main.js": "",
  "src/other.js": "",
  "docs/a.md": "",
  "package.json": { scripts: { test: "node --test", build: "x" } },
};

function changed(stdin, files = repo, ...options) {
  const root = makeRepo(files);
  try {
    let out = "";
    let err = "";
    const io = { cwd: root, env: {}, isTTY: false, stdin: () => stdin, stdout: (s) => (out += s), stderr: (s) => (err += s) };
    const code = run(["check", root, "--changed", "-", ...options], io);
    return { code, out, err };
  } finally {
    removeRepo(root);
  }
}
const json = (stdin, files) => JSON.parse(changed(stdin, files, "--json").out);
const brief = (items) => items.map((i) => `${i.code} ${i.line} ${i.value}`);

describe("check --changed -", () => {
  test("a file that changed: the lines about it, with their text, to read again", () => {
    const r = json("src/main.js\n");
    assert.deepEqual(brief(r.review), ["cites-changed-file 2 src/main.js"]);
    assert.equal(r.review[0].evidence[0].value, "The entry point is `src/main.js`; it starts the server.");
    assert.deepEqual([r.problems, r.questions], [[], []]);
  });

  test("a file or folder that was removed and is still cited is a problem", () => {
    const r = json("src/dates.js\nsrc/queue/a.js\nsrc/queue/b.js\n");
    assert.deepEqual(brief(r.problems), ["removed-path 3 src/dates.js", "removed-path 6 src/queue"]);
    assert.equal(changed("src/dates.js\n").code, 1);
  });

  test("a removed file says where one with that name is now, also when its first folder is gone", () => {
    const files = { "AGENTS.md": "Read `lib/dates.js`.\n", "src/dates.js": "" };
    const [p] = json("lib/dates.js\nsrc/dates.js\n", files).problems;
    assert.deepEqual([p.code, p.evidence[0].file], ["removed-path", "src/dates.js"]);
  });

  test("a line that says the file is gone is not a problem", () =>
    assert.deepEqual(json("src/x.js\n", { "AGENTS.md": "`src/x.js` was removed.\n", "src/a.js": "" }).problems, []));

  test("a line that already says where it went is not a problem", () => {
    for (const text of [
      "`src/x.js` moved to `src/a.js`.", "`src/x.js` was moved to `src/a.js`.", "`src/x.js` was replaced by `src/a.js`.",
      "`src/x.js` was merged into `src/a.js`.", "The entry (formerly `src/x.js`) is `src/a.js`.", "It used to live in `src/x.js`.",
      "Renamed from `src/x.js` to `src/a.js`.", "`src/x.js` → `src/a.js`", "`src/x.js` -> `src/a.js`",
    ]) {
      assert.deepEqual(json("src/x.js\n", { "AGENTS.md": text, "src/a.js": "" }).problems, [], text);
    }
  });

  test("only the end of a removed path is cited: a question, which names it", () => {
    const r = json("test/fixtures/config.json\nsrc/db.ts\n", { "AGENTS.md": "Settings: `config.json`. Data: `src/db`.\n", "src/a.js": "" });
    assert.deepEqual([r.problems, brief(r.questions)], [[], ["missing-path 1 config.json", "missing-path 1 src/db"]]);
    assert.deepEqual(r.questions.map((q) => q.evidence[0].file), ["test/fixtures/config.json", "src/db.ts"]);
  });

  test("a removed file named in a tree or in plain text: lines to read again", () => {
    const files = { "AGENTS.md": "```\n├── composer.json\n└── src/x.js\n```\nThen edit src/x.js by hand.\n", "src/a.js": "" };
    assert.deepEqual(brief(json("composer.json\nsrc/x.js\n", files).review), ["names-removed-file 2 composer.json", "names-removed-file 3 src/x.js"]);
  });

  test("the file at the root is the one a bare name means, even if others share it", () => {
    const r = json("README.md\n", { "AGENTS.md": "Read README.md first.\n", "docs/README.md": "" });
    assert.deepEqual(brief(r.review), ["names-removed-file 1 README.md"]);
  });

  test("it says when it had nothing to look at", () => {
    assert.match(changed("src/a.js\n", { "src/a.js": "" }).out, /No agent instructions/);
    assert.match(changed("").out, /list was empty/i);
  });

  test("nothing else is reported: old problems stay for the full check", () => {
    const r = json("src/other.js\n");
    assert.deepEqual([r.problems, r.questions, r.review], [[], [], []]);
    const { code, out } = changed("src/other.js\n");
    assert.equal(code, 0);
    assert.equal(out.trim().split("\n").length, 1);
  });

  test("package.json: one result for all the lines with its scripts", () => {
    const files = { ...repo, "AGENTS.md": "`npm test`\n`npm run build`\nScripts are in `package.json`.\n" };
    const { review } = json("package.json\n", files);
    assert.deepEqual(brief(review), ["runs-changed-script 1 package.json"]);
    assert.deepEqual(review[0].also, [{ file: "AGENTS.md", line: 2 }, { file: "AGENTS.md", line: 3 }]);
  });

  test("changelogs and the instructions themselves are not something to read again", () => {
    const files = { "AGENTS.md": "Add a line to `CHANGELOG.md`. See `CLAUDE.md`.\n", "CLAUDE.md": "x", "CHANGELOG.md": "" };
    assert.deepEqual(json("CHANGELOG.md\nCLAUDE.md\n", files).review, []);
  });

  test("package.json without a script the instructions use is a problem", () => {
    const files = { ...repo, "package.json": { scripts: { build: "x" } } };
    assert.deepEqual(brief(json("package.json\n", files).problems), ["missing-script 5 npm test"]);
  });

  test("instructions that changed: everything found in them", () =>
    assert.deepEqual(brief(json("AGENTS.md\n").questions), ["missing-path 3 src/dates.js", "missing-path 4 docs/gone.md", "missing-path 6 src/queue"]));

  test("a path cited in part, when only one file ends like that", () => {
    const files = { "AGENTS.md": "`x11/dri3.rs` and `index.ts`\n", "src/x11/dri3.rs": "", "a/index.ts": "", "b/index.ts": "" };
    assert.deepEqual(brief(json("src/x11/dri3.rs\na/index.ts\n", files).review), ["cites-changed-file 1 x11/dri3.rs"]);
  });

  test("lists separated by NUL, with quotes from git, empty, or with paths outside", () => {
    assert.equal(json("src/other.js\0src/main.js\0").review.length, 1);
    assert.equal(json('"src/a\\303\\261o.js"\n', { "AGENTS.md": "`src/año.js`\n", "src/año.js": "" }).review.length, 1);
    assert.equal(changed("").code, 0);
    assert.deepEqual(json("../x.js\n/etc/hosts\nsrc/main.js\n").changed, { paths: 1, outside: 2 });
  });

  test("the review never fails, not even with --strict", () => {
    assert.equal(changed("src/main.js\n", repo, "--strict").code, 0);
    assert.match(changed("src/main.js\n").out, /AGENTS\.md:2 {2}src\/main\.js/);
  });

  test("--changed takes only -, and needs a list", () => {
    const root = makeRepo(repo);
    const io = { cwd: root, env: {}, isTTY: false, stdin: () => null, stdout() {}, stderr() {} };
    try {
      assert.equal(run(["check", "--changed"], io), 2);
      assert.equal(run(["check", "--changed", "a.js"], io), 2);
      assert.equal(run(["check", "--changed", "-"], io), 2);
      assert.equal(run(["check", "-"], io), 2);
    } finally {
      removeRepo(root);
    }
  });

  test("the real command reads standard input", () => {
    const root = makeRepo(repo);
    try {
      const r = spawnSync(process.execPath, [BIN, "check", root, "--changed", "-"], { input: "src/dates.js\n", encoding: "utf8" });
      assert.deepEqual([r.status, r.stderr], [1, ""]);
    } finally {
      removeRepo(root);
    }
  });
});
