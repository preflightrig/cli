// specs/0013-look-first-and-say-it-all.md
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inspect } from "../src/checks.js";
import { run } from "../src/cli.js";
import { link, makeRepo, removeRepo } from "./helpers.js";

function checked(files) {
  const root = makeRepo(files);
  try {
    const { verified, foundElsewhere, problems, questions, notChecked } = inspect(root);
    return {
      found: verified.paths,
      elsewhere: foundElsewhere.map((i) => i.evidence[0].file),
      asked: [...problems, ...questions].map((i) => `${i.code} ${i.value}`),
      left: notChecked.filter((i) => i.line !== null).map((i) => `${i.code} ${i.value}`),
    };
  } finally {
    removeRepo(root);
  }
}

function cli(files, ...args) {
  const root = makeRepo(files);
  try {
    let out = "";
    const code = run(["check", ...args], { cwd: root, env: {}, isTTY: false, stdout: (s) => (out += s), stderr: () => {} });
    return { code, out };
  } finally {
    removeRepo(root);
  }
}

const tower = { "tower/steps/a.py": "", "tower/steps/b.py": "", "tower/steps/c.py": "", "tower/guide.md": "x\n" };

describe("it looks before it gives a reason", () => {
  test("a → b → c", () => assert.deepEqual(checked({ ...tower, "CLAUDE.md": "The order is `a.py` → `b.py` → `c.py`.\n" }).elsewhere, ["tower/steps/a.py", "tower/steps/b.py", "tower/steps/c.py"]));
  test('a "not" about something else', () => assert.deepEqual(checked({ ...tower, "CLAUDE.md": "Do not change the height; see `guide.md`.\n" }).elsewhere, ["tower/guide.md"]));
  test('"creates"', () => assert.deepEqual(checked({ ...tower, "CLAUDE.md": "It creates `guide.md`.\n" }).elsewhere, ["tower/guide.md"]));
  test("with several places, it says so", () => assert.deepEqual(checked({ ...tower, "old/guide.md": "", "CLAUDE.md": "Do not change `guide.md`.\n" }).left, ["partial-path guide.md"]));
  test("one that is nowhere keeps its reason", () => assert.deepEqual(checked({ ...tower, "CLAUDE.md": "Never use `tower/old.md`.\n" }).left, ["negated-line tower/old.md"]));
  for (const text of ["The pages are generated from `tower/gone.py`.", "El resumen se genera desde `tower/gone.py`.", "El resumen se genera a partir de `tower/gone.py`."])
    test(text, () => assert.deepEqual(checked({ ...tower, "CLAUDE.md": `${text}\n` }).asked, ["missing-path tower/gone.py"]));
  test("what is generated keeps its reason", () => assert.deepEqual(checked({ ...tower, "CLAUDE.md": "It generates `tower/out.csv` from `tower/guide.md`.\n" }).left, ["later-path tower/out.csv"]));
});

describe("what does not change", () => {
  test("a broken link is a problem, although another folder has that file", () =>
    assert.deepEqual(checked({ "old/docs/guide.md": "", "CLAUDE.md": "Do not skip [the guide](docs/guide.md).\n\n[the guide](docs/guide.md)\n" }).asked, ["broken-link docs/guide.md"]));
  test("another repository", () => assert.deepEqual(checked({ "sub/settings.json": "", "CLAUDE.md": "In the website repo, edit `settings.json`.\n" }).elsewhere, []));
  test("an optional one", () => assert.deepEqual(checked({ "sub/settings.json": "", "CLAUDE.md": "`settings.json` (optional)\n" }).elsewhere, []));
});

describe("nothing without a trace", () => {
  for (const dots of ["…", "..."]) {
    test(`${dots}/guide.md is looked for by its end`, () => assert.deepEqual(checked({ ...tower, "CLAUDE.md": `See \`${dots}/guide.md\`.\n` }).elsewhere, ["tower/guide.md"]));
    test(`${dots}/gone.md is not lost`, () => assert.deepEqual(checked({ ...tower, "CLAUDE.md": `See \`${dots}/gone.md\`.\n` }).left, [`path-pattern ${dots}/gone.md`]));
  }
  for (const out of ["/Volumes/Cloud/photos.md", "/Users/someone/photos", "/home/someone/My photos/1.jpg", "~/photos/a.md", "C:\\photos\\a.md"])
    test(`${out} is outside`, () => assert.deepEqual(checked({ "CLAUDE.md": `See \`${out}\`.\n` }).left, [`outside-path ${out}`]));
  for (const other of ["/api/users", "/login/new.html", "/home", "~/"]) test(`nothing is said of ${other}`, () => assert.deepEqual(checked({ "CLAUDE.md": `See \`${other}\`.\n` }).left, []));
  test("a folder with spaces in its name is found", () => {
    const { found, elsewhere, left } = checked({ "Work plan/a.md": "", "x/Old plan/a.md": "", "CLAUDE.md": "In `Work plan`, `Old plan` and `Save changes`.\n" });
    assert.deepEqual([found, elsewhere, left], [1, ["x/Old plan"], []]);
  });
  test("the Python of a repository inside the project, which git ignores", () => {
    const files = { "calc/.git/HEAD": "x", "calc/.gitignore": ".venv/\n", "calc/.venv/bin/python": link("/usr/bin/true"), "calc/run.py": "", "CLAUDE.md": "Use `.venv/bin/python`.\n" };
    assert.deepEqual(checked(files).elsewhere, ["calc/.venv/bin/python"]);
  });
});

describe("the whole answer", () => {
  const files = { "a/x.md": "", "CLAUDE.md": ["`a/x.md`", ...[1, 2, 3, 4, 5].map((n) => `Never use \`a/n${n}.md\`.`)].join("\n\n") };
  const json = (...args) => JSON.parse(cli(files, "--json", ...args).out);
  const reason = (r) => r.notChecked.find((i) => i.code === "negated-line");
  test("--all has every example and what was found", () => {
    const all = json("--all");
    assert.equal(reason(all).examples.length, 5);
    assert.deepEqual(all.found, [{ file: "CLAUDE.md", line: 1, value: "a/x.md", place: "a/x.md" }]);
  });
  test("without it, all stays as it was", () => {
    assert.equal(reason(json()).examples.length, 3);
    assert.equal("found" in json(), false);
  });
  test("--all needs --json", () => assert.equal(cli(files, "--all").code, 2));
  const asks = { "a/x.md": "", "CLAUDE.md": "`a/gone.md`\n" };
  const says = /Questions do not make it fail; with --strict they do\./;
  test("it says that questions do not fail", () => assert.match(cli(asks).out, says));
  test("not with --strict, nor when there are problems or no questions", () => {
    assert.doesNotMatch(cli(asks, "--strict").out, says);
    assert.doesNotMatch(cli({ ...asks, "CLAUDE.md": "`a/gone.md` [x](a/no.md)\n" }).out, says);
    assert.doesNotMatch(cli(files).out, says);
  });
});

function changed(before, after, ...args) {
  // A list of names: what is not there any more was removed by the change.
  const root = makeRepo(after);
  try {
    let out = "";
    const names = Object.keys(before).filter((f) => !(f in after)).join("\n");
    const code = run(["check", "--changed", "-", "--json", ...args], { cwd: root, env: {}, isTTY: false, stdin: () => `${names}\n`, stdout: (s) => (out += s), stderr: () => {} });
    return { code, ...JSON.parse(out) };
  } finally {
    removeRepo(root);
  }
}

// What an independent reviewer broke, 2027-01-01.
describe("the review", () => {
  test("…/guide.md is not the one of the root", () => {
    const after = { "CLAUDE.md": "Each folder has `…/guide.md`.\n", "docs/guide.md": "" };
    assert.equal(changed({ ...after, "guide.md": "" }, after).code, 0);
  });
  test("…/x does not hide the same path written whole", () => {
    assert.deepEqual(checked({ "src/b.ts": "", "CLAUDE.md": "Read `…/src/a.ts` and `src/a.ts`.\n" }).asked, ["missing-path src/a.ts"]);
    assert.deepEqual(checked({ "docs/specs/README.md": "", "CLAUDE.md": "Do not edit `.../docs/specs/`.\n\nThe specs are in `docs/specs/`.\n" }).asked, ["empty-spec-folder docs/specs"]);
  });
  for (const text of ["Press `Choose meal-plans`.", "Press `Open pre-tickets`.", "Each package keeps its own in `…/specs/`."])
    test(`nothing is asked: ${text}`, () => assert.deepEqual(checked({ "src/a.ts": "", "CLAUDE.md": `${text}\n` }).asked, []));
  test('"for example from" is an example', () => assert.deepEqual(checked({ "src/a.ts": "", "CLAUDE.md": "Use relative imports, for example from `src/thing.ts`.\n" }).left, ["later-path src/thing.ts"]));
  test("generated from the file, and from two", () => {
    assert.deepEqual(checked({ "src/a.ts": "", "CLAUDE.md": "It is generated from the file `src/gone.ts`.\n" }).asked, ["missing-path src/gone.ts"]);
    assert.deepEqual(checked({ "src/a.ts": "", "CLAUDE.md": "It is generated from `src/one.ts` and `src/two.ts`.\n" }).asked, ["missing-path src/one.ts", "missing-path src/two.ts"]);
  });
  test("a source that the change removed is a line to read again, as in 0.5.0", () => {
    const after = { "CLAUDE.md": "Generated from `src/old.ts`.\n", "src/a.ts": "" };
    const out = changed({ ...after, "src/old.ts": "" }, after);
    assert.deepEqual([out.code, out.review.map((i) => i.code)], [0, ["names-removed-file"]]);
  });
  test("--all has every line", () => {
    const files = { "a/x.md": "", "CLAUDE.md": "Never use `a/n.md`.\n\nNever use `a/n.md`.\n" };
    const [{ examples }] = JSON.parse(cli(files, "--json", "--all").out).notChecked.filter((i) => i.code === "negated-line");
    assert.deepEqual(examples, [{ file: "CLAUDE.md", line: 1, value: "a/n.md", also: [{ file: "CLAUDE.md", line: 3 }] }]);
  });
  test("--all with --changed has what was found", () => {
    const after = { "CLAUDE.md": "`docs/a.md`\n", "docs/a.md": "" };
    assert.deepEqual(changed({ ...after, "b.md": "" }, after, "--all").found.map((i) => i.value), ["docs/a.md"]);
  });
  test("python_gen.py is not Python", () => {
    const files = { "examples/x/.git/HEAD": "x", "CLAUDE.md": "`tools/bin/python_gen.py`\n" };
    for (const d of ["examples/x", "p", "q"]) files[`${d}/tools/bin/python_gen.py`] = "";
    assert.deepEqual(checked(files).left, ["partial-path tools/bin/python_gen.py"]);
  });
  for (const out of ["/Users/me/Work final", "/Volumes/D/Work final/plan"]) test(`${out} is outside`, () => assert.deepEqual(checked({ "CLAUDE.md": `\`${out}\`\n` }).left, [`outside-path ${out}`]));
  test("over the limit of words, it does not say that it does not fail", () => assert.doesNotMatch(cli({ "a/x.md": "", "CLAUDE.md": "`a/gone.md` b c\n" }, "--max-words", "1").out, /Questions do not/));
  test("the same name on thousands of lines is looked for once", () => {
    // How much the lines add, in a repository where that many folders have the name.
    const added = (folders) => {
      const said = (n) => [...Array(n).keys()].map(() => "`…/x.md` `Work plan` `y.md`").join("\n");
      const files = { "CLAUDE.md": said(1) };
      for (let i = 0; i < folders; i++) Object.assign(files, { [`a${i}/x.md`]: "", [`a${i}/Work plan/y.md`]: "" });
      const root = makeRepo(files);
      const time = () => {
        const from = performance.now();
        inspect(root);
        return performance.now() - from;
      };
      try {
        time();
        const once = time();
        fs.writeFileSync(path.join(root, "CLAUDE.md"), said(4000));
        return time() - once;
      } finally {
        removeRepo(root);
      }
    };
    // It is compared with the same machine, and not with a number of seconds: some are ten times slower.
    const few = added(5);
    const many = added(1500);
    assert.ok(many < 4 * few + 300, `${Math.round(many)} ms with many folders, ${Math.round(few)} ms with few`);
  });
});
