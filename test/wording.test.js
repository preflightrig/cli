// specs/0004-check-for-agents.md, part 3: what the words around a path say.
// Every case came out of a repository where the tool asked a question that was
// not worth asking. The texts are made up; the shapes are real.
import { describe, test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inspect } from "../src/checks.js";

const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function repo(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "preflightrig-"));
  made.push(root);
  const all = { "src/index.js": "", "docs/guide.md": "", "data/readme.txt": "", ...files };
  for (const [rel, text] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}
const asked = (text, files = {}) => {
  const { problems, questions } = inspect(repo({ "AGENTS.md": text, ...files }));
  return [...problems, ...questions].map((q) => q.value);
};
const silent = (name, text, files) => test(name, () => assert.deepEqual(asked(text, files), []));
const asks = (name, text, value, files) => test(name, () => assert.deepEqual(asked(text, files), [value]));

describe("a folder whose contents git ignores", () => {
  silent("is not expected to be there", "The cache is `data/cache/`.", { ".gitignore": "data/cache/*\n" });
  silent("also with ** and an exception", "The cache is `data/cache/`.", { ".gitignore": "data/cache/**\n!data/cache/.keep\n" });
  asks("one with only some files ignored is", "The cache is `data/cache/`.", "data/cache", { ".gitignore": "data/cache/*.tmp\n" });
});

describe("folders that are made when something runs", () => {
  silent("a bind mount in a table", "| Service | Data |\n|---|---|\n| Search | `data/search/` (bind) |");
  silent("a bind mount in a sentence", "The bind mount is `data/search/`.");
  asks("a file is asked about all the same", "The bind mount is set in `data/compose.yml`.", "data/compose.yml");
});

describe("files of another repository", () => {
  silent("the line names the repository in words", "Page tests in the marketing repo use the helper in `src/open.mjs`.");
  silent("the name comes after the path", "The guide is `docs/BRAND.md` in `acme-website`.");
  silent("there", "The logo is in `acme-website`; how to change it is `docs/LOGO.md` there.");
  asks("this repository is not another", "Page tests in this repo use the helper in `src/open.mjs`.", "src/open.mjs");
  asks("nor is the whole repository", "Used in the whole repo: `src/open.mjs`.", "src/open.mjs");
  asks("nor is a folder that is here", "The guide is `docs/BRAND.md` in `docs`.", "docs/BRAND.md");
});

describe("lines that forbid the file", () => {
  silent("do not create", "Treat `docs/OLD.md` as legacy: read it, but do not create new ones.");
  silent("in Korean", "- `docs/AGENTS.md`를 추가하지 않는다.");
  silent("in Chinese", "- 不要创建 `docs/AGENTS.md`。");
  silent("in Japanese", "- `docs/AGENTS.md` を追加しない。");
  silent("in German", "- Lege `docs/AGENTS.md` nicht an.");
  silent("in Spanish", "- No crees `docs/AGENTS.md`.");
  asks("another sentence does not count", "- 主文档是 `docs/MAIN.md`。不要删除测试。", "docs/MAIN.md");
});

describe("files and folders that come later", () => {
  silent("in Chinese", "- 报告保存到 `docs/report.md`。");
  silent("in German", "- Speichere nur `docs/report.md`.");
  silent("in Spanish", "- Guarda el informe en `docs/report.md`.");
  silent("a folder where new things go", "A choice that is not obvious gets a record in `docs/choices/`.");
  silent("a document that says it is a plan", "The rest of this file is the planned layout.\n\n`src/update/` does the download.");
  asks("a file is not where new things go", "A new helper goes through `src/helper.js`.", "src/helper.js");
});

describe("one of several places", () => {
  silent("or after the path", "The unit suites are in `src/unit/` or next to the code.");
  silent("or before the path", "Look in `src/index.js` or `src/main.js`.");
  silent("if there is one", "- `docs/plan.md` — the current design, if a plan\n  is in progress.");
  asks("and is not or", "Look in `src/index.js` and `src/main.js`.", "src/main.js");
});

describe("names that stand for others", () => {
  silent("my_ and your_", "**File: `src/my_tool.go`** and `src/your-page.ts`");
  silent("the number of a numbered document", "Screens follow `docs/02`.", { "docs/02-use-cases.md": "" });
  silent("SKILL.md is a kind of file", "It writes a `SKILL.md`. Each skill is a `SKILL.md`.");
  asks("a number that no document has", "Screens follow `docs/03`.", "docs/03", { "docs/02-use-cases.md": "" });
});

describe("a block after another that changed folder", () => {
  const pkg = { "web/package.json": '{"scripts":{"test":"x","test:e2e":"x"}}' };
  silent("in the same section", "## Checks\n\n```bash\ncd web\npnpm test\n```\n\nAlso:\n\n```bash\npnpm test:e2e\n```\n", pkg);
  const other = { ...pkg, "package.json": "{}", "docs/AGENTS.md": "" };
  asks("not in another section", "x", "pnpm test:e2e", { ...other, "docs/AGENTS.md": "```bash\ncd web\npnpm test\n```\n\n## End to end\n\n```bash\npnpm test:e2e\n```\n" });
  asks("cloning and entering is staying at the root", "x", "pnpm test:e2e", { ...other, "docs/AGENTS.md": "```bash\ngit clone u\ncd app\n```\n\n```bash\npnpm test:e2e\n```\n" });
});

describe("mistakes it must keep asking about", () => {
  asks("a file that moved", "Use SQLite through `src/support/db.js`.", "src/support/db.js", { "src/auth/support/db.js": "" });
  asks("a table of the parts", "| **Providers** | `src/providers/` | One interface for all |", "src/providers");
  asks("an utility", "- Scrollbar detection utility in `src/scrollbar.ts`", "src/scrollbar.ts");
  asks("a Chinese list", "- 代理：`src/proxy.js`", "src/proxy.js");
});

describe("a file that this change removed", () => {
  const review = (text) => {
    const changed = { files: new Set(["src/old.js"]), folders: new Set(), endings: new Map([["old.js", "src/old.js"]]) };
    const r = inspect(repo({ "AGENTS.md": text }), changed);
    return [r.problems, r.review].map((items) => items.map((i) => `${i.code} ${i.line}`));
  };
  test("is a problem", () => assert.deepEqual(review("The entry is `src/old.js`."), [["removed-path 1"], []]));
  for (const text of ["Look in `src/old.js` or in the docs.", "The build creates `src/old.js`.", "Unlike the site repo, `src/old.js` starts here."]) {
    test(`needs a reader when the words leave a doubt: ${text}`, () => assert.deepEqual(review(text), [[], ["names-removed-file 1"]]));
  }
});

// Found by the first exam of 0.4.0: 40 repositories nobody had seen.
describe("what the exam of 0.4.0 got wrong", () => {
  silent("a file of another branch", "Read these from the branch `develop`: `docs/backlog.md`.");
  silent("a file of another branch, said after", "The detail (`docs/backlog.md`,\n`docs/oas3.yaml`) is read on the `develop` branch.");
  silent("the text of a link to another site", "See [`docs/logging.md`](https://github.com/acme/other/blob/main/docs/logging.md).");
  silent("the repository comes after the path", "Canonical text: `docs/quality.md` in the acme-workspace repo.");
  silent("a plan, said after", "The later implementation at `src/graph/` is a\nroadmap item, not a current runtime.");
  silent("foo stands for a name", "Tests mirror the source: `src/foo.py` has `docs/test_foo.py`.");
  silent("a date or a version to fill in", "Migrations: `docs/YYYYMMDD_name.sql`, notes: `docs/vX.Y.Z.md`.");
  silent("once it exists", "Loaded in order: `src/a.js` (once it exists).");
  silent("if it exists", "If `docs/wiki/index.md` exists, read it first.");
  silent("a folder to ignore", "Ignore the nested folder `src/src/`.");
  silent("a name in the code", "A test starts `src/core.Server`, never a real one.");
  silent("one letter for a part", "It calls `src/R/issues/N/comments`.");
  silent("settings of one person", "It reads `src/settings.local.json`.");
  asks("a rule for agents, though there is no .claude/", "See `.claude/rules/web.md`.", ".claude/rules/web.md");
  asks("a workflow, though there is no .github/", "CI is `.github/workflows/ci.yml`.", ".github/workflows/ci.yml");
  silent("the folder of agents of each person", "Yours are in `~/.claude/rules/web.md`, and `.claude/settings.json` is made by the tool.");
  asks("a name that only contains bar", "The form is `src/filter-bar.php`.", "src/filter-bar.php");
  asks("ignore, about something else", "Ignore the old rules, and read `src/main.js`.", "src/main.js");
  asks("this branch is this one", "On this branch the entry is `src/main.js`.", "src/main.js");
  asks("a link to a file here", "See [`src/main.js`](src/index.js).", "src/main.js");
  asks("a word that is not a plan", "The roadmap is in `docs/PLAN.md`.", "docs/PLAN.md");

  const web = { "web/package.json": '{"scripts":{"dev":"x"}}', "web/Makefile": "up:\n\tx\n" };
  silent("a script or target that only another folder has", "Use `npm run dev`, and `make up`.", web);
  test("and it is said, with the place", () => {
    const { notChecked } = inspect(repo({ "AGENTS.md": "Use `npm run dev`.", ...web }));
    const [i] = notChecked.filter((n) => n.code === "runs-elsewhere");
    assert.deepEqual([i.value, i.evidence[0].file], ["npm run dev", "web/package.json"]);
  });
  test("it is asked when the change is about scripts", () => {
    const { questions } = inspect(repo({ "AGENTS.md": "Use `npm run dev`.", "package.json": "{}", ...web }), { files: new Set(["package.json"]), folders: new Set(), endings: new Map() });
    assert.deepEqual(questions.map((q) => q.code), ["script-in-other-package"]);
  });
  asks("not when no folder has it", "Use `npm run gone`.", "npm run gone", web);
});
