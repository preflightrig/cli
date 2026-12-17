import { describe, test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { run } from "../src/cli.js";
import { makeRepo, removeRepo, fixtures } from "./helpers.js";

const BIN = fileURLToPath(new URL("../bin/preflightrig.js", import.meta.url));
const pkg = JSON.parse(
  (await import("node:fs")).readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

/** Runs the CLI in-process and captures output. */
function cli(args, { cwd = process.cwd(), env = {}, isTTY = false } = {}) {
  let out = "";
  let err = "";
  const code = run(args, {
    cwd,
    env,
    isTTY,
    stdout: (s) => (out += s),
    stderr: (s) => (err += s),
  });
  return { code, out, err };
}

function withRepo(files, fn) {
  const root = makeRepo(files);
  try {
    return fn(root);
  } finally {
    removeRepo(root);
  }
}

describe("check: text output", () => {
  test("complete repo: nothing missing, exit 0, link to galacalero.com", () =>
    withRepo(fixtures.complete, (root) => {
      const { code, out } = cli(["check", root]);
      assert.equal(code, 0);
      assert.match(out, /0 missing/);
      assert.match(out, /https:\/\/galacalero\.com/);
    }));

  test("empty repo: all missing, exit 1, one hint per missing check", () =>
    withRepo(fixtures.empty, (root) => {
      const { code, out } = cli(["check", root]);
      assert.equal(code, 1);
      assert.match(out, /0 verified · 0 detected · 5 missing/);
      assert.equal(out.match(/→/g)?.length, 5);
    }));

  test("defaults to the current directory", () =>
    withRepo(fixtures.complete, (root) => {
      assert.equal(cli(["check"], { cwd: root }).code, 0);
    }));

  test("relative path is resolved against cwd", () =>
    withRepo({ "app/AGENTS.md": "x" }, (root) => {
      const { out } = cli(["check", "app"], { cwd: root });
      assert.match(out, /2 verified · 0 detected · 3 missing/);
    }));
});

describe("check: colour", () => {
  const ESC = "\x1b[";
  test("no colour when not a TTY", () =>
    withRepo(fixtures.empty, (root) => {
      assert.ok(!cli(["check", root]).out.includes(ESC));
    }));

  test("colour on a TTY", () =>
    withRepo(fixtures.empty, (root) => {
      assert.ok(cli(["check", root], { isTTY: true }).out.includes(ESC));
    }));

  test("NO_COLOR disables colour on a TTY", () =>
    withRepo(fixtures.empty, (root) => {
      const { out } = cli(["check", root], { isTTY: true, env: { NO_COLOR: "1" } });
      assert.ok(!out.includes(ESC));
    }));

  test("empty NO_COLOR does not disable colour (no-color.org)", () =>
    withRepo(fixtures.empty, (root) => {
      const { out } = cli(["check", root], { isTTY: true, env: { NO_COLOR: "" } });
      assert.ok(out.includes(ESC));
    }));
});

describe("check --json", () => {
  test("prints parseable JSON with the documented shape", () =>
    withRepo(fixtures.npmInitPlaceholder, (root) => {
      const { code, out } = cli(["check", root, "--json"], { isTTY: true });
      assert.equal(code, 1);
      const report = JSON.parse(out);
      assert.equal(report.version, pkg.version);
      assert.equal(report.root, root);
      assert.equal(report.passed, 0);
      assert.equal(report.total, 5);
      assert.deepEqual(Object.keys(report.checks[0]).sort(), [
        "evidence",
        "found",
        "hint",
        "id",
        "ok",
        "status",
        "title",
      ]);
      assert.ok(!out.includes("\x1b["));
    }));
});

describe("usage", () => {
  test("--version prints the package.json version", () => {
    const { code, out } = cli(["--version"]);
    assert.equal(code, 0);
    assert.equal(out.trim(), pkg.version);
  });

  test("no arguments prints help, exit 0", () => {
    const { code, out } = cli([]);
    assert.equal(code, 0);
    assert.match(out, /Usage/);
  });

  test("unknown command: exit 2 and message on stderr", () => {
    const { code, err } = cli(["chek"]);
    assert.equal(code, 2);
    assert.match(err, /Unknown command "chek"/);
  });

  test("unknown option: exit 2", () => {
    assert.equal(cli(["check", "--jsn"]).code, 2);
  });

  test("path that does not exist: exit 2", () => {
    const { code, err } = cli(["check", path.join("no", "such", "dir")]);
    assert.equal(code, 2);
    assert.match(err, /Not a directory/);
  });
});

describe("bin (end to end)", () => {
  test("runs as a process and sets the exit code", () =>
    withRepo(fixtures.complete, (root) => {
      const r = spawnSync(process.execPath, [BIN, "check", root], { encoding: "utf8" });
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /0 missing/);
    }));

  test("exit 1 when something is missing", () =>
    withRepo(fixtures.empty, (root) => {
      const r = spawnSync(process.execPath, [BIN, "check", root], { encoding: "utf8" });
      assert.equal(r.status, 1);
    }));
});
