// specs/0007-the-agent-can-trust-the-answer.md, part 2: --changed separates what you broke.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { run } from "../src/cli.js";
import { readChanged } from "../src/changed.js";
import { makeRepo, removeRepo } from "./helpers.js";

const pkg = (scripts) => `${JSON.stringify({ name: "x", scripts, dependencies: { a: "1" } }, null, 2)}\n`;
const NORMAL = ["diff", "--no-renames", "--relative", "HEAD"];

/** Commits `files`, writes `edits` (null deletes), and checks what git says. */
function after(files, edits, { git: ask = NORMAL, options = [], config = [] } = {}) {
  const root = makeRepo(files);
  try {
    const git = (...args) =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", ...config, ...args], { cwd: root, encoding: "utf8" });
    git("init", "-q");
    git("add", "-A");
    git("commit", "-qm", "x");
    for (const [rel, text] of Object.entries(edits)) {
      const full = path.join(root, rel);
      if (text === null) {
        fs.rmSync(full);
        // As git does: a folder with nothing left goes too.
        for (let dir = path.dirname(full); dir !== root && fs.readdirSync(dir).length === 0; dir = path.dirname(dir)) fs.rmdirSync(dir);
      }
      else {
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, text);
      }
    }
    git("add", "-A", "-N");
    const diff = typeof ask === "function" ? ask(git) : git(...ask);
    const check = (...more) => {
      let out = "";
      const io = { cwd: root, env: {}, isTTY: false, stdin: () => diff, stdout: (s) => (out += s), stderr() {} };
      return { code: run(["check", root, "--changed", "-", ...options, ...more], io), out };
    };
    const { code, out } = check();
    return { code, out, diff, ...JSON.parse(check("--json").out) };
  } finally {
    removeRepo(root);
  }
}
const brief = (items) => items.map((i) => `${i.code} ${i.file}:${i.line} ${i.value}`);

const base = {
  "AGENTS.md": "# Rules\nRun `npm run lint`.\nRun `npm test` and `npm run test:unit`.\nSee [old](docs/gone.md).\nCode is in `src/a.js` and `src/b.js`.\n",
  "package.json": pkg({ test: "node --test", "test:unit": "node --test unit" }),
  "src/a.js": "a\n",
  "src/b.js": "b\n",
};

describe("what was already wrong does not stop the agent", () => {
  test("a dependency changed: the missing script was already missing", () => {
    const r = after(base, { "package.json": base["package.json"].replace('"a": "1"', '"a": "2"') });
    assert.deepEqual([r.code, r.problems, r.questions, r.review], [0, [], [], []]);
    assert.deepEqual(brief(r.alreadyThere), ["missing-script AGENTS.md:2 npm run lint"]);
    assert.match(r.out, /AGENTS\.md:2 {2}npm run lint/);
    assert.match(r.out, /Already there before this change: 1\./);
  });

  test("another line of the instructions changed", () => {
    const r = after(base, { "AGENTS.md": base["AGENTS.md"].replace("# Rules", "# Our rules\n\nNew.") });
    assert.deepEqual([r.code, r.problems], [0, []]);
    assert.deepEqual(brief(r.alreadyThere), ["broken-link AGENTS.md:6 docs/gone.md", "missing-script AGENTS.md:4 npm run lint"]);
  });

  test("--strict does not fail on an old question", () => {
    const files = { "AGENTS.md": "# A\nThe entry is `src/old.js`.\n", "src/a.js": "" };
    const r = after(files, { "AGENTS.md": "# B\nThe entry is `src/old.js`.\n" }, { options: ["--strict"] });
    assert.deepEqual([r.code, r.questions, brief(r.alreadyThere)], [0, [], ["missing-path AGENTS.md:2 src/old.js"]]);
  });

  test("a list of names still works as before: it cannot tell them apart", () => {
    const r = after(base, { "package.json": base["package.json"].replace('"a": "1"', '"a": "2"') }, { git: ["diff", "--name-only", "--no-renames", "--relative", "HEAD"] });
    assert.deepEqual([r.code, brief(r.problems), r.alreadyThere], [1, ["missing-script AGENTS.md:2 npm run lint"], undefined]);
  });
});

describe("what the change broke is a problem", () => {
  test("it removed the script", () => {
    const r = after(base, { "package.json": pkg({ test: "node --test" }) });
    assert.deepEqual([r.code, brief(r.problems)], [1, ["missing-script AGENTS.md:3 npm run test:unit"]]);
    assert.deepEqual(brief(r.alreadyThere), ["missing-script AGENTS.md:2 npm run lint"]);
  });

  test("it emptied the script", () => {
    const r = after(base, { "package.json": pkg({ test: "", "test:unit": "node --test unit" }) });
    assert.deepEqual(brief(r.problems), ["placeholder-script AGENTS.md:3 npm test"]);
  });

  test("it removed the file, or the last one of a folder", () => {
    const files = { ...base, "AGENTS.md": `${base["AGENTS.md"]}Queues: \`src/queue/\`. See [q](src/queue/q.js).\n`, "src/queue/q.js": "q\n" };
    const r = after(files, { "src/a.js": null, "src/queue/q.js": null });
    assert.deepEqual(brief(r.problems), ["removed-path AGENTS.md:5 src/a.js", "removed-path AGENTS.md:6 src/queue", "broken-link AGENTS.md:6 src/queue/q.js"]);
  });

  test("it wrote the wrong line, in an old file or in a new one", () => {
    const r = after(base, { "AGENTS.md": `${base["AGENTS.md"]}Then \`npm run test:e2e\`.\n`, "CLAUDE.md": "[x](nowhere.md)\n" });
    assert.deepEqual(brief(r.problems).sort(), ["broken-link CLAUDE.md:1 nowhere.md", "missing-script AGENTS.md:6 npm run test:e2e"]);
    assert.equal(r.code, 1);
  });

  test("it deleted package.json", () => {
    const r = after({ ...base, "AGENTS.md": "`npm test` and `npm run lint`\n" }, { "package.json": null });
    assert.deepEqual([brief(r.questions), brief(r.alreadyThere)], [["no-package-json AGENTS.md:1 npm test"], ["no-package-json AGENTS.md:1 npm run lint"]]);
  });

  test("the same mistake, old on one line and new on another, is a problem on the new one", () => {
    const r = after(base, { "AGENTS.md": `${base["AGENTS.md"]}Also \`npm run lint\`.\n` });
    assert.deepEqual([brief(r.problems), brief(r.alreadyThere)], [
      ["missing-script AGENTS.md:6 npm run lint"],
      ["broken-link AGENTS.md:4 docs/gone.md", "missing-script AGENTS.md:2 npm run lint"],
    ]);
  });

  test("in a package, only its own package.json counts", () => {
    const files = { "package.json": pkg({}), "a/package.json": pkg({ test: "x" }), "a/AGENTS.md": "`npm test`\n", "b/package.json": pkg({}), "b/AGENTS.md": "`npm test`\n" };
    const r = after(files, { "a/package.json": pkg({}), "b/package.json": pkg({ x: "y" }) });
    assert.deepEqual([brief(r.problems), brief(r.alreadyThere)], [["missing-script a/AGENTS.md:1 npm test"], ["missing-script b/AGENTS.md:1 npm test"]]);
  });
});

describe("lines to read again", () => {
  const files = { ...base, "AGENTS.md": "`npm test`\n`npm run test:unit`\n" };

  test("only the commands whose script changed", () => {
    const r = after(files, { "package.json": pkg({ test: "node --test", "test:unit": "vitest" }) });
    assert.deepEqual([brief(r.review), r.review[0].also], [["runs-changed-script AGENTS.md:2 package.json"], []]);
  });

  test("the scripts that npm runs before and after count", () => {
    const r = after(files, { "package.json": pkg({ pretest: "x", test: "node --test", "test:unit": "node --test unit" }) });
    assert.deepEqual(brief(r.review), ["runs-changed-script AGENTS.md:1 package.json"]);
  });

  test("a changed Makefile, as before", () => {
    const r = after({ "AGENTS.md": "`make test`\n", Makefile: "test:\n\tx\n" }, { Makefile: "test:\n\ty\n" });
    assert.deepEqual(brief(r.review), ["runs-changed-script AGENTS.md:1 Makefile"]);
  });
});

test("a missing script comes with the closest names that exist", () => {
  const near = (scripts, cmd) => {
    const r = after({ "AGENTS.md": `\`${cmd}\`\n`, "package.json": pkg(scripts) }, { "AGENTS.md": `Now \`${cmd}\`\n` });
    return r.problems[0].evidence.map((e) => `${e.file} ${e.value}`);
  };
  assert.deepEqual(near({ build: "x", "lint:js": "x", eslint: "x" }, "npm run lint"), ["package.json lint:js", "package.json eslint"]);
  assert.deepEqual(near({ tset: "x", "deploy:all": "x" }, "npm test"), ["package.json tset"]);
  assert.deepEqual(near({ "unit:test": "x", other: "x" }, "npm run test:unit"), ["package.json unit:test"]);
  assert.deepEqual(near({ build: "x" }, "npm run lint"), ["package.json null"]);
});

describe("every way git writes it", () => {
  const files = { ...base, "AGENTS.md": "`src/a.js`\n`docs/año nuevo.js`\n`npm run lint`\n", "docs/año nuevo.js": "x\n", "docs/z.js": "z\n", "run.sh": "x\n", "empty.js": "", "logo.png": Buffer.from([0, 1, 2]) };
  const edits = { "src/a.js": null, "docs/año nuevo.js": null, "empty.js": null, "logo.png": Buffer.from([0, 3]) };

  for (const [name, config] of [
    ["as usual", []],
    ["with diff.noprefix", ["-c", "diff.noprefix=true"]],
    ["with diff.mnemonicPrefix", ["-c", "diff.mnemonicPrefix=true"]],
    ["with colour", ["-c", "color.ui=always"]],
    ["without quotes", ["-c", "core.quotePath=false"]],
    ["with no lines around", ["-c", "diff.context=0"]],
  ]) {
    test(name, () => {
      const r = after(files, edits, { config });
      assert.deepEqual(r.changed, { paths: 4, outside: 0 });
      assert.deepEqual(brief(r.problems), ["removed-path AGENTS.md:1 src/a.js"]);
    });
  }

  test("with renames", () => {
    const r = after(base, { "src/a.js": null, "src/c d.js": "a\n" }, { git: ["diff", "-M", "HEAD"] });
    assert.match(r.diff, /rename from/);
    assert.deepEqual([brief(r.problems), r.changed.paths], [["removed-path AGENTS.md:5 src/a.js"], 2]);
  });

  test("with the text of the commit before", () => {
    const r = after(base, { "src/a.js": null }, { git: (git) => { git("commit", "-qam", "Remove a\n\ndiff of a"); return git("show", "--no-renames"); } });
    assert.deepEqual([brief(r.problems), r.changed.paths], [["removed-path AGENTS.md:5 src/a.js"], 1]);
  });

  test("a change of mode only", { skip: process.platform === "win32" }, () => {
    const diff = "diff --git a/src/a.js b/src/a.js\nold mode 100644\nnew mode 100755\n";
    assert.deepEqual([...readChanged(diff).files], ["src/a.js"]);
  });

  test("nothing changed", () => assert.match(after(base, {}).out, /list was empty/i));

  test("Windows line endings", () => {
    const crlf = (s) => s.replaceAll("\n", "\r\n");
    const files = { "AGENTS.md": crlf(base["AGENTS.md"]), "package.json": crlf(base["package.json"]), "src/a.js": "", "src/b.js": "" };
    const r = after(files, { "package.json": crlf(pkg({ test: "node --test" })) });
    assert.deepEqual([brief(r.problems), brief(r.alreadyThere)], [["missing-script AGENTS.md:3 npm run test:unit"], ["missing-script AGENTS.md:2 npm run lint"]]);
  });
});

describe("when the diff cannot say, nobody is told that it was already there", () => {
  const merge = "diff --cc AGENTS.md\nindex 1,2..3\n--- a/AGENTS.md\n+++ b/AGENTS.md\n@@@ -1,1 -1,1 +1,2 @@@\n++x\n";
  const report = (diff, files = base) => {
    const root = makeRepo(files);
    try {
      let out = "";
      run(["check", root, "--json", "--changed", "-"], { cwd: root, env: {}, isTTY: false, stdin: () => diff, stdout: (s) => (out += s), stderr() {} });
      return JSON.parse(out);
    } finally {
      removeRepo(root);
    }
  };

  test("a merge with conflicts", () => {
    const r = report(merge);
    assert.deepEqual([r.problems.length, r.alreadyThere], [2, []]);
  });

  test("a diff of other contents than those on disk", () => {
    const old = "diff --git a/package.json b/package.json\n--- a/package.json\n+++ b/package.json\n@@ -1,2 +1,2 @@\n {\n-  \"x\": 1\n+  \"y\": 1\n";
    assert.deepEqual([brief(report(old).problems), report(old).alreadyThere], [["missing-script AGENTS.md:2 npm run lint"], []]);
    const lines = "diff --git a/AGENTS.md b/AGENTS.md\n--- a/AGENTS.md\n+++ b/AGENTS.md\n@@ -1,1 +1,1 @@\n-x\n+not what is there\n";
    assert.equal(report(lines).problems.length, 2);
  });

  test("the same file twice", () => {
    const one = "diff --git a/AGENTS.md b/AGENTS.md\n--- a/AGENTS.md\n+++ b/AGENTS.md\n@@ -1,1 +1,1 @@\n-x\n+# Rules\n";
    assert.equal(report(one).alreadyThere.length, 2);
    assert.equal(report(one + one).alreadyThere.length, 0);
  });
});

test("lines of a file that look like a diff are not read as one", () => {
  const files = { ...base, "notes.txt": "x\n" };
  const trap = "diff --git a/src/b.js b/src/b.js\n--- a/src/b.js\n+++ /dev/null\n@@ -1 +0,0 @@\nrename from src/b.js\n";
  const r = after(files, { "notes.txt": trap });
  assert.deepEqual([r.changed, r.review], [{ paths: 1, outside: 0 }, []]);
  const removed = after({ ...files, "notes.txt": trap }, { "notes.txt": "x\n" });
  assert.deepEqual([removed.changed.paths, removed.review], [1, []]);
});
