// Regressions found by the 2026-12 stress test (docs/test-reports/2026-12-stress-test.md).
// One describe block per finding; F-numbers match the report.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { checkAgentInstructions, checkLinter, checkSpecs, checkTests } from "../src/checks.js";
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

describe("F1: an unreadable folder inside specs/ does not crash", () => {
  test("still passes on the readable Markdown file", { skip: skipAsRoot }, () =>
    withRepo({ "specs/ok.md": "# A\n", "specs/locked/b.md": "# B\n" }, (root) => {
      fs.chmodSync(path.join(root, "specs/locked"), 0o000);
      assert.equal(checkSpecs(root).ok, true);
    }));

  test("fails without throwing when nothing readable is left", { skip: skipAsRoot }, () =>
    withRepo({ "specs/locked/b.md": "# B\n" }, (root) => {
      fs.chmodSync(path.join(root, "specs/locked"), 0o000);
      assert.equal(checkSpecs(root).ok, false);
    }));
});

describe("F2: an unreadable instruction file does not crash", () => {
  test("fails with a hint that names the file", { skip: skipAsRoot }, () =>
    withRepo({ "AGENTS.md": "# Rules\n" }, (root) => {
      fs.chmodSync(path.join(root, "AGENTS.md"), 0o000);
      const r = checkAgentInstructions(root);
      assert.equal(r.ok, false);
      assert.match(r.hint, /AGENTS\.md cannot be read/);
    }));

  test("still passes on another readable instruction file", { skip: skipAsRoot }, () =>
    withRepo({ "AGENTS.md": "# Rules\n", "CLAUDE.md": "# Rules\n" }, (root) => {
      fs.chmodSync(path.join(root, "AGENTS.md"), 0o000);
      assert.equal(checkAgentInstructions(root).found, "CLAUDE.md");
    }));
});

describe("F3: the specs walk stays inside the analysed folder", () => {
  test("does not follow a symlinked folder that points outside", () => {
    const outside = makeRepo({ "elsewhere.md": "# Not this repo\n" });
    try {
      withRepo({ "specs/linked": link(outside) }, (root) => {
        assert.equal(checkSpecs(root).ok, false);
      });
    } finally {
      removeRepo(outside);
    }
  });

  test("a symlink loop ends", () =>
    withRepo({ "specs/up": link("..") }, (root) => {
      assert.equal(checkSpecs(root).ok, false);
    }));
});

describe("F4: a package.json that starts with a BOM is read", () => {
  test("as npm reads it", () =>
    withRepo({ "package.json": Buffer.from('\uFEFF{"scripts":{"test":"node --test"},"eslintConfig":{"root":true}}') }, (root) => {
      assert.equal(checkTests(root).ok, true);
      assert.equal(checkLinter(root).ok, true);
    }));
});

describe("F5: an unreadable package.json is not called invalid JSON", () => {
  test("the hint says it cannot be read", { skip: skipAsRoot }, () =>
    withRepo({ "package.json": { scripts: { test: "node --test" } } }, (root) => {
      fs.chmodSync(path.join(root, "package.json"), 0o000);
      const r = checkTests(root);
      assert.equal(r.ok, false);
      assert.match(r.hint, /package\.json cannot be read/);
    }));
});

describe("F6: oxlint.config.ts counts as a linter config", () => {
  test("as used by vitejs/vite", () =>
    withRepo({ "oxlint.config.ts": "export default {};\n" }, (root) => {
      assert.deepEqual(checkLinter(root).found, "oxlint.config.ts");
    }));
});

describe("F7: the Markdown extension is matched in any case", () => {
  test("specs/README.MD counts", () =>
    withRepo({ "specs/README.MD": "# Specs\n" }, (root) => {
      assert.equal(checkSpecs(root).ok, true);
    }));

  test("specs/login.spec.ts still does not", () =>
    withRepo({ "specs/login.spec.ts": "it()\n" }, (root) => {
      assert.equal(checkSpecs(root).ok, false);
    }));
});

describe("F8: only npm's placeholder counts as a placeholder", () => {
  test("a real runner whose comment mentions the phrase passes", () =>
    withRepo({ "package.json": { scripts: { test: "vitest # no test specified yet for e2e" } } }, (root) => {
      assert.equal(checkTests(root).ok, true);
    }));

  test("the placeholder with single quotes still fails", () =>
    withRepo({ "package.json": { scripts: { test: "echo 'Error: no test specified' && exit 1" } } }, (root) => {
      assert.equal(checkTests(root).ok, false);
    }));
});

describe("F9: a target folder that cannot be read is a usage error", () => {
  test("exit 2 with a message on stderr, not a silent 0/4", { skip: skipAsRoot }, () =>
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
      assert.equal(out, "");
      assert.match(err, /Cannot read directory/);
    }));
});

describe("F10: without package.json the tests hint says what v0.1 covers", () => {
  test("it does not tell a Python or Go repo to add package.json", () =>
    withRepo({ "pyproject.toml": "[project]\n" }, (root) => {
      const r = checkTests(root);
      assert.equal(r.ok, false);
      assert.match(r.hint, /only detects JavaScript\/TypeScript tests/);
      assert.doesNotMatch(r.hint, /Add a "test" script/);
    }));
});

describe("F11: test:* scripts without a test script are named in the hint", () => {
  test("as in TheFittClub: test:unit, test:e2e and no test", () =>
    withRepo(
      { "package.json": { scripts: { "test:unit": "vitest", "test:e2e": "playwright test", lint: "eslint ." } } },
      (root) => {
        const r = checkTests(root);
        assert.equal(r.ok, false);
        assert.match(r.hint, /test:unit, test:e2e/);
        assert.match(r.hint, /"test" script that runs them/);
        assert.doesNotMatch(r.hint, /lint/);
      },
    ));

  test("a long list is shortened", () =>
    withRepo(
      { "package.json": { scripts: Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`test:p${n}`, "x"])) } },
      (root) => {
        assert.match(checkTests(root).hint, /test:p1, test:p2, test:p3 and 3 more/);
      },
    ));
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
