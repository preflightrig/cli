// specs/0007-the-agent-can-trust-the-answer.md, part 2: --changed separates what you broke.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { run } from "../src/cli.js";
import { exists, filesIn, indexNames, namesIn, onDisk, readText, startReading, stat } from "../src/files.js";
import { Past } from "../src/past.js";
import { readChanged } from "../src/changed.js";
import { link, makeRepo, removeRepo } from "./helpers.js";

const pkg = (scripts) => `${JSON.stringify({ name: "x", scripts, dependencies: { a: "1" } }, null, 2)}\n`;
const NORMAL = ["diff", "--no-renames", "--relative", "HEAD"];

/** Commits `files`, writes `edits` (null deletes), and checks what git says. */
function after(files, edits, { git: ask = NORMAL, options = [], config = [], add = true } = {}) {
  const root = makeRepo(files);
  try {
    const git = (...args) =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", ...config, ...args], { cwd: root, encoding: "utf8" });
    git("init", "-q");
    git("add", "-A");
    git("commit", "-qm", "x");
    for (const [rel, text] of Object.entries(edits)) {
      const full = path.join(root, rel);
      if (typeof text === "object" && text && !Buffer.isBuffer(text)) {
        fs.rmSync(full, { recursive: true, force: true });
        fs.symlinkSync(text.to, full);
      } else if (text === null) {
        fs.rmSync(full);
        // As git does: a folder with nothing left goes too.
        for (let dir = path.dirname(full); dir !== root && fs.readdirSync(dir).length === 0; dir = path.dirname(dir)) fs.rmdirSync(dir);
      }
      else {
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, text);
      }
    }
    if (add) git("add", "-A", "-N");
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

  test("instructions that are a link to others, when a line above goes away", { skip: process.platform === "win32" }, () => {
    const files = { "AGENTS.md": "# A\n\nThe entry is `src/old.js`.\n", "CLAUDE.md": link("AGENTS.md"), "src/a.js": "" };
    const r = after(files, { "AGENTS.md": "\nThe entry is `src/old.js`.\n" });
    assert.deepEqual([r.questions, brief(r.alreadyThere)], [[], ["missing-path AGENTS.md:2 src/old.js"]]);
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
    const files = { "package.json": pkg({}), "a/package.json": pkg({ test: "x" }), "a/AGENTS.md": "`npm test`\n", "b/package.json": pkg({}), "b/AGENTS.md": "`npm run lint`\n" };
    const r = after(files, { "a/package.json": pkg({}), "b/package.json": pkg({ x: "y" }) });
    assert.deepEqual([brief(r.problems), brief(r.alreadyThere)], [["missing-script a/AGENTS.md:1 npm test"], ["missing-script b/AGENTS.md:1 npm run lint"]]);
  });
});

describe("the line did not change, and what makes it wrong did", () => {
  const scripts = pkg({ test: "node --test" });
  const fence = (before) => `${before}\n\n\`\`\`bash\nnpm run lint\n\`\`\`\n`;
  const cases = {
    "the sentence above no longer says not to": [fence("Never run:"), fence("Run:")],
    "the previous line of the paragraph": ["We never had\n`npm run lint`\n", "We run\n`npm run lint`\n"],
    "it was in a comment": ["<!--\n`npm run lint`\n-->\n", "\n`npm run lint`\n\n"],
    "a cd to another folder": ["```bash\ncd ../other\nnpm run lint\n```\n", "```bash\nnpm run lint\n```\n"],
  };
  for (const [name, [was, is]] of Object.entries(cases)) {
    test(name, () => {
      const r = after({ "AGENTS.md": was, "package.json": scripts }, { "AGENTS.md": is });
      assert.deepEqual([r.code, r.problems.map((i) => i.value), r.alreadyThere], [1, ["npm run lint"], []]);
    });
  }

  test("a question that the change turned into a problem", () => {
    const r = after({ "AGENTS.md": "`npm test`\n", "src/a.js": "" }, { "package.json": pkg({ build: "x" }) });
    assert.deepEqual([brief(r.problems), r.alreadyThere], [["missing-script AGENTS.md:1 npm test"], []]);
  });

  test("the script was in another package, and it is gone", () => {
    const files = { "AGENTS.md": "`npm run lint`\n", "package.json": pkg({}), "web/package.json": pkg({ lint: "x" }) };
    assert.deepEqual(brief(after(files, { "web/package.json": pkg({}) }).problems), ["missing-script AGENTS.md:1 npm run lint"]);
  });

  test("a file with an old mistake is imported now", () => {
    const files = { "AGENTS.md": "# A\n", "docs/b.md": "`npm run lint`\n", "package.json": scripts };
    assert.deepEqual(brief(after(files, { "AGENTS.md": "# A\n@docs/b.md\n" }).problems), ["missing-script docs/b.md:1 npm run lint"]);
  });

  test("the rule of .gitignore that excused a path is gone", () => {
    const files = { "AGENTS.md": "See `src/made.js`.\n", ".gitignore": "src/made.js\n", "src/a.js": "" };
    assert.deepEqual(brief(after(files, { ".gitignore": "x\n" }).questions), ["missing-path AGENTS.md:1 src/made.js"]);
  });

  test("a folder that is new holds nothing from before", () => {
    const files = { "AGENTS.md": "See `lib/a.js`.\n", "src/a.js": "" };
    const r = after(files, { "lib/b.js": "", "AGENTS.md": "See `lib/a.js`.\n\nMore.\n" });
    assert.deepEqual([brief(r.questions), r.alreadyThere], [["missing-path AGENTS.md:1 lib/a.js"], []]);
  });

  test("a file that moved with its mistakes", () => {
    const files = { "a/AGENTS.md": "`npm run lint`\n", "package.json": scripts };
    assert.deepEqual(brief(after(files, { "a/AGENTS.md": null, "b/AGENTS.md": "`npm run lint`\n" }).problems), ["missing-script b/AGENTS.md:1 npm run lint"]);
  });

  test("files that nobody changed keep their old mistakes to themselves", () => {
    const files = { ...base, "web/AGENTS.md": "`npm run nope`\n" };
    const r = after(files, { "src/a.js": "changed\n" });
    assert.deepEqual([r.problems, r.questions, r.alreadyThere], [[], [], []]);
  });
});

describe("links", { skip: process.platform === "win32" }, () => {
  const lint = { "docs/a.md": "x\n", "docs/b.md": "`npm run lint`\n", "package.json": pkg({ test: "x" }) };
  const cur = { "AGENTS.md": "[c](cur/a.js)\n", "v1/a.js": "1\n", "v2/b.js": "2\n", cur: link("v1") };
  const cases = {
    "the instructions lead to another file": [{ ...lint, "AGENTS.md": link("docs/a.md") }, { "AGENTS.md": { to: "docs/b.md" } }, "missing-script AGENTS.md:1 npm run lint"],
    "the file at the end of a link is gone": [{ "AGENTS.md": "[c](docs/s.md)\n", "docs/s.md": link("../real.md"), "real.md": "x\n" }, { "real.md": null }, "broken-link AGENTS.md:1 docs/s.md"],
    "a link to a folder is gone": [cur, { cur: null }, "broken-link AGENTS.md:1 cur/a.js"],
    "the folder at the end of a link is gone": [cur, { "v1/a.js": null }, "broken-link AGENTS.md:1 cur/a.js"],
    "a link leads to another folder": [cur, { cur: { to: "v2" } }, "broken-link AGENTS.md:1 cur/a.js"],
  };
  for (const [name, [files, edits, problem]] of Object.entries(cases)) {
    test(name, () => {
      const r = after(files, edits);
      assert.deepEqual([r.code, brief(r.problems).map((l) => l.replace("removed-path", "broken-link")), r.alreadyThere], [1, [problem], []]);
    });
  }

  test("a link is a folder now", () => {
    const diff = (git) => git(...NORMAL);
    const r = after(cur, { cur: null, "cur/b.js": "3\n" }, { git: diff });
    assert.deepEqual([r.code, r.problems.length], [1, 1]);
  });

  test("links that go round in circles, or were broken before", () => {
    const files = { "AGENTS.md": "# A\n[c](one/x.md) [d](lost/x.md)\n", one: link("two"), two: link("one"), lost: link("nowhere"), "a.md": "x\n" };
    const r = after(files, { "AGENTS.md": "# B\n[c](one/x.md) [d](lost/x.md)\n" });
    assert.deepEqual([r.code, r.problems], [0, []]);
  });
});

describe("files that git does not follow yet", () => {
  const both = (git) => git("ls-files", "-ot", "--exclude-standard") + git("diff", "--no-ext-diff", "--no-renames", "--relative", "HEAD");
  const files = { "package.json": pkg({ test: "x" }), "AGENTS.md": "# A\n", "src/a.js": "a\n" };

  test("new instructions with a mistake", () => {
    const edits = { "package.json": pkg({ test: "x", more: "y" }), "CLAUDE.md": "`npm run lint`\n", "web/añadido nuevo/AGENTS.md": "`npm run test:no`\n" };
    const r = after(files, edits, { git: both, add: false });
    assert.match(r.diff, /^\? CLAUDE\.md$/m);
    assert.deepEqual([r.code, brief(r.problems).length, r.alreadyThere, r.changed.paths], [1, 2, [], 3]);
  });

  test("only new files", () => {
    const r = after(files, { "CLAUDE.md": "`npm run lint`\n" }, { git: both, add: false });
    assert.deepEqual([r.changed.paths, brief(r.problems)], [1, ["missing-script CLAUDE.md:1 npm run lint"]]);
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
  assert.deepEqual(near({ "text:integratian": "x", "tixt:integratian": "x" }, "npm run test:integration"), ["package.json text:integratian"]);
  // The nearest package.json goes first, and the root one may have it.
  const files = { "package.json": pkg({ "lint:js": "x" }), "a/package.json": pkg({ build: "x" }), "a/AGENTS.md": "`npm run lint`\n" };
  const both = (own) => after({ ...files, "a/package.json": pkg(own) }, { "a/AGENTS.md": "Now `npm run lint`\n" }).problems[0].evidence.map((e) => `${e.file} ${e.value}`);
  assert.deepEqual(both({ build: "x" }), ["a/package.json null", "package.json lint:js"]);
  assert.deepEqual(both({ lints: "x" }), ["a/package.json lints", "package.json lint:js"]);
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
    ["with other prefixes", ["-c", "diff.srcPrefix=old/", "-c", "diff.dstPrefix=after/"]],
  ]) {
    test(name, () => {
      const r = after(files, edits, { config });
      assert.deepEqual(r.changed, { paths: 4, outside: 0 });
      assert.deepEqual(brief(r.problems), ["removed-path AGENTS.md:1 src/a.js", "removed-path AGENTS.md:2 docs/año nuevo.js"]);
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

  test("a submodule that was removed", () => {
    const files = { "AGENTS.md": "The parser is in `lib/`.\n", "src/a.js": "" };
    const id = "1".repeat(40);
    for (const diff of [
      `Submodule lib ${id.slice(0, 7)}...0000000 (submodule deleted)\n`,
      `diff --git a/lib b/lib\ndeleted file mode 160000\nindex 1111111..0000000\n--- a/lib\n+++ /dev/null\n@@ -1 +0,0 @@\n-Subproject commit ${id}\n`,
    ]) assert.deepEqual(brief(after(files, {}, { git: () => diff }).problems), ["removed-path AGENTS.md:1 lib"]);
  });

  test("a change of mode only", { skip: process.platform === "win32" }, () => {
    const diff = "diff --git a/src/a.js b/src/a.js\nold mode 100644\nnew mode 100755\n";
    assert.deepEqual([...readChanged(diff).files], ["src/a.js"]);
  });

  test("nothing changed", () => assert.match(after(base, {}).out, /list was empty/i));

  test("a byte order mark, and a control character in the text", () => {
    const files = { "AGENTS.md": "Run\u001b[1m `npm run lint`.\n", "package.json": `\ufeff${pkg({ test: "x" })}` };
    const r = after(files, { "package.json": `\ufeff${pkg({ test: "x", more: "y" })}`, "AGENTS.md": "Run\u001b[1m `npm run lint`.\nMore.\n" });
    assert.deepEqual([r.problems, r.alreadyThere.length], [[], 1]);
  });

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

  test("a header that cannot be read is an error, not a clean result", () => {
    const root = makeRepo(base);
    try {
      let err = "";
      const io = { cwd: root, env: {}, isTTY: false, stdin: () => "diff --git a/x y/z/w\nindex 1..2\n", stdout() {}, stderr: (s) => (err += s) };
      assert.equal(run(["check", root, "--changed", "-"], io), 2);
      assert.match(err, /diff/);
    } finally {
      removeRepo(root);
    }
  });

  test("a diff between commits, when the file has other changes too", () => {
    const files = { "AGENTS.md": "a\nb\nc\nd\ne\nf\ng\nh\n", "package.json": pkg({ test: "x" }) };
    const r = after(files, { "AGENTS.md": "b\nc\nd\ne\nf\ng\nh\n`npm run lint`\n" }, {
      git: (git) => {
        const id = git("rev-parse", "HEAD:AGENTS.md").slice(0, 7);
        return `diff --git a/AGENTS.md b/AGENTS.md\nindex ${id}..1234567 100644\n--- a/AGENTS.md\n+++ b/AGENTS.md\n@@ -1,4 +1,3 @@\n-a\n b\n c\n d\n`;
      },
    });
    assert.deepEqual([brief(r.problems), r.alreadyThere], [["missing-script AGENTS.md:8 npm run lint"], []]);
  });

  test("the same file twice", () => {
    const one = "diff --git a/AGENTS.md b/AGENTS.md\n--- a/AGENTS.md\n+++ b/AGENTS.md\n@@ -1,1 +1,1 @@\n-x\n+# Rules\n";
    assert.equal(report(one).alreadyThere.length, 2);
    assert.equal(report(one + one).alreadyThere.length, 0);
  });
});

describe("less usual changes", () => {
  const old = "# A\nRun `npm run lint`.\n";
  const noLint = { "package.json": pkg({ test: "x" }), "src/a.js": "" };
  const answer = (r) => [r.problems.map((i) => i.value), r.alreadyThere.map((i) => i.value)];
  const isNew = [["npm run lint"], []];
  const wasThere = [[], ["npm run lint"]];

  test("no line break at the end, before and after", () => {
    const r = after({ ...noLint, "AGENTS.md": "# A\nRun `npm run lint`.\nEnd" }, { "AGENTS.md": "# A\nRun `npm run lint`.\nThe end" });
    assert.match(r.diff, /\\ No newline/);
    assert.deepEqual(answer(r), wasThere);
  });

  test("git with no space on empty lines", () => {
    const text = `# A\n\n${old}`;
    assert.deepEqual(answer(after({ ...noLint, "AGENTS.md": text }, { "AGENTS.md": `# B\n\n${old}` }, { config: ["-c", "diff.suppressBlankEmpty=true"] })), wasThere);
  });

  test("git changes the line endings of what is on disk", () => {
    const crlf = (t) => t.replaceAll("\n", "\r\n");
    const r = after({ ...noLint, "AGENTS.md": crlf(old) }, { "AGENTS.md": crlf(`${old}More.\n`) }, { config: ["-c", "core.autocrlf=true"] });
    assert.deepEqual(answer(r), wasThere);
  });

  test("git does not show what changed in the file", () => {
    const files = { ...noLint, "AGENTS.md": old, ".gitattributes": "*.md -diff\npackage.json -diff\n" };
    assert.deepEqual(answer(after(files, { "AGENTS.md": `${old}More.\n` })), isNew);
    // Nor if a script is another one: its line is to be read again.
    const r = after({ ...files, "AGENTS.md": "`npm test`\n" }, { "package.json": pkg({ test: "x", more: "y" }) });
    assert.deepEqual(brief(r.review), ["runs-changed-script AGENTS.md:1 package.json"]);
  });

  test("a diff that is cut short, or whose numbers do not fit", () => {
    const head = "diff --git a/AGENTS.md b/AGENTS.md\n--- a/AGENTS.md\n+++ b/AGENTS.md\n";
    for (const hunk of ["@@ -1,2 +1,2 @@\n-# B\n+# A\n", "@@ -1,1 +1,1 @@\n-# B\n # A\n", "@@ -9,1 +9,1 @@\n-# B\n+# A\n", "@@ -9,1 +8,0 @@\n-# B\n"]) {
      assert.deepEqual(answer(after({ ...noLint, "AGENTS.md": old }, {}, { git: () => head + hunk })), isNew, hunk);
    }
  });

  test("what is on disk is not what the diff left", () => {
    const gone = "diff --git a/src/a.js b/src/a.js\ndeleted file mode 100644\nindex 1111111..0000000\n";
    const touched = "diff --git a/AGENTS.md b/AGENTS.md\n--- a/AGENTS.md\n+++ b/AGENTS.md\n@@ -1 +1 @@\n-# B\n+# A\n";
    assert.deepEqual(answer(after({ ...noLint, "AGENTS.md": old }, {}, { git: () => touched })), wasThere);
    assert.deepEqual(answer(after({ ...noLint, "AGENTS.md": old }, {}, { git: () => touched + gone })), isNew);
  });

  test("instructions that git sees as moved", () => {
    const r = after({ ...noLint, "a/AGENTS.md": old }, { "a/AGENTS.md": null, "b/AGENTS.md": old }, { git: ["diff", "-M", "HEAD"] });
    assert.match(r.diff, /rename to b/);
    assert.deepEqual(answer(r), isNew);
  });

  test("text that did not fit in what is read", () => {
    const big = JSON.stringify({ scripts: { test: "x" }, long: "x".repeat(600 * 1024) });
    assert.deepEqual(answer(after({ "AGENTS.md": old, "package.json": big, "src/a.js": "" }, { "package.json": pkg({ test: "x" }) })), isNew);
    const far = `${"word word\n".repeat(60_000)}Run \`npm run lint\`.\n`;
    assert.deepEqual(answer(after({ ...noLint, "AGENTS.md": far }, { "AGENTS.md": "# A\nRun `npm run lint`.\n" })), isNew);
  });

  test("a diff that leaves out the changes in spaces", () => {
    const r = after({ ...noLint, "AGENTS.md": "Text.\n\n    `npm run lint`\n\nEnd.\n" }, { "AGENTS.md": "Text.\n\n`npm run lint`\n\nThe end.\n" }, { git: ["diff", "-w", "HEAD"] });
    assert.deepEqual(answer(r), isNew);
  });

  test("the script that npm runs after", () => {
    const r = after({ ...noLint, "AGENTS.md": "`npm test`\n" }, { "package.json": pkg({ test: "x", posttest: "y" }) });
    assert.deepEqual(brief(r.review), ["runs-changed-script AGENTS.md:1 package.json"]);
  });

  test("nothing to read, before or after, is still said", () => {
    const r = after({ "src/a.js": "" }, { "src/a.js": "x\n" });
    assert.deepEqual([r.questions.map((i) => i.code), r.alreadyThere], [["no-instructions"], []]);
  });

  test("many old mistakes: a few are shown, and all are counted", () => {
    const many = [...Array(8).keys()].map((i) => `\`npm run test:${i}\``).join("\n");
    const r = after({ ...noLint, "AGENTS.md": `# A\n${many}\n` }, { "AGENTS.md": `# B\n${many}\n` });
    assert.equal(r.out.match(/^· /gm).length, 5);
    assert.match(r.out, /Already there before this change: 8\./);
  });
});

test("the repository of before, read through the change, is the real one", () => {
  const files = {
    "AGENTS.md": "a\nb\nc\n", "same.md": "x\n", "src/a.js": "1\n", "src/deep/b.js": "2\n", "src/deep/c.js": "3\n",
    "gone/only.md": "4\n", "gone/sub/x.md": "5\n", "docs/Guide.md": "6\n", "docs/z.md": "7\n",
  };
  const edits = {
    "AGENTS.md": "b\nnew\nc\n", "src/a.js": null, "src/deep/b.js": null, "gone/only.md": null, "gone/sub/x.md": null,
    "docs/Guide.md": null, "docs/new.md": "8\n", "fresh/one.md": "9\n", "fresh/sub/two.md": "10\n",
  };
  const look = (root) => {
    const seen = {};
    for (const rel of [...Object.keys(files), ...Object.keys(edits), "src", "src/", "gone", "gone/sub", "./gone/", "docs/../gone/only.md", "fresh", "fresh/", "fresh/sub", "docs", ".", "nope"]) {
      const st = stat(root, rel);
      seen[rel] = [st && st.isDirectory(), st && st.isFile(), exists(root, rel), onDisk(root, rel), readText(root, rel).text, namesIn(root, rel).filter((n) => n !== ".git")];
    }
    // Some systems find a file by its name in other letters; what is compared is the name.
    seen.letters = [exists(root, "docs/guide.md"), onDisk(root, "docs/guide.md")];
    const all = filesIn(root, ".").sort();
    return { seen, all, gone: filesIn(root, "gone").sort(), index: [...indexNames(root)].map(([k, v]) => [k, v.toSorted()]).sort() };
  };
  let then;
  const old = makeRepo(files);
  try {
    startReading();
    then = look(old);
  } finally {
    removeRepo(old);
  }
  after(files, edits, {
    git: (git) => {
      const diff = git(...NORMAL);
      const root = git("rev-parse", "--show-toplevel").trim();
      const past = new Past(readChanged(diff).diff);
      startReading(past);
      assert.deepEqual(look(root), then);
      assert.equal(past.isDoubtful, false);
      startReading();
      return diff;
    },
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

describe("a script that only another package has", () => {
  const text = { "AGENTS.md": "Use `npm run dev`.\n" };
  const cases = {
    "it had it and lost it": [{ "web/package.json": pkg({ dev: "x" }) }, { "web/package.json": pkg({ b: "x" }) }, ["no-package-json AGENTS.md:1 npm run dev"], []],
    "it moved from the root": [{ "package.json": pkg({ dev: "x" }), "web/package.json": pkg({ b: "x" }) }, { "package.json": pkg({ a: "x" }), "web/package.json": pkg({ dev: "x" }) }, ["script-in-other-package AGENTS.md:1 npm run dev"], []],
    "another script changed, so it is not said": [{ "web/package.json": pkg({ dev: "x" }) }, { "web/package.json": pkg({ dev: "x", b: "x" }) }, [], []],
  };
  for (const [name, [files, edits, news, old]] of Object.entries(cases)) {
    test(name, () => {
      const r = after({ ...text, ...files }, edits);
      assert.deepEqual([brief([...r.problems, ...r.questions]), brief(r.alreadyThere)], [news, old]);
    });
  }
});
