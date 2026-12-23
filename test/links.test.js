// Links and .gitignore: what the adversarial review of 2026-12-23 found.
// A wrong "problem" is the worst this tool can do, so every case is here.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { inspect } from "../src/checks.js";
import { gitignored } from "../src/ignore.js";
import { startReading } from "../src/files.js";
import { makeRepo, removeRepo } from "./helpers.js";

function withRepo(files, fn) {
  const root = makeRepo(files);
  try {
    return fn(root);
  } finally {
    removeRepo(root);
  }
}
const look = (text, files = {}) => withRepo({ "AGENTS.md": text, "docs/real.md": "", "foo/x": "", ...files }, inspect);
const values = (items) => items.map((i) => `${i.code} ${i.value}`);

describe("text that is not a live link", () => {
  for (const [name, text] of Object.entries({
    "a comment": "<!-- [x](docs/old.md) -->",
    "a comment of several lines": "a\n<!-- one\n[x](docs/old.md)\n-->",
    "code with two backticks": "``[x](docs/old.md)``",
    "an escaped bracket": "\\[x](docs/old.md)",
    "indented code": "Text:\n\n    [x](docs/old.md)",
    "a longer fence with a shorter one inside": "````\n```md\n```\n[x](docs/old.md)\n````",
    "a fence of another character": "~~~\n```\n[x](docs/old.md)\n~~~",
    "a fence in a quote": "> ```\n> [x](docs/old.md)\n> ```",
    "an example tag": "<example>\n[x](docs/old.md)\n</example>",
    "preformatted HTML": "<pre>[x](docs/old.md)</pre> <code>[x](docs/old.md)</code>",
    "a fence that starts a list item": "1. ```md\n   [x](docs/old.md)\n   ```",
    "code over two lines": "Write `a\n[x](docs/old.md)` like this.",
    "front matter": "---\nlink: [x](docs/old.md)\n---\ntext",
    "an escaped closing bracket": "[x\\](docs/old.md)",
    "a footnote": "[^1]: setup.md describes it",
    "a word in brackets and a sentence": "[Required]: config.yaml must exist",
    "a path a line gives as an example": "Link it, for example [Setup](setup.md).",
    "a file the line says is created": "The script creates [report](docs/report.md).",
    "a bad example of a link": "Never write links such as [x](file:///Users/me/a.md).",
    "a regular expression": "Names match [a-z](foo/bar) only.",
  })) {
    test(name, () => {
      assert.deepEqual(look(text).problems, []);
      assert.deepEqual(look(text.replaceAll("\n", "\r\n")).problems, [], "with CRLF");
    });
  }
  test("a comment that never closes hides nothing", () =>
    assert.deepEqual(values(look("<!-- a\n[x](docs/old.md)").problems), ["broken-link docs/old.md"]));
  test("a fence ends with its list item or quote, and hides nothing after it", () => {
    for (const text of ["1. ```bash\n   ls\n   ```\n\n[x](docs/old.md)", "> ```\n> a\n\n[x](docs/old.md)"]) {
      assert.deepEqual(values(look(text).problems), ["broken-link docs/old.md"], text);
    }
  });
  test("code in a comment or in indented code is not read", () => {
    for (const text of ["a <!-- `npm run test:gone` --> b", "Text:\n\n    `npm run test:gone`"]) {
      assert.deepEqual(look(text, { "package.json": {} }).problems, [], text);
    }
  });
  test("a link after a fence is live", () =>
    assert.deepEqual(values(look("```\na\n```\n[x](docs/old.md)").problems), ["broken-link docs/old.md"]));
});

describe("targets that are there", () => {
  for (const [target, file] of [
    ["mdc:docs/real.md", "docs/real.md"],
    ["docs/a%23b.md", "docs/a#b.md"],
    ["<docs/a b.md>", "docs/a b.md"],
    ["docs/a%20(1).md", "docs/a (1).md"],
    ["docs/real.md 'title'", "docs/real.md"],
    ["/docs/real.md", "docs/real.md"],
    ["docs\\real.md", "docs/real.md"],
    ["./docs/real.md?raw=1#top", "docs/real.md"],
    ["docs/", "docs/real.md"],
    ["LICENSE", "LICENSE"],
    ["docs/real.md:117", "docs/real.md"],
    ["docs/a\\_b.md", "docs/a_b.md"],
    ["docs/a&amp;b.md", "docs/a&b.md"],
  ]) {
    test(target, () => {
      const r = look(`[x](${target})`, { [file]: "" });
      assert.deepEqual([r.problems, r.questions, r.verified.paths], [[], [], 1]);
    });
  }
  test("other schemes are not files", () => {
    for (const to of ["vscode:extension/a.b", "https://x.dev/a.md", "mailto:a@example.com", "//cdn.x/a.js", "#top"]) {
      const r = look(`[x](${to})`);
      assert.deepEqual([r.problems, r.questions], [[], []], to);
    }
  });
});

describe("targets that are not there", () => {
  for (const target of ["<docs/gone file.md>", "docs/gone%20(1).md", "docs/gone.md 'title'", "docs/gone.md (title)", "gone.md"]) {
    test(target, () => assert.equal(look(`[x](${target})`).problems[0]?.code, "broken-link"));
  }
  test("not certain, so not a problem: from the root of a site, without extension, or a route", () => {
    assert.deepEqual(values(look("[x](/docs/gone.md)").questions), ["missing-path docs/gone.md"]);
    assert.deepEqual(values(look("[x](foo/gone)").questions), ["missing-path foo/gone"]);
    for (const to of ["/home/start", "/api/users", "url"]) {
      const r = look(`[x](${to})`);
      assert.deepEqual([r.problems, r.questions], [[], []], to);
      assert.ok(r.notChecked.some((i) => i.code === "unclear-link"), to);
    }
  });
  test("a link that cannot be read is listed", () =>
    assert.ok(look("[x](docs/gone.md").notChecked.some((i) => i.code === "unclear-link")));
});

describe("links start from their own file", () => {
  const imported = (link, files) => look("@docs/a.md", { "docs/a.md": link, ...files });
  test("ignored there, or in a submodule there", () => {
    assert.deepEqual(imported("[x](gen.md)", { "docs/.gitignore": "gen.md\n" }).problems, []);
    assert.deepEqual(imported("[x](mod/x.md)", { ".gitmodules": "path = docs/mod\n" }).problems, []);
  });
  test("a file with that name only at the root is a question that says so", () => {
    const { questions, problems } = imported("[b](b.md)", { "b.md": "" });
    assert.deepEqual([problems, values(questions), questions[0].evidence[0].file], [[], ["missing-path docs/b.md"], "b.md"]);
  });
  test("a Cursor rule cites from the root", () => {
    const r = withRepo({ ".cursor/rules/a.mdc": "[x](docs/real.md)", "docs/real.md": "" }, inspect);
    assert.deepEqual([r.problems, r.questions, r.verified.paths], [[], [], 1]);
  });
});

test("upper and lower case count, on every system", () => {
  const link = look("[x](docs/REAL.md)").problems;
  assert.deepEqual([values(link), link[0].evidence[0].file], [["broken-link docs/REAL.md"], "docs/real.md"]);
  assert.deepEqual(values(look("`docs/REAL.md`").questions), ["missing-path docs/REAL.md"]);
});

describe("a question says where to look", () => {
  const where = (cited, there) => look(`\`${cited}\``, { [there]: "" }).questions[0]?.evidence.map((e) => e.file);
  test("another extension", () => assert.deepEqual(where("foo/electron-api.js", "foo/lib/electron-api.ts"), ["foo/lib/electron-api.ts"]));
  test("a folder that moved", () => assert.deepEqual(where("foo/quality-gates/", "foo/src/quality-gates/a.ts"), ["foo/src/quality-gates"]));
  test("another case", () => assert.deepEqual(where("foo/SubWindow", "foo/UI/subWindow/a.ts"), ["foo/UI/subWindow"]));
});

test("a script the line places in its own folder is not a question", () => {
  const r = look("The runner's tests (`npm test` in `skills/run/`).", { "skills/run/package.json": { scripts: { test: "x" } } });
  assert.deepEqual([r.questions, r.problems], [[], []]);
});

test("removed, said on the line after", () =>
  assert.deepEqual(look("- Ingress (`foo/trigger.js`,\n  `foo/api.js`) removed under #74.").questions, []));

const hasGit = spawnSync("git", ["--version"]).status === 0;
test(".gitignore means the same here as in git", { skip: !hasGit }, () => {
  const paths =
    "bin/app.json Bin/app.json docs/x/y/gen docs/gen a/x.md x.md foo/bar q/foo/bar q/foo/bar/z !x #x foo* food a.md README.md docs/README.md " +
    "dist/keep.md dist/a build/keep.md build/o.js docs/a.md keep.log other.log a/b/c.txt lib/a1.o lib/ab.o tmp tmp/x deep/tmp/x secret-1.key";
  const cases = [
    "[Bb]in/", "docs/**/gen", "/**/x.md", "**/foo/bar", "**", "\\!x", "\\#x", "foo\\*", "a.md\\ ", " a.md", "a.md  ",
    "*.log\n!keep.log", "!keep.log\n*.log", "*.md\n!README.md\nREADME.md", "*.md\n!README.md", "dist/\n!dist/keep.md",
    "build/*\n!build/keep.md", "*\n!*.md", "/tmp", "tmp/", "a/b", "a/**", "a/**/c.txt", "**/b/**", "lib/a[0-9].o", "lib/a[!0-9].o",
    "secret-?.key", "*.key", "# a comment\nx.md", "docs", "/docs/*\n!/docs/README.md", "foo/*", "*/x.md", "a*/b", "", "/",
  ];
  const folders = [{}, { "docs/.gitignore": "!README.md\n/x\n" }];
  const bad = [];
  for (const nested of folders) {
    for (const rules of cases) {
      withRepo({ ".gitignore": rules, ...nested }, (root) => {
        fs.mkdirSync(path.join(root, ".git"), { recursive: true });
        spawnSync("git", ["init", "-q"], { cwd: root });
        const input = paths.split(" ").join("\0");
        const { stdout } = spawnSync("git", ["-c", "core.excludesFile=/dev/null", "-c", "core.ignoreCase=false", "check-ignore", "--no-index", "-z", "--stdin"], { cwd: root, input, encoding: "utf8" });
        const git = new Set(stdout.split("\0"));
        startReading();
        const ignored = gitignored(root);
        for (const p of paths.split(" ")) if (ignored(p) !== git.has(p)) bad.push(`${JSON.stringify(rules)} ${p}: git ${git.has(p)}`);
      });
    }
  }
  assert.deepEqual(bad, []);
});
