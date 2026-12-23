// Regressions found by the 2026-12 stress test (docs/test-reports/2026-12-stress-test.md).
// One describe block per finding; F-numbers match the report.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inspect } from "../src/checks.js";
import { run } from "../src/cli.js";
import { fixtures, link, makeRepo, removeRepo, skipAsRoot } from "./helpers.js";

function withRepo(files, fn) {
  const root = makeRepo(files);
  try {
    return fn(root);
  } finally {
    removeRepo(root);
  }
}
const SPECS = { "AGENTS.md": "Specs live in `specs/`.\n" };
const has = (items, code) => items.some((i) => i.code === code);

describe("F1: an unreadable folder inside specs/ does not crash", () => {
  test("still finds the readable Markdown file", { skip: skipAsRoot }, () =>
    withRepo({ ...SPECS, "specs/ok.md": "# A\n", "specs/locked/b.md": "# B\n" }, (root) => {
      fs.chmodSync(path.join(root, "specs/locked"), 0o000);
      assert.equal(inspect(root).verified.specs, 1);
    }));

  test("asks, without throwing, when nothing readable is left", { skip: skipAsRoot }, () =>
    withRepo({ ...SPECS, "specs/locked/b.md": "# B\n" }, (root) => {
      fs.chmodSync(path.join(root, "specs/locked"), 0o000);
      assert.ok(has(inspect(root).questions, "empty-spec-folder"));
    }));
});

describe("F2: an unreadable instruction file does not crash", () => {
  test("it is named, and there is nothing else to go by", { skip: skipAsRoot }, () =>
    withRepo({ "AGENTS.md": "# Rules\n" }, (root) => {
      fs.chmodSync(path.join(root, "AGENTS.md"), 0o000);
      const r = inspect(root);
      assert.equal(r.notChecked.find((i) => i.code === "unreadable-file").file, "AGENTS.md");
      assert.ok(has(r.questions, "no-instructions"));
    }));

  test("another readable instruction file is used", { skip: skipAsRoot }, () =>
    withRepo({ "AGENTS.md": "# Rules\n", "CLAUDE.md": "# Rules\n" }, (root) => {
      fs.chmodSync(path.join(root, "AGENTS.md"), 0o000);
      assert.ok(!has(inspect(root).questions, "no-instructions"));
    }));
});

describe("F3: the specs walk stays inside the analysed folder", () => {
  test("does not follow a symlinked folder that points outside", () => {
    const outside = makeRepo({ "elsewhere.md": "# Not this repo\n" });
    try {
      withRepo({ ...SPECS, "specs/linked": link(outside) }, (root) => assert.equal(inspect(root).verified.specs, 0));
    } finally {
      removeRepo(outside);
    }
  });

  test("a symlink loop ends", () =>
    withRepo({ ...SPECS, "specs/up": link("..") }, (root) => assert.equal(inspect(root).verified.specs, 0)));
});

const COMMANDS = { "AGENTS.md": "`npm test`\n" };

describe("F4: a package.json that starts with a BOM is read", () => {
  test("as npm reads it", () =>
    withRepo({ ...COMMANDS, "package.json": Buffer.from('\uFEFF{"scripts":{"test":"node --test"}}') }, (root) =>
      assert.equal(inspect(root).verified.scripts, 1)));
});

describe("F5: an unreadable package.json is not called invalid JSON", () => {
  test("it says it cannot be read, and blames no command", { skip: skipAsRoot }, () =>
    withRepo({ ...COMMANDS, "package.json": { scripts: { test: "node --test" } } }, (root) => {
      fs.chmodSync(path.join(root, "package.json"), 0o000);
      const r = inspect(root);
      assert.equal(r.notChecked.find((i) => i.code === "unreadable-file").file, "package.json");
      assert.ok(!has(r.notChecked, "invalid-json"));
      assert.deepEqual([...r.problems, ...r.questions], []);
    }));
});

describe("F6: linter configs are found when nobody declares a linter", () => {
  for (const file of ["oxlint.config.ts", "eslint.config.js", ".eslintrc", "biome.jsonc", ".golangci.yml", "ruff.toml", ".rubocop.yml", ".flake8"]) {
    test(file, () =>
      withRepo({ "AGENTS.md": "x\n", [file]: "x\n" }, (root) =>
        assert.equal(inspect(root).notChecked.find((i) => i.code === "linter-not-declared").evidence[0].file, file)));
  }

  test("inside pyproject.toml and package.json", () => {
    for (const files of [{ "pyproject.toml": "[tool.ruff]\nline-length = 100\n" }, { "package.json": { eslintConfig: { root: true } } }]) {
      withRepo({ "AGENTS.md": "x\n", ...files }, (root) =>
        assert.equal(inspect(root).notChecked.find((i) => i.code === "linter-not-declared").evidence[0].file, Object.keys(files)[0]));
    }
  });
});

describe("F7: the Markdown extension is matched in any case", () => {
  test("specs/LOGIN.MD counts", () =>
    withRepo({ ...SPECS, "specs/LOGIN.MD": "# Login\n" }, (root) => assert.equal(inspect(root).verified.specs, 1)));

  test("specs/login.spec.ts still does not", () =>
    withRepo({ ...SPECS, "specs/login.spec.ts": "it()\n" }, (root) => assert.equal(inspect(root).verified.specs, 0)));
});

describe("F8: only npm's placeholder counts as a placeholder", () => {
  for (const [script, expected] of [
    ["vitest # no test specified yet for e2e", false],
    ["echo 'Error: no test specified' && exit 1", true],
  ]) {
    test(script, () =>
      withRepo({ ...COMMANDS, "package.json": { scripts: { test: script } } }, (root) =>
        assert.equal(has(inspect(root).problems, "placeholder-script"), expected)));
  }
});

describe("F9: a target folder that cannot be read is a usage error", () => {
  test("exit 2 with a message, not a silent result", { skip: skipAsRoot }, () =>
    withRepo(fixtures.complete, (root) => {
      fs.chmodSync(root, 0o000);
      let out = "";
      let err = "";
      const code = run(["check", root, "--json"], {
        cwd: root,
        env: {},
        isTTY: false,
        stdout: (s) => (out += s),
        stderr: (s) => (err += s),
      });
      assert.equal(code, 2);
      assert.equal(err, "");
      assert.match(JSON.parse(out).error.message, /Cannot read directory/);
    }));
});

describe("F10, F11: tests nobody declares are described by what was found", () => {
  const found = (files) =>
    withRepo({ "AGENTS.md": "x\n", ...files }, (root) =>
      inspect(root).notChecked.find((i) => i.code === "tests-not-declared").evidence.map((e) => `${e.file} ${e.value ?? ""}`.trim()));

  test("scripts, manifests and test files", () => {
    assert.deepEqual(found({ "package.json": { scripts: { "test:unit": "vitest", "test:e2e": "x", lint: "x" } } }), [
      "package.json test:unit",
      "package.json test:e2e",
    ]);
    assert.deepEqual(found({ Makefile: "test:\n\tpytest\n" }), ["Makefile test"]);
    assert.deepEqual(found({ "tests/test_api.py": "" }), ["tests/test_api.py"]);
    assert.deepEqual(found({}), []);
  });
});

describe("F12: an internal error exits 3, not 1", () => {
  test("a failure while running is reported on stderr with exit 3", () =>
    withRepo(fixtures.complete, (root) => {
      let err = "";
      const code = run(["check", root], {
        cwd: root,
        env: {},
        isTTY: false,
        stdout: () => {
          throw new Error("disk on fire");
        },
        stderr: (s) => (err += s),
      });
      assert.equal(code, 3);
      assert.match(err, /internal error: disk on fire/);
    }));
});
