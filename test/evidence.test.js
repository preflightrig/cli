// How declarations are read from the agent instructions
// (specs/0002-evidence-based-check.md).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { extractDeclarations } from "../src/instructions.js";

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
