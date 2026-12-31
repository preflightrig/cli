// specs/0004-check-for-agents.md, parts 6 and 7: a result an agent can act on.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { CODES } from "../src/codes.js";
import { run } from "../src/cli.js";
import { makeRepo, removeRepo } from "./helpers.js";

const BIN = fileURLToPath(new URL("../bin/preflightrig.js", import.meta.url));
const GUIDE = fs.readFileSync(new URL("../docs/agents.md", import.meta.url), "utf8");

function cli(files, args, stdin) {
  const root = makeRepo(files);
  try {
    let out = "";
    let err = "";
    const code = run(args, { cwd: root, env: {}, isTTY: false, stdin: () => stdin, stdout: (s) => (out += s), stderr: (s) => (err += s) });
    return { code, out, err };
  } finally {
    removeRepo(root);
  }
}
const json = (files, ...options) => JSON.parse(cli(files, ["check", "--json", ...options], "docs/a.md\n").out);
const broken = { "AGENTS.md": "[x](docs/gone.md) `origin/main` `a/b` `docs/a.md`\n", "docs/a.md": "" };

describe("--json", () => {
  test("its fields, in order, and the help of the codes it uses", () => {
    const r = json(broken);
    assert.deepEqual(Object.keys(r), ["schemaVersion", "tool", "root", "verified", "paths", "loaded", "problems", "questions", "foundElsewhere", "notChecked", "help"]);
    assert.equal(r.schemaVersion, 1);
    assert.equal(r.tool.name, "preflightrig");
    assert.deepEqual(Object.keys(r.help), ["broken-link"]);
    assert.deepEqual(Object.keys(json(broken, "--changed", "-")), ["schemaVersion", "tool", "root", "changed", "problems", "questions", "foundElsewhere", "review", "notChecked", "help"]);
  });

  test("what was not checked is counted by reason, with up to three examples", () => {
    const { notChecked } = json({ "AGENTS.md": "`a/b` `c/d` `e/f` `g/h`\n" });
    const unknown = notChecked.find((n) => n.code === "unknown-folder");
    assert.equal(unknown.count, 4);
    assert.deepEqual(unknown.examples[0], { file: "AGENTS.md", line: 1, value: "a/b" });
    assert.equal(unknown.examples.length, 3);
  });

  test("a list has up to 200 items and says how many are left out", () => {
    const r = json({ "AGENTS.md": [...Array(230).keys()].map((i) => `[x](gone${i}.md)`).join("\n") });
    assert.equal(r.problems.length, 200);
    assert.deepEqual(r.omitted, { problems: 30 });
  });

  test("errors are JSON too", () => {
    for (const [args, message] of [
      [["check", "--json", "--nope"], /--nope/],
      [["check", "--json", "missing-dir"], /Not a directory/],
      [["check", "--json", "--changed"], /standard input/],
    ]) {
      const { code, out, err } = cli({}, args);
      const r = JSON.parse(out);
      assert.deepEqual([code, r.schemaVersion, r.error.code, err], [2, 1, "usage", ""]);
      assert.match(r.error.message, message);
    }
    let out = "";
    const io = { cwd: ".", env: {}, stdin: () => { throw new Error("boom"); }, stdout: (s) => (out += s), stderr() {} };
    assert.equal(run(["check", "--json", "--changed", "-"], io), 3);
    assert.equal(JSON.parse(out).error.code, "internal");
  });

  test("the same files give the same JSON", () => {
    const root = makeRepo(broken);
    try {
      const once = () => execFileSync(process.execPath, [BIN, "check", root, "--json", "--strict"], { encoding: "utf8" });
      const get = () => { try { return once(); } catch (e) { return e.stdout; } };
      assert.equal(get(), get());
    } finally {
      removeRepo(root);
    }
  });
});

test("each problem, question or line to read takes at most 60 words", () => {
  for (const [code, { says, advice = "" }] of Object.entries(CODES)) {
    assert.ok(`${says} ${advice}`.split(/\s+/).length <= 45, code); // leaves 15 for the place and the evidence
  }
});

describe("an agent knows when to use it", () => {
  test("--help: under 40 lines, and it begins with when", () => {
    const { out } = cli({}, ["--help"]);
    assert.ok(out.split("\n").length < 40);
    assert.ok(out.indexOf("When to run it") < out.indexOf("Usage"));
    assert.match(out, /does not/i);
  });

  test("the guide has at most 150 lines and exactly the codes of the source, each in its list", () => {
    assert.ok(GUIDE.split("\n").length <= 150);
    const lists = { problem: "problems", question: "questions", review: "review", "not checked": "notChecked", elsewhere: "foundElsewhere" };
    const rows = GUIDE.split("## Codes")[1].split("## ")[0].split("\n").filter((l) => l.startsWith("| `"));
    const listed = rows.flatMap((row) => {
      const [, codes, list] = row.split("|");
      return [...codes.matchAll(/`([^`]+)`/g)].map((m) => [m[1], list.trim().replaceAll("`", "")]);
    });
    assert.deepEqual(listed.sort(), Object.entries(CODES).map(([code, { kind }]) => [code, lists[kind]]).sort());
  });
});

describe("the three uses in the guide work as written", { skip: process.platform === "win32" }, () => {
  const example = (name) => GUIDE.split(`<!-- example: ${name} -->\n\`\`\`bash\n`)[1].split("\n```")[0];
  function sh(name, removed, old = "") {
    const root = makeRepo({ "AGENTS.md": `[x](docs/a.md)\n\`docs/b.md\`\n${old}`, "package.json": "{}\n", "docs/a.md": "x", "docs/b.md": "x" });
    try {
      const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: root });
      git("init", "-q");
      git("add", "-A");
      git("commit", "-qm", "x");
      if (removed === "package.json") fs.writeFileSync(`${root}/package.json`, '{ "version": "2.0.0" }\n');
      else if (removed === "new CLAUDE.md") fs.writeFileSync(`${root}/CLAUDE.md`, "`npm run lint`\n");
      else if (removed) fs.rmSync(`${root}/${removed}`);
      return spawnSync("sh", ["-c", example(name).replaceAll("npx preflightrig", `"${process.execPath}" "${BIN}"`)], { cwd: root, encoding: "utf8" });
    } finally {
      removeRepo(root);
    }
  }
  test("hook", () => {
    assert.equal(sh("hook").status, 0);
    const r = sh("hook", "docs/b.md");
    assert.equal(r.status, 2);
    assert.match(r.stderr, /docs\/b\.md/);
    // A mistake from before does not stop the agent.
    const before = sh("hook", "package.json", "Run `npm run lint`.\n");
    assert.deepEqual([before.status, before.stderr], [0, ""]);
    // One in a file that was just created does.
    const fresh = sh("hook", "new CLAUDE.md");
    assert.equal(fresh.status, 2);
    assert.match(fresh.stderr, /CLAUDE\.md:1 {2}npm run lint/);
  });
  test("ci", () => assert.deepEqual([sh("ci").status, sh("ci", "docs/a.md").status], [0, 1]));
  test("tool", () => assert.equal(sh("tool", "docs/a.md").stdout, 'AGENTS.md:1 broken-link "docs/a.md"\n'));
});
