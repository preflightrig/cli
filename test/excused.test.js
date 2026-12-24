// specs/0007-the-agent-can-trust-the-answer.md, parts 2 and 3: words may excuse a
// line, but not hide what this very change removed. From the review before 0.4.0.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { run } from "../src/cli.js";
import { makeRepo, removeRepo } from "./helpers.js";

const pkg = (scripts) => `${JSON.stringify({ name: "x", scripts }, null, 2)}\n`;
const codes = (items) => items.map((i) => `${i.code} ${i.line}`);

/** The answer about `files`; with `edits` (null deletes), about that change as a whole diff. */
function look(files, edits) {
  const root = makeRepo(files);
  try {
    let diff = "";
    if (edits) {
      const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", ...args], { cwd: root, encoding: "utf8" });
      git("init", "-q");
      git("add", "-A");
      git("commit", "-qm", "x");
      for (const [rel, text] of Object.entries(edits)) {
        if (text === null) fs.rmSync(path.join(root, rel));
        else fs.writeFileSync(path.join(root, rel), text);
      }
      diff = git("diff", "--no-ext-diff", "--no-renames", "--relative", "HEAD");
    }
    let out = "";
    const io = { cwd: root, env: {}, isTTY: false, stdin: () => diff, stdout: (s) => (out += s), stderr() {} };
    run(["check", root, "--json", ...(edits ? ["--changed", "-"] : [])], io);
    const r = JSON.parse(out);
    return { ...r, asked: codes([...r.problems, ...r.questions]) };
  } finally {
    removeRepo(root);
  }
}

describe("a script that this change removed is never silent", () => {
  const before = { "package.json": pkg({ test: "node --test", verify: "x", build: "x" }), "web/package.json": pkg({ build: "x" }) };
  const without = (name) => ({ "package.json": pkg(Object.fromEntries(["test", "verify", "build"].filter((n) => n !== name).map((n) => [n, n === "test" ? "node --test" : "x"]))) });
  for (const text of [
    "Never commit without running `npm run verify`.",
    "Do not push until `npm run verify` passes.",
    "On the `next` branch run `npm run verify`.",
    "Do not open a PR before you run:\n\n```bash\nnpm run verify\n```",
  ]) {
    test(text.split("\n")[0], () => {
      const r = look({ ...before, "AGENTS.md": `${text}\n` }, without("verify"));
      assert.equal(r.problems.length + r.questions.length + r.review.length, 1);
    });
  }
  test("also when the sentence has the name of a folder that has it", () => {
    const r = look({ ...before, "AGENTS.md": "Run `npm run build` to build the web app.\n" }, without("build"));
    assert.deepEqual(codes(r.review), ["runs-changed-script 1"]);
  });
  test("once, when it is already a problem", () => {
    const r = look({ ...before, "AGENTS.md": "Run `npm run verify`.\n" }, without("verify"));
    assert.deepEqual([r.asked, r.review], [["missing-script 1"], []]);
  });
  test("not when the change removed another script", () => {
    const r = look({ ...before, "AGENTS.md": "Never run `npm run old`.\n" }, without("verify"));
    assert.deepEqual([r.asked, r.review], [[], []]);
  });
  test("a removed file under a negation is to be read again", () => {
    const files = { "docs/schema.md": "x\n", "docs/b.md": "x\n" };
    for (const text of ["Never change a table without reading [schema](docs/schema.md).", "Never change a table without reading `docs/schema.md`."]) {
      assert.deepEqual(codes(look({ ...files, "AGENTS.md": `${text}\n` }, { "docs/schema.md": null }).review), ["names-removed-file 1"]);
    }
  });
});

describe("words that do not excuse a missing script", () => {
  for (const text of [
    "Don't forget to run `npm run chekc`.",
    "Do not forget to run `npm run chekc`.",
    "Instead of `npm test`, run `npm run chekc`.",
    "Deploy from the `main` branch with `npm run chekc`.",
  ]) {
    test(text, () => assert.deepEqual(look({ "package.json": pkg({ test: "x" }), "AGENTS.md": `${text}\n` }).asked, ["missing-script 1"]));
  }
  test("the one that is replaced is still excused", () => {
    assert.deepEqual(look({ "package.json": pkg({ test: "x" }), "AGENTS.md": "Run `npm test` instead of `npm run old`.\n" }).asked, []);
  });
});

describe("words that do excuse a missing script", () => {
  for (const text of [
    "Run `npm run e2e` if it exists.",
    "Run `npm run e2e` if present.",
    "Run `npm run e2e`, if available.",
    "If package.json has an `e2e` script, run `npm run e2e`.",
    "`npm run e2e` (planned, not yet available)",
    "Avoid `npm run e2e`.",
    "Wrong: `npm run e2e`. Right: `npm test`.",
  ]) {
    test(text, () => assert.deepEqual(look({ "package.json": pkg({ test: "x" }), "AGENTS.md": `${text}\n` }).asked, []));
  }
});
