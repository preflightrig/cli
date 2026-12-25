// specs/0005-the-route.md. The route is for this repository and does not ship.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { lintSpecs, nextStep, gate, start, tidy } from "../scripts/route.mjs";
import { makeRepo, removeRepo } from "./helpers.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function spec({ status = "pending", approved, criteria = "- [ ] It works.", extra = "", drop } = {}) {
  const sections = { Why: "It hurts.", "Success criteria": criteria, "Out of scope": "- The rest.", Decisions: "- **Small** — @ana, 2026-01-02." };
  delete sections[drop];
  const head = [`status: ${status}`, 'owner: "@ana"', "date: 2026-01-02", approved && `approved: "${approved}"`].filter(Boolean);
  return `---\n${head.join("\n")}\n---\n\n# Title\n\n${Object.entries(sections).map(([k, v]) => `## ${k}\n\n${v}\n`).join("\n")}${extra}`;
}
const OK = "@ana 2026-01-02";

function withRepo(files, fn) {
  const root = makeRepo(files);
  try {
    return fn(root);
  } finally {
    removeRepo(root);
  }
}
const problems = (files) => withRepo(files, (root) => lintSpecs(root).map((p) => `${p.file}: ${p.message}`).join("\n"));

describe("route check", () => {
  test("a complete spec has no problems", () => assert.equal(problems({ "specs/0004-a.md": spec() }), ""));

  test("the template itself and other files are not specs", () =>
    assert.equal(problems({ "specs/TEMPLATE.md": "TODO", "specs/README.md": "x" }), ""));

  for (const name of ["Why", "Success criteria", "Out of scope", "Decisions"]) {
    test(`needs the section "${name}"`, () =>
      assert.match(problems({ "specs/0004-a.md": spec({ drop: name }) }), new RegExp(`0004-a\\.md: .*"${name}"`)));
  }

  test("needs a valid status, owner and date", () => {
    assert.match(problems({ "specs/0004-a.md": spec({ status: "ready" }) }), /status/);
    assert.match(problems({ "specs/0004-a.md": spec().replace('owner: "@ana"\n', "") }), /owner/);
    assert.match(problems({ "specs/0004-a.md": spec().replace("2026-01-02", "YYYY-MM-DD") }), /date/);
    assert.match(problems({ "specs/0004-a.md": "# No front matter\n" }), /status/);
  });

  test("needs criteria, and no placeholders outside code", () => {
    assert.match(problems({ "specs/0004-a.md": spec({ criteria: "Soon." }) }), /no criteria/);
    assert.match(problems({ "specs/0004-a.md": spec({ extra: "\nTBD\n" }) }), /placeholder/);
    assert.equal(problems({ "specs/0004-a.md": spec({ extra: "\nFinds `TODO` marks.\n" }) }), "");
  });

  test("active and later need approval; review and done need every criterion ticked", () => {
    assert.match(problems({ "specs/0004-a.md": spec({ status: "active" }) }), /approved/);
    assert.equal(problems({ "specs/0004-a.md": spec({ status: "active", approved: OK }) }), "");
    for (const status of ["review", "done"]) {
      assert.match(problems({ "specs/0004-a.md": spec({ status, approved: OK }) }), /1 open/);
    }
  });

  test("a ticked criterion needs a proof that exists, or a person and a date", () => {
    const withProof = (proof) => ({ "specs/0004-a.md": spec({ criteria: `- [x] It works.${proof}` }), "test/a.test.js": "" });
    assert.match(problems(withProof("")), /proof/i);
    assert.match(problems(withProof(" Proof: `test/gone.test.js`")), /test\/gone\.test\.js/);
    assert.match(problems(withProof(" Proof: `../outside.js`")), /outside/);
    assert.equal(problems(withProof(" Proof: `test/a.test.js`")), "");
    assert.equal(problems(withProof(" Proof: @ana 2026-01-03")), "");
    assert.equal(problems(withProof("\n  More detail. Proof: `test/a.test.js`")), "");
  });

  test("a checkbox written another way is reported, not ignored", () => {
    for (const line of ["* [ ] B.", "- [X] B.", "  - [ ] B.", "- [] B."]) {
      assert.match(problems({ "specs/0004-a.md": spec({ criteria: `- [ ] A.\n${line}` }) }), /checkbox/, line);
    }
  });

  test("a folder is not a proof", () =>
    assert.match(problems({ "specs/0004-a.md": spec({ criteria: "- [x] A. Proof: `.`" }) }), /not exist/));

  test("only one active spec", () => {
    const s = spec({ status: "active", approved: OK });
    assert.match(problems({ "specs/0004-a.md": s, "specs/0005-b.md": s }), /one active/);
  });

  test("specs before the route: only the status is checked", () => {
    assert.equal(problems({ "specs/0001-a.md": "---\nstatus: superseded by 0002\n---\n# Old\n" }), "");
    assert.match(problems({ "specs/0001-a.md": "---\nstatus: ready\n---\n# Old\n" }), /status/);
  });

  test("this repository's own specs pass", () => assert.deepEqual(lintSpecs(ROOT), []));
});

describe("route next", () => {
  const criteria = "### 1. First\n\n- [x] A. Proof: @ana 2026-01-02\n\n### 2. Second\n\n- [ ] B, which\n  goes on.\n- [ ] C.\n\n### 3. Third\n\n- [ ] D.";

  test("names the active spec, its first open part and what is open in it", () =>
    withRepo({ "specs/0004-a.md": spec({ status: "active", approved: OK, criteria }) }, (root) => {
      const out = nextStep(root);
      assert.match(out, /0004-a\.md/);
      assert.match(out, /2\. Second/);
      assert.match(out, /B, which goes on\./);
      assert.doesNotMatch(out, /First|Third|D\./);
    }));

  test("says when a spec waits for approval, for review, or there is none", () => {
    withRepo({ "specs/0004-a.md": spec() }, (root) => assert.match(nextStep(root), /0004-a\.md.*approv/is));
    withRepo({ "specs/0004-a.md": spec({ status: "review", approved: OK, criteria: "- [x] A. Proof: @ana 2026-01-02" }) }, (root) =>
      assert.match(nextStep(root), /review/));
    withRepo({ "specs/TEMPLATE.md": "x" }, (root) => assert.match(nextStep(root), /TEMPLATE\.md/));
  });
});

test("route next: a merged spec in review is to be marked done, and the next one goes on", () =>
  withRepo(
    {
      "specs/0004-a.md": spec({ status: "review", approved: OK, criteria: "- [x] A. Proof: @ana 2026-01-02" }),
      "specs/0005-b.md": spec(),
    },
    (root) => {
      const git = gitIn(root);
      git("init", "-q", "-b", "work");
      git("add", ".");
      git("commit", "-qm", "base");
      assert.match(nextStep(root), /0004-a\.md is review/);
      git("update-ref", "refs/remotes/origin/main", "HEAD");
      const out = nextStep(root);
      assert.match(out, /0004-a\.md is merged.*done/);
      assert.match(out, /0005-b\.md is pending/);
    },
  ));

/** Runs git in `cwd` without depending on this computer's settings. */
const gitIn = (cwd) => (...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", stdio: "pipe" }).trim();

describe("route start and tidy", () => {
  /** A clone whose origin/main has one commit. */
  function cloned(fn) {
    return withRepo({ "a.txt": "a", ".gitignore": ".worktrees/\n" }, (origin) => {
      const git = gitIn(origin);
      git("init", "-q", "-b", "main");
      git("add", ".");
      git("commit", "-qm", "base");
      return withRepo({}, (holder) => {
        const root = path.join(holder, "clone");
        gitIn(holder)("clone", "-q", origin, root);
        return fn(root, gitIn(root));
      });
    });
  }

  test("start: a new branch in its own worktree, and this folder untouched", () =>
    cloned((root, git) => {
      const r = start(root, "feat-x");
      assert.equal(r.ok, true, r.lines.join("\n"));
      const dir = path.join(root, ".worktrees", "feat-x");
      assert.equal(gitIn(dir)("branch", "--show-current"), "feat-x");
      assert.equal(git("branch", "--show-current"), "main");
      assert.equal(git("status", "--porcelain"), "");
      assert.match(r.lines.join("\n"), /\.worktrees\/feat-x/);
      assert.equal(start(root, "feat-x").ok, false);
      git("update-ref", "refs/remotes/origin/remote-only", "HEAD");
      assert.equal(start(root, "remote-only").ok, false);
    }));

  test("start: refuses names that could leave the folder or be read as options", () =>
    cloned((root) => {
      for (const name of [undefined, "", "../x", "a/../../x", "-b", "a b", "main"]) assert.equal(start(root, name).ok, false, String(name));
    }));

  test("tidy: lists only what is merged and clean, and removes nothing", () =>
    cloned((root) => {
      for (const name of ["merged", "dirty", "ahead"]) start(root, name);
      const dir = (n) => path.join(root, ".worktrees", n);
      fs.writeFileSync(path.join(dir("dirty"), "b.txt"), "b");
      gitIn(dir("ahead"))("commit", "-q", "--allow-empty", "-m", "work");
      const out = tidy(root).lines.join("\n");
      assert.match(out, /git worktree remove .*merged.*git branch -D/);
      assert.doesNotMatch(out, /remove .*(dirty|ahead)/);
      assert.ok(fs.existsSync(dir("merged")));
    }));

  test("start: says how many finished copies are waiting, and nothing when there are none", () =>
    cloned((root) => {
      assert.doesNotMatch(start(root, "one").lines.join("\n"), /tidy/);
      assert.match(start(root, "two").lines.join("\n"), /1 finished work copy .*npm run route -- tidy/);
      assert.match(start(root, "three").lines.join("\n"), /2 finished work copies .*npm run route -- tidy/);
    }));

  test("start: begins from what is published now, not from the last fetch", () =>
    withRepo({ "a.txt": "a" }, (origin) => {
      const git = gitIn(origin);
      git("init", "-q", "-b", "main");
      git("add", ".");
      git("commit", "-qm", "base");
      return withRepo({}, (holder) => {
        const root = path.join(holder, "clone");
        gitIn(holder)("clone", "-q", origin, root);
        fs.writeFileSync(path.join(origin, "new.txt"), "new");
        git("add", ".");
        git("commit", "-qm", "published later");
        start(root, "fresh");
        assert.ok(fs.existsSync(path.join(root, ".worktrees", "fresh", "new.txt")));
        gitIn(root)("remote", "set-url", "origin", path.join(holder, "nowhere"));
        const r = start(root, "blind");
        assert.equal(r.ok, true);
        assert.match(r.lines.join("\n"), /could not ask .*may be old/i);
      });
    }));

  test("next: warns on main, and not on a branch", () =>
    cloned((root) => {
      start(root, "feat-x");
      assert.match(nextStep(root), /on main.*start/is);
      assert.doesNotMatch(nextStep(path.join(root, ".worktrees", "feat-x")), /on main/i);
    }));
});

describe("route gate", () => {
  const TEST_FOR = (n) => `import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { f } from "../src/f.js";\ntest("f", () => assert.equal(f(), ${n}));\n`;
  const base = {
    "package.json": { type: "module" },
    "src/f.js": "export const f = () => 1;\n",
    "test/f.test.js": TEST_FOR(1),
    "specs/0004-a.md": spec({ status: "active", approved: OK }),
    "specs/0006-b.md": spec(),
    "specs/0007-c.md": spec({ status: "done", approved: OK, criteria: "- [x] A. Proof: @ana 2026-01-02" }),
    "test/old.test.js": "",
  };

  /** A repo with `base` committed, then `change` committed with `message`. */
  function gated(change, message) {
    return withRepo(base, (root) => {
      const git = gitIn(root);
      git("init", "-q");
      git("add", ".");
      git("commit", "-qm", "base");
      const from = git("rev-parse", "HEAD");
      for (const [rel, text] of Object.entries(change)) {
        if (text === null) {
          fs.rmSync(path.join(root, rel));
          continue;
        }
        fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
        fs.writeFileSync(path.join(root, rel), text);
      }
      git("add", "-A");
      git("commit", "-qm", message);
      const before = git("status", "--porcelain");
      const result = gate(root, from);
      assert.equal(git("status", "--porcelain"), before, "the gate leaves the repository as it was");
      return { ok: result.ok, text: result.lines.join("\n") };
    });
  }
  const F2 = "export const f = () => 2;\n";

  test("passes when nothing that ships changed", () => assert.equal(gated({ "README.md": "x" }, "docs").ok, true));

  test("passes when the changed test fails before and passes after", () => {
    const r = gated({ "src/f.js": F2, "test/f.test.js": TEST_FOR(2) }, "f\n\nSpec: 0004");
    assert.equal(r.ok, true, r.text);
  });

  test("fails without a spec, with an unknown one, or with one nobody approved", () => {
    const change = { "src/f.js": F2, "test/f.test.js": TEST_FOR(2) };
    assert.match(gated(change, "f").text, /Spec: NNNN/);
    assert.match(gated(change, "f\n\nSpec: 0099").text, /0099/);
    const r = gated(change, "f\n\nSpec: 0006");
    assert.equal(r.ok, false);
    assert.match(r.text, /pending/);
  });

  test("fails with a spec that was already done", () => {
    const r = gated({ "src/f.js": F2, "test/f.test.js": TEST_FOR(2) }, "f\n\nSpec: 0007");
    assert.equal(r.ok, false);
    assert.match(r.text, /already done/);
  });

  test("names deleted tests, and does not count tests that npm test never runs", () => {
    const r = gated({ "src/f.js": F2, "test/f.test.js": TEST_FOR(2), "test/old.test.js": null }, "f\n\nSpec: 0004");
    assert.equal(r.ok, true, r.text);
    assert.match(r.text, /Deleted.*test\/old\.test\.js/);
    assert.equal(gated({ "src/f.js": F2, "test/sub/f.test.js": TEST_FOR(2).replace("../src", "../../src") }, "f\n\nSpec: 0004").ok, false);
  });

  test("fails when no test changed", () => {
    const r = gated({ "src/f.js": F2 }, "f\n\nSpec: 0004");
    assert.equal(r.ok, false);
    assert.match(r.text, /No-test:/);
  });

  test("fails when the changed test already passed on the old code", () => {
    const r = gated({ "src/f.js": "export const f = () => 1; //\n", "test/f.test.js": `${TEST_FOR(1)}//\n` }, "f\n\nSpec: 0004");
    assert.equal(r.ok, false);
    assert.match(r.text, /old code/);
  });

  test("fails when the changed test fails on the new code", () => {
    const r = gated({ "src/f.js": F2, "test/f.test.js": TEST_FOR(3) }, "f\n\nSpec: 0004");
    assert.equal(r.ok, false);
    assert.match(r.text, /new code/);
  });

  test("an exception passes, and its reason is printed", () => {
    const r = gated({ "src/f.js": "export const f = () => 1; // same\n" }, "f\n\nNo-spec: comment only\nNo-test: comment only");
    assert.equal(r.ok, true, r.text);
    assert.match(r.text, /comment only/);
    assert.equal(gated({ "src/f.js": F2 }, "f\n\nNo-spec:\nNo-test:").ok, false);
  });
});

test("the route does not ship to npm", () => {
  const { files } = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.deepEqual(files, ["bin", "src", "docs/agents.md"]);
});
