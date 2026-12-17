import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  checkAgentInstructions,
  checkSpecs,
  checkTests,
  checkLinter,
  runChecks,
} from "../src/checks.js";
import { makeRepo, removeRepo, fixtures } from "./helpers.js";

function withRepo(files, fn) {
  const root = makeRepo(files);
  try {
    return fn(root);
  } finally {
    removeRepo(root);
  }
}

describe("checkAgentInstructions", () => {
  for (const file of [
    "AGENTS.md",
    "CLAUDE.md",
    "GEMINI.md",
    ".github/copilot-instructions.md",
    ".cursorrules",
    ".windsurfrules",
    ".clinerules",
    ".cursor/rules/base.mdc",
  ]) {
    test(`passes with ${file}`, () =>
      withRepo({ [file]: "Use pnpm.\n" }, (root) => {
        const r = checkAgentInstructions(root);
        assert.equal(r.ok, true);
        assert.ok(r.found);
      }));
  }

  test("fails when the file is empty or whitespace", () =>
    withRepo({ "AGENTS.md": "  \n\n" }, (root) => {
      assert.equal(checkAgentInstructions(root).ok, false);
    }));

  test("fails when .cursor/rules is an empty folder", () =>
    withRepo({ ".cursor/rules/": null }, (root) => {
      assert.equal(checkAgentInstructions(root).ok, false);
    }));

  test("fails in an empty repo and gives a hint", () =>
    withRepo({}, (root) => {
      const r = checkAgentInstructions(root);
      assert.equal(r.ok, false);
      assert.equal(r.found, null);
      assert.match(r.hint, /AGENTS\.md/);
    }));
});

describe("checkSpecs", () => {
  test("passes with a Markdown file in specs/", () =>
    withRepo({ "specs/a.md": "# A\n" }, (root) => {
      assert.deepEqual(
        { ok: checkSpecs(root).ok, found: checkSpecs(root).found },
        { ok: true, found: "specs/" },
      );
    }));

  test("passes with a Markdown file in docs/specs/", () =>
    withRepo({ "docs/specs/a.md": "# A\n" }, (root) => {
      assert.equal(checkSpecs(root).found, "docs/specs/");
    }));

  test("passes with Markdown in a subfolder of specs/", () =>
    withRepo({ "specs/auth/login.md": "# Login\n" }, (root) => {
      assert.equal(checkSpecs(root).ok, true);
    }));

  test("fails when specs/ only holds test files", () =>
    withRepo({ "specs/login.spec.ts": "it()\n" }, (root) => {
      assert.equal(checkSpecs(root).ok, false);
    }));

  test("fails when specs/ is empty", () =>
    withRepo({ "specs/": null }, (root) => {
      assert.equal(checkSpecs(root).ok, false);
    }));

  test("fails when specs is a file, not a folder", () =>
    withRepo({ specs: "nope" }, (root) => {
      assert.equal(checkSpecs(root).ok, false);
    }));
});

describe("checkTests", () => {
  test("passes with a real test script", () =>
    withRepo({ "package.json": { scripts: { test: "vitest run" } } }, (root) => {
      const r = checkTests(root);
      assert.equal(r.ok, true);
      assert.equal(r.found, "npm test");
      assert.ok(r.evidence.some((e) => /vitest run/.test(e)));
    }));

  test("fails with the npm init placeholder", () =>
    withRepo(fixtures.npmInitPlaceholder, (root) => {
      const r = checkTests(root);
      assert.equal(r.ok, false);
      assert.match(r.hint, /placeholder/);
    }));

  test("fails with an empty test script", () =>
    withRepo({ "package.json": { scripts: { test: "  " } } }, (root) => {
      assert.equal(checkTests(root).ok, false);
    }));

  test("fails without package.json", () =>
    withRepo({}, (root) => {
      assert.equal(checkTests(root).ok, false);
    }));

  test("fails, without throwing, on invalid package.json", () =>
    withRepo({ "package.json": "{ not json" }, (root) => {
      const r = checkTests(root);
      assert.equal(r.ok, false);
      assert.match(r.hint, /not valid JSON/);
    }));
});

describe("checkLinter", () => {
  for (const file of [
    "eslint.config.js",
    "eslint.config.mjs",
    "eslint.config.ts",
    ".eslintrc.json",
    ".eslintrc.cjs",
    ".eslintrc",
    "biome.json",
    "biome.jsonc",
    ".oxlintrc.json",
  ]) {
    test(`passes with ${file}`, () =>
      withRepo({ [file]: "{}" }, (root) => {
        assert.equal(checkLinter(root).found, file);
      }));
  }

  test("passes with eslintConfig in package.json", () =>
    withRepo({ "package.json": { eslintConfig: { root: true } } }, (root) => {
      assert.equal(checkLinter(root).ok, true);
    }));

  test("fails in an empty repo", () =>
    withRepo({}, (root) => {
      assert.equal(checkLinter(root).ok, false);
    }));
});

describe("runChecks", () => {
  test("complete repo: nothing missing, in a fixed order", () =>
    withRepo(fixtures.complete, (root) => {
      const checks = runChecks(root);
      assert.deepEqual(
        checks.map((c) => c.id),
        ["agent-instructions", "references", "specs", "tests", "linter"],
      );
      assert.ok(checks.every((c) => c.ok));
    }));

  test("empty repo: 0 of 4, each with a hint", () =>
    withRepo(fixtures.empty, (root) => {
      const checks = runChecks(root);
      assert.ok(checks.every((c) => !c.ok && c.hint.length > 0));
    }));
});
