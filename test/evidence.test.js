// 0.2 behaviour (specs/0002-evidence-based-check.md): declarations in the agent
// instructions are verified, and every result carries checkable evidence.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  context,
  checkAgentInstructions,
  checkReferences,
  checkSpecs,
  checkTests,
  checkLinter,
  runChecks,
} from "../src/checks.js";
import { extractDeclarations } from "../src/instructions.js";
import { run } from "../src/cli.js";
import { makeRepo, removeRepo } from "./helpers.js";

function withRepo(files, fn) {
  const root = makeRepo(files);
  try {
    return fn(root);
  } finally {
    removeRepo(root);
  }
}

function cli(args, cwd) {
  let out = "";
  let err = "";
  const code = run(args, { cwd, env: {}, isTTY: false, stdout: (s) => (out += s), stderr: (s) => (err += s) });
  return { code, out, err };
}

const statusOf = (check, files) => withRepo(files, (root) => check(root).status);

describe("extractDeclarations", () => {
  const file = (text) => [{ rel: "AGENTS.md", text }];

  test("reads inline code, fenced blocks and link targets, with line numbers", () => {
    const d = extractDeclarations(
      file("# Rules\n\nSpecs live in `docs/rfcs/`.\n\n```bash\nnpm run test:unit\n```\n\nSee [the plan](plans/q1.md).\n"),
    );
    assert.deepEqual(
      d.paths.map((p) => [p.ref, p.line]),
      [
        ["docs/rfcs", 3],
        ["plans/q1.md", 9],
      ],
    );
    assert.deepEqual(
      d.commands.map((c) => [c.cmd, c.line]),
      [["npm run test:unit", 6]],
    );
  });

  test("keeps the nearest heading as context", () => {
    const d = extractDeclarations(file("## Specifications\n\n- `work/` holds them\n"));
    assert.match(d.paths[0].context, /Specifications/);
  });

  test("ignores URLs, absolute paths, globs, placeholders and parent paths", () => {
    const d = extractDeclarations(
      file("`https://x.dev/a` `/api/users` `src/**/*.ts` `src/<name>.ts` `$HOME/x` `../other/x` `{a,b}/c` `app/src/.../ui` `app/…/x`\n"),
    );
    assert.deepEqual(d.paths, []);
  });

  test("strips a trailing slash and a :line suffix", () => {
    const d = extractDeclarations(file("`src/cli.js:42` `specs/`\n"));
    assert.deepEqual(
      d.paths.map((p) => p.ref),
      ["src/cli.js", "specs"],
    );
  });
});

describe("Agent instructions", () => {
  test("verified with evidence about the file", () =>
    withRepo({ "AGENTS.md": "# Rules\nUse pnpm.\n" }, (root) => {
      const r = checkAgentInstructions(root);
      assert.equal(r.status, "verified");
      assert.equal(r.found, "AGENTS.md");
      assert.ok(r.evidence.some((e) => /2 lines/.test(e)));
    }));

  test("missing when empty", () => assert.equal(statusOf(checkAgentInstructions, { "AGENTS.md": " \n" }), "missing"));
});

describe("References", () => {
  test("verified when every cited path exists", () =>
    withRepo({ "AGENTS.md": "Code in `src/cli.js`.\n", "src/cli.js": "" }, (root) => {
      const r = checkReferences(root);
      assert.equal(r.status, "verified");
      assert.match(r.found, /1 path cited, all exist/);
    }));

  test("missing when a cited path does not exist, naming file and line", () =>
    withRepo({ "AGENTS.md": "# A\nRun `scripts/old-sync.mjs`.\n", "scripts/new.mjs": "" }, (root) => {
      const r = checkReferences(root);
      assert.equal(r.status, "missing");
      assert.ok(r.evidence.includes("AGENTS.md:2 scripts/old-sync.mjs"));
    }));

  test("paths whose first segment is not in the repo are not checked", () =>
    withRepo({ "AGENTS.md": "Push to `origin/main`, import `@scope/pkg/x`.\n" }, (root) => {
      const r = checkReferences(root);
      assert.equal(r.status, "verified");
      assert.match(r.found, /no paths/);
    }));

  test("skips a path in someone else's tree, even wrapped from the line before", () =>
    withRepo({ "AGENTS.md": "It lives in the vault's\n`_docs/three-pillars-os.md`.\n", "_docs/a.md": "" }, (root) =>
      assert.equal(checkReferences(root).status, "verified"),
    ));

  test("skips optional and gitignored files", () =>
    withRepo(
      {
        "AGENTS.md": "Private context if present: `_docs/private.md`.\nLocal notes: `notes/mine.md`.\n",
        ".gitignore": "notes/\n",
        "_docs/a.md": "",
        "notes/": null,
      },
      (root) => assert.equal(checkReferences(root).status, "verified"),
    ));

  for (const [cited, expected] of [
    [["gone.js"], "1 of 1 cited path does not exist"],
    [["gone.js", "a.js"], "1 of 2 cited paths do not exist"],
    [["gone.js", "old.js"], "2 of 2 cited paths do not exist"],
  ]) {
    test(`counts read well: ${expected}`, () =>
      withRepo({ "AGENTS.md": cited.map((f) => `\`src/${f}\``).join("\n"), "src/a.js": "" }, (root) =>
        assert.equal(checkReferences(root).found, expected),
      ));
  }

  test("lists at most five, then a count", () =>
    withRepo(
      { "AGENTS.md": [1, 2, 3, 4, 5, 6, 7].map((n) => `\`src/gone${n}.js\``).join("\n"), "src/a.js": "" },
      (root) => {
        const r = checkReferences(root);
        assert.equal(r.evidence.filter((e) => e.startsWith("AGENTS.md:")).length, 5);
        assert.ok(r.evidence.includes("and 2 more"));
      },
    ));

  test("missing without instruction files", () => assert.equal(statusOf(checkReferences, {}), "missing"));
});

describe("Specs", () => {
  test("verified: a declared folder with any name, with file count and line", () =>
    withRepo(
      {
        "AGENTS.md": "# Rules\n\n## Specs\n\nWrite one in `_docs/03-tickets/` before coding.\n",
        "_docs/03-tickets/01-pending/T1.md": "# T1\n",
        "_docs/03-tickets/04-done/T0.md": "# T0\n",
      },
      (root) => {
        const r = checkSpecs(root);
        assert.equal(r.status, "verified");
        assert.equal(r.found, "_docs/03-tickets/");
        assert.ok(r.evidence.includes("declared in AGENTS.md:5"));
        assert.ok(r.evidence.includes("2 Markdown files"));
      },
    ));

  test("verified: a declared .md file inside a spec folder counts as the folder", () =>
    withRepo(
      { "CLAUDE.md": "Design contract: `decisions/0002-architecture.md`.\n", "decisions/0002-architecture.md": "# x\n" },
      (root) => assert.equal(checkSpecs(root).found, "decisions/"),
    ));

  test("verified: declarations in a doc linked from AGENTS.md (one hop)", () =>
    withRepo(
      {
        "AGENTS.md": "Start by reading `AI_PROTOCOL.md`.\n",
        "AI_PROTOCOL.md": "Specs live in `work/specs/`.\n",
        "work/specs/a.md": "# a\n",
      },
      (root) => {
        const r = checkSpecs(root);
        assert.equal(r.status, "verified");
        assert.ok(r.evidence.includes("declared in AI_PROTOCOL.md:1"));
      },
    ));

  test("detected: a conventional folder that the instructions do not mention", () =>
    withRepo({ "AGENTS.md": "# Rules\n", "docs/adr/0001-db.md": "# DB\n" }, (root) => {
      const r = checkSpecs(root);
      assert.equal(r.status, "detected");
      assert.equal(r.found, "docs/adr/");
      assert.match(r.hint, /AGENTS\.md/);
    }));

  test("missing: a folder that holds only a README is not in use", () =>
    withRepo({ "specs/README.md": "# Specs go here\n" }, (root) => {
      const r = checkSpecs(root);
      assert.equal(r.status, "missing");
      assert.ok(r.evidence.some((e) => /only README/.test(e)));
    }));

  test("missing: a declared spec folder that does not exist", () =>
    withRepo({ "AGENTS.md": "Specs live in `specs/`.\n", "src/": null }, (root) => {
      const r = checkSpecs(root);
      assert.equal(r.status, "missing");
    }));
});

describe("Tests", () => {
  test("verified: declared npm script that exists, with CI evidence", () =>
    withRepo(
      {
        "AGENTS.md": "## Commands\n\n- `npm run test:unit` — unit tests\n",
        "package.json": { scripts: { "test:unit": "vitest run" } },
        ".github/workflows/ci.yml": "jobs:\n  t:\n    steps:\n      - run: npm run test:unit\n",
      },
      (root) => {
        const r = checkTests(root);
        assert.equal(r.status, "verified");
        assert.equal(r.found, "npm run test:unit");
        assert.ok(r.evidence.includes("declared in AGENTS.md:3"));
        assert.ok(r.evidence.includes("runs in CI: .github/workflows/ci.yml:4"));
      },
    ));

  test("missing: declared script that does not exist", () =>
    withRepo({ "AGENTS.md": "Run `npm run test:all`.\n", "package.json": { scripts: { test: "vitest" } } }, (root) => {
      const r = checkTests(root);
      assert.equal(r.status, "missing");
      assert.match(r.evidence[0], /AGENTS\.md:1 .*no "test:all" script/);
    }));

  test("a linked doc that names a script this repo lacks does not fail the check", () =>
    withRepo(
      { "AGENTS.md": "See `plan.md`.\n", "plan.md": "For the other project run `npm test`.\n", "tests/test_a.py": "" },
      (root) => assert.equal(checkTests(root).status, "detected"),
    ));

  test("prefers the instructions' own script over a raw command in a linked doc", () =>
    withRepo(
      {
        "AGENTS.md": "Read `docs/rules.md`. Lint with `npm run lint`.\n",
        "docs/rules.md": "Also `node scripts/lint-names.mjs`.\n",
        "package.json": { scripts: { lint: "eslint ." } },
      },
      (root) => assert.equal(checkLinter(root).found, "npm run lint"),
    ));

  test("verified: the npm test entry point, even if not declared", () =>
    assert.equal(statusOf(checkTests, { "package.json": { scripts: { test: "node --test" } } }), "verified"));

  test("verified: a declared runner command", () =>
    assert.equal(statusOf(checkTests, { "AGENTS.md": "Tests: `pytest -q`\n", "tests/test_a.py": "" }), "verified"));

  test("verified: go.mod with _test.go files", () =>
    assert.equal(statusOf(checkTests, { "go.mod": "module x\n", "a_test.go": "package x\n" }), "verified"));

  test("verified: Cargo.toml with a tests/ folder", () =>
    assert.equal(statusOf(checkTests, { "Cargo.toml": "[package]\n", "tests/it.rs": "" }), "verified"));

  test("verified: a Makefile test target", () =>
    assert.equal(statusOf(checkTests, { Makefile: "test:\n\tpytest\n" }), "verified"));

  test("detected: test:* scripts and no test, naming them", () =>
    withRepo({ "package.json": { scripts: { "test:unit": "vitest", "test:e2e": "playwright test" } } }, (root) => {
      const r = checkTests(root);
      assert.equal(r.status, "detected");
      assert.match(r.found, /test:unit, test:e2e/);
      assert.match(r.hint, /AGENTS\.md/);
    }));

  test("detected: Python test files without a declared command", () =>
    withRepo({ "tests/test_api.py": "def test_x(): pass\n", "pyproject.toml": "[project]\n" }, (root) => {
      const r = checkTests(root);
      assert.equal(r.status, "detected");
      assert.ok(r.evidence.some((e) => /test_\*\.py/.test(e)));
    }));

  test("missing: nothing, with a hint that is not JavaScript-only", () =>
    withRepo({ "README.md": "x\n" }, (root) => {
      const r = checkTests(root);
      assert.equal(r.status, "missing");
      assert.doesNotMatch(r.hint, /package\.json/);
    }));
});

describe("Linter", () => {
  test("verified: declared lint command whose script exists", () =>
    withRepo(
      { "AGENTS.md": "- `npm run lint` — ESLint\n", "package.json": { scripts: { lint: "eslint ." } }, "eslint.config.js": "" },
      (root) => {
        const r = checkLinter(root);
        assert.equal(r.status, "verified");
        assert.ok(r.evidence.includes("declared in AGENTS.md:1"));
        assert.ok(r.evidence.includes("config: eslint.config.js"));
      },
    ));

  test("verified: a lint script in package.json", () =>
    assert.equal(statusOf(checkLinter, { "package.json": { scripts: { lint: "biome check" } } }), "verified"));

  test("detected: a config file only", () =>
    assert.equal(statusOf(checkLinter, { "eslint.config.js": "export default []\n" }), "detected"));

  for (const file of [".golangci.yml", "ruff.toml", ".rubocop.yml", ".flake8"]) {
    test(`detected: ${file}`, () => assert.equal(statusOf(checkLinter, { [file]: "x\n" }), "detected"));
  }

  test("detected: [tool.ruff] in pyproject.toml", () =>
    assert.equal(statusOf(checkLinter, { "pyproject.toml": "[tool.ruff]\nline-length = 100\n" }), "detected"));

  test("missing: declared lint script that does not exist", () =>
    assert.equal(statusOf(checkLinter, { "AGENTS.md": "`npm run lint:css`\n", "package.json": { scripts: {} } }), "missing"));
});

describe("runChecks", () => {
  test("five checks in a fixed order", () =>
    withRepo({}, (root) =>
      assert.deepEqual(
        runChecks(root).map((c) => c.id),
        ["agent-instructions", "references", "specs", "tests", "linter"],
      ),
    ));

  test("context is built once and shared", () =>
    withRepo({ "AGENTS.md": "x\n" }, (root) => {
      const ctx = context(root);
      assert.equal(checkAgentInstructions(ctx).status, "verified");
    }));
});

describe("CLI", () => {
  const contract = {
    "AGENTS.md": "# Rules\n\n- Specs: `specs/`\n- Tests: `npm test`\n- Lint: `npm run lint`\n",
    "specs/0001-login.md": "# Login\n",
    "package.json": { scripts: { test: "node --test", lint: "eslint ." } },
  };

  test("all verified: exit 0, summary, the honesty line", () =>
    withRepo(contract, (root) => {
      const { code, out } = cli(["check", root], root);
      assert.equal(code, 0);
      assert.match(out, /5 verified · 0 detected · 0 missing/);
      assert.match(out, /cannot tell whether your team follows them/);
    }));

  test("detected passes, --strict does not", () =>
    withRepo({ ...contract, "AGENTS.md": "# Rules\n\n- Tests: `npm test`\n- Lint: `npm run lint`\n" }, (root) => {
      assert.equal(cli(["check", root], root).code, 0);
      assert.equal(cli(["check", root, "--strict"], root).code, 1);
    }));

  test("JSON carries status, evidence and summary", () =>
    withRepo(contract, (root) => {
      const report = JSON.parse(cli(["check", root, "--json"], root).out);
      assert.deepEqual(report.summary, { verified: 5, detected: 0, missing: 0 });
      assert.equal(report.passed, 5);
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
    }));

  test("text shows ~ for detected with its hint", () =>
    withRepo({ "AGENTS.md": "x\n", "docs/adr/1.md": "# a\n" }, (root) => {
      const { out } = cli(["check", root], root);
      assert.match(out, /~ Specs/);
    }));
});
