// specs/0013-look-first-and-say-it-all.md
import { describe, test } from "node:test";
import assert from "node:assert/strict";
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
