// specs/0007-the-agent-can-trust-the-answer.md, part 3: commands it can settle.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "../src/checks.js";
import { readChanged } from "../src/changed.js";
import { mayBe, targetsOf } from "../src/make.js";
import { makeRepo, removeRepo } from "./helpers.js";

function look(files, changed) {
  const root = makeRepo(files);
  try {
    return inspect(root, changed ? readChanged(changed) : null);
  } finally {
    removeRepo(root);
  }
}
const brief = (items) => items.map((i) => `${i.code} ${i.value}`);
const seen = (i) => i.evidence.map((e) => `${e.file}:${e.value}`);
const pkg = (...names) => ({ scripts: Object.fromEntries(names.map((n) => [n, "x"])) });
/** What is said of one line of instructions: problems and questions, or else the reasons not to check. */
const says = (line, files) => {
  const r = look({ "AGENTS.md": `${line}\n`, ...files });
  const told = [...r.problems, ...r.questions].filter((i) => i.value);
  return told.length > 0 ? brief(told) : r.notChecked.filter((i) => i.value).map((i) => i.code);
};
const make = (line, Makefile, files = {}) => says(line, { Makefile, ...files });

describe("package scripts of any name", () => {
  for (const tool of ["npm", "pnpm"]) {
    test(`${tool} run with no such script is a problem`, () =>
      assert.deepEqual(says(`\`${tool} run generate\``, { "package.json": pkg("test") }), [`missing-script ${tool} run generate`]));
  }

  test("and it is counted when it is there", () => {
    const r = look({ "AGENTS.md": "`npm run dev`, `pnpm run build`\n", "package.json": pkg("dev", "build") });
    assert.equal(r.stated.scripts, 2);
    assert.deepEqual([r.problems, r.questions], [[], []]);
  });

  test("in another package it is a question", () =>
    assert.deepEqual(says("`npm run dev`", { "package.json": pkg("test"), "web/package.json": pkg("dev") }), ["script-in-other-package npm run dev"]));

  for (const cmd of ["pnpm generate", "yarn build", "yarn run build", "bun run build", "npm start", "npm run", "npm run build -w web", "npm run <name>", "npm run build --if-present", "npm run env", "npm run restart", "npm run start", "npm run script-name", "npm run your-script", "npm run foo", "npm run X", "npm run scripts live in package.json", "cd web && npm run dev"]) {
    test(`${cmd} is not a problem`, () => {
      const r = look({ "AGENTS.md": `\`${cmd}\`\n`, "package.json": pkg("test") });
      assert.deepEqual([r.problems, r.questions], [[], []]);
    });
  }

  test("a name that can only be a script is one, as before", () =>
    assert.deepEqual(says("`pnpm db:push`", { "package.json": pkg("test") }), ["missing-script pnpm db:push"]));

  test("a mark after the name, and a line that goes on", () => {
    const say = (line) => says(`\`\`\`\n${line}\n\`\`\``, { "package.json": pkg("dev") });
    assert.deepEqual(say("npm run dev: start the server"), []);
    assert.deepEqual(say("npm run dev."), []);
    assert.deepEqual(say("npm run gen \\\n  --prefix web"), ["other-command"]);
  });

  test("many commands and no package.json are one question", () => {
    const r = look({ "AGENTS.md": "`npm run dev`\n\n`npm run build`\n\n`npm test`\n" });
    assert.deepEqual(brief(r.questions), ["no-package-json npm run dev"]);
    assert.deepEqual(r.questions[0].also.map((a) => a.line), [3, 5]);
  });
});

describe("a project made from this one, or another", () => {
  for (const line of [
    "In a generated app, run `npm test`.",
    "New projects come with `npm run dev`.",
    "Users' projects run `npm run dev`.",
    "Inside the template, `npm run dev` starts it.",
    "## Commands of the scaffolded project\n\n```bash\nnpm run dev\n```",
    "In the generated project:\n\n```bash\nnpm run dev\n```",
    "The site takes those files when someone runs its `npm run sync`.",
    "The website is a sibling (`npm run dev` there).",
    "Run `npm run dev` in `other-site`.",
  ]) {
    test(line.replaceAll("\n", " "), () => assert.deepEqual(says(line, { "package.json": pkg("build") }), ["other-repository"]));
  }

  for (const line of [
    "This is a pnpm repo, so use `npm run gen`.",
    "After you add a new app to the monorepo, run `npm run gen`.",
    "When you add a new application feature, run `npm run gen`.",
    "Set the target project in `.env`, then `npm run gen`.",
    "In this template, run `npm run gen` before you commit.",
    "## Using this template\n\n`npm run gen`",
    "## Adding a new site\n\n`npm run gen`",
    "The host app listens on 3000.\n```bash\nnpm run gen\n```",
  ]) {
    test(`${line.replaceAll("\n", " ")} speaks of this one`, () => assert.deepEqual(says(line, { "package.json": pkg("build"), ".env": "x" }), ["missing-script npm run gen"]));
  }

  test("a folder that is here is not someone else's", () => {
    const line = "Run the frontend's `npm run gen`.";
    assert.deepEqual(says(line, { "package.json": pkg("x"), "frontend/package.json": pkg("y") }), ["missing-script npm run gen"]);
    assert.deepEqual(says(line, { "package.json": pkg("x"), "frontend/package.json": pkg("gen") }), ["other-folder"]);
    assert.deepEqual(says(line, { "package.json": pkg("x") }), ["other-repository"]);
  });

  test("nor is npm's placeholder a problem there", () =>
    assert.deepEqual(
      says("In a generated app, run `npm test`.", { "package.json": { scripts: { test: 'echo "Error: no test specified" && exit 1' } } }),
      ["other-repository"],
    ));

  test("a script that is here is still found", () =>
    assert.equal(look({ "AGENTS.md": "In a generated app, run `npm run dev`.\n", "package.json": pkg("dev") }).stated.scripts, 1));

  for (const line of ["In this project, run `npm run dev`.", "Before a new release, run `npm run dev`.", "The new types come from `npm run dev`."]) {
    test(`${line} speaks of this one`, () => assert.deepEqual(says(line, { "package.json": pkg("build") }), ["missing-script npm run dev"]));
  }
});

describe("make", () => {
  test("a target that is there is counted", () => {
    const r = look({ "AGENTS.md": "`make test`, `make lint build`\n", Makefile: ".PHONY: test lint\ntest lint: x\n\tgo test\nbuild::\n\tx\n" });
    assert.equal(r.stated.scripts, 3);
    assert.deepEqual([r.problems, r.questions], [[], []]);
  });

  test("one that is not is a question, with the closest", () => {
    const r = look({ "AGENTS.md": "`make tests`\n", Makefile: "test:\n\tx\nlint:\n\tx\n" });
    assert.deepEqual(brief(r.questions), ["missing-target make tests"]);
    assert.deepEqual(seen(r.questions[0]), ["Makefile:test"]);
  });

  test("no Makefile is one question for all the commands", () => {
    const r = look({ "AGENTS.md": "`make test`\n\n`make run`\n" });
    assert.deepEqual(brief(r.questions), ["no-makefile make test"]);
    assert.equal(r.questions[0].also.length, 1);
  });

  test("another folder that has it is the evidence", () =>
    assert.deepEqual(seen(look({ "AGENTS.md": "`make gen`\n", "api/Makefile": "gen:\n\tx\n" }).questions[0]), ["api/Makefile:gen"]));

  for (const name of ["GNUmakefile", "makefile", "Makefile"]) {
    test(`${name} is read`, () => assert.deepEqual(says("`make test`", { [name]: "test:\n\tx\n" }), []));
  }

  test("the nearest one, then the one of the root", () => {
    const files = { "AGENTS.md": "x", "a/AGENTS.md": "`make one`, `make two`, `make three`\n", "a/Makefile": "one:\n\tx\n", Makefile: "two:\n\tx\n" };
    const r = look(files);
    assert.equal(r.stated.scripts, 2);
    assert.deepEqual(brief(r.questions), ["missing-target make three"]);
  });

  test("included files, also from a variable with one value", () =>
    assert.deepEqual(
      make("`make a b c`", "DIR := mk\ninclude $(DIR)/a.mk mk/b.mk\n-include .env\n", { "mk/a.mk": "a:\n\tx\n", "mk/b.mk": "include mk/c.mk\nb:\n\tx\n", "mk/c.mk": "c:\n\tx\ninclude mk/b.mk\n" }),
      [],
    ));

  test("a variable with one value names targets", () =>
    assert.deepEqual(make("`make api web gone`", "APPS = api web\n$(APPS):\n\tx\n"), ["missing-target make api web gone"]));

  for (const [why, text] of [
    ["a pattern", "test-%:\n\tx\n"],
    ["a pattern for all", "%:\n\tx\n"],
    ["a variable from a command", "ALL := $(shell ls)\n$(ALL):\n\tx\n"],
    ["a variable with two values", "ifdef CI\nALL = a\nelse\nALL = b\nendif\n$(ALL):\n\tx\n"],
    ["a function", "$(addprefix test-,$(X)):\n\tx\n"],
    ["eval", "define rule\n$(1):\n\tx\nendef\n$(foreach a,$(X),$(eval $(call rule,$(a))))\n"],
    ["a call", "$(call rule,x)\n"],
    ["an include that is not known", "include $(X)/all.mk\n"],
    ["an include with a pattern", "include mk/*.mk\n"],
    ["an include that is not there", "include rules.mk\n"],
    ["an optional one with rules", "-include local.mk\n"],
  ]) {
    test(`${why} may make it`, () => assert.deepEqual(make("`make test-one`", text), ["make-rule"]));
  }

  for (const name of ["load-test", "load", "export", "export-data", "else-x", "ifdef-x", "endef-x", "define-x", "include-x"]) {
    test(`${name} is a name like any other`, () => assert.deepEqual(make(`\`make ${name}\``, `all:\n\tx\n${name}: ## help\n\tx\n`), []));
  }

  for (const [why, text, files] of [
    [".DEFAULT", ".DEFAULT:\n\tx\n"],
    ["a variable used through another", "X := aa\nALL = $(X)\nX := tt\n$(ALL):\n\tx\n"],
    ["an absolute include", "include /mk/a.mk\n", { "mk/a.mk": "tt:\n\tx\n" }],
    ["a source file", "all:\n", { "tt.c": "x" }],
    ["a file with that name", "all:\n", { "tt/a": "x" }],
  ]) {
    test(`${why} may make tt`, () => assert.deepEqual(make("`make tt`", text, files), ["make-rule"]));
  }

  test("./name is the same", () => assert.deepEqual(make("`make tt`", "./tt:\n\tx\n"), []));

  test("a pattern for other names does not", () =>
    assert.deepEqual(make("`make test`", "$(BIN)/%.o: %.c\n\tx\nbuild-%:\n\tx\n$(SRC:.c=.o): x\n"), ["missing-target make test"]));

  for (const [why, text] of [
    ["a variable", "test := a\ntest ?= b\nURL = http://test:80\n"],
    ["a recipe", "all:\n\ttest: x\n"],
    ["a comment", "# test: x\n"],
    ["a dependency", "all: test\n"],
    ["a definition", "define x\ntest:\nendef\n"],
    ["a definition in another", "define a\ndefine b\nendef\ntest:\nendef\n"],
    ["a variable for a target", "test: X=1\n"],
    ["a message", "$(info test: x)\n"],
  ]) {
    test(`${why} is not a target`, () => assert.deepEqual(make("`make test`", text), ["missing-target make test"]));
  }

  test("a list of targets in several lines", () => assert.deepEqual(make("`make b`", "a \\\n  b: x\n\ty\n"), []));

  test("a Makefile that something writes is not asked about", () => {
    assert.deepEqual(says("`make test`", { "CMakeLists.txt": "x" }), ["make-rule"]);
    assert.deepEqual(says("`make test`", { "configure.ac": "x" }), ["make-rule"]);
  });

  for (const [cmd, reason] of [
    ["make -C api test", "tool-command"],
    ["make --directory=api test", "tool-command"],
    ["make -f other.mk test", "tool-command"],
    ["make -sC api test", "tool-command"],
    ["make", "other-command"],
    ["make -j4", "tool-command"],
    ["make <target>", "command-pattern"],
    ["make TARGET", "command-pattern"],
    ["make sure it works", "other-command"],
    ["make small commits", "other-command"],
    ["make tests pass", "other-command"],
    ["make app.o", "make-rule"],
    ["cd api && make test", "other-folder"],
  ]) {
    test(`${cmd}: ${reason}`, () => assert.deepEqual(make(`\`${cmd}\``, "all:\n\tx\n"), [reason]));
  }

  test("the words around it count, as in scripts", () => {
    assert.deepEqual(make("Never run `make deploy`.", "all:\n"), ["negated-line"]);
    assert.deepEqual(make("In a scaffolded project, `make deploy`.", "all:\n"), ["other-repository"]);
  });

  test("options, variables, comments and pipes are not targets", () => {
    for (const cmd of ["make -j 4 test", "make test ARGS=\"-k a b\"", "make V=1 test", "make test   runs all", "make test | tee log", "make test 2>&1", "make test - all of them", "make test -- all", "make test\tall of them", "make test C=\"a b"]) {
      assert.deepEqual(targetsOf(cmd), { targets: ["test"], isElsewhere: false }, cmd);
    }
  });

  test("a quoted value is not cut", () =>
    assert.deepEqual(make('`make all CMD="cd app && npm run build; x"`', "all:\n\tx\n"), []));

  test("several targets that are not there are asked about", () =>
    assert.deepEqual(says("`make lint typecheck test`"), ["no-makefile make lint typecheck test"]));

  test("a folder is named as a whole word", () => {
    assert.deepEqual(says("`make apply`", { Makefile: "all:\n", "app/Makefile": "apply:\n" }), ["missing-target make apply"]);
    assert.deepEqual(says("`make apply` in `app/`", { Makefile: "all:\n", "app/Makefile": "apply:\n" }), ["other-folder"]);
  });

  test("a glob goes through the name once", () => {
    for (const [glob, name, is] of [["*", "a", true], ["a*", "ab", true], ["a*a", "a", false], ["a*b*c", "axxbc", true], ["a*b*c", "acb", false], ["a", "ab", false]]) {
      assert.equal(mayBe(glob, name), is, `${glob} ${name}`);
    }
  });

  test("a hostile Makefile does not take long", () => {
    const n = 100_000;
    for (const text of ["$(".repeat(n), `${"$(a".repeat(n)}${")".repeat(n)}:`, `A=${"x".repeat(9000)}\n${"$(A):\n".repeat(n / 2)}`, "%a ".repeat(n) + ":", `a${"\\\n".repeat(n)}:`, `${"a ".repeat(n)}`, "-".repeat(4 * n), `${"#".repeat(4 * n)}\u2028x\n`, `${"\\#".repeat(2 * n)}\rx`]) {
      const start = Date.now();
      make("`make test`\n\n`make " + "a".repeat(9000) + "`\n\n`make a" + " ".repeat(9000) + "-`", text);
      assert.ok(Date.now() - start < 3000, text.slice(0, 20));
    }
  });
});

describe("make, with --changed", () => {
  const files = { "AGENTS.md": "`make old`\n\n`make test`\n", Makefile: "test:\n\ty\n" };
  const diff = (before) =>
    `diff --git a/Makefile b/Makefile\n--- a/Makefile\n+++ b/Makefile\n@@ -1,${before.length + 2} +1,2 @@\n${before.map((l) => `-${l}\n`).join("")} test:\n \ty\n`;

  test("a target that the change removed is asked about", () => {
    const r = look(files, diff(["old:", "\tx"]));
    assert.deepEqual(brief(r.questions), ["missing-target make old"]);
    assert.deepEqual(r.alreadyThere, []);
  });

  test("one that was not there before is old", () => {
    const r = look(files, diff(["other:", "\tx"]));
    assert.deepEqual(r.questions, []);
    assert.deepEqual(brief(r.alreadyThere), ["missing-target make old"]);
  });

  test("a list of names is enough to ask", () => {
    assert.deepEqual(brief(look(files, "Makefile\n").questions), ["missing-target make old"]);
    assert.deepEqual(look(files, "src/a.js\n").questions, []);
  });

  test("the whole Makefile is gone", () => {
    const r = look({ "AGENTS.md": "`make old`\n" }, "diff --git a/Makefile b/Makefile\ndeleted file mode 100644\n--- a/Makefile\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-old:\n-\tx\n");
    assert.deepEqual(brief(r.questions), ["no-makefile make old"]);
  });

  test("an included file changed", () => {
    const r = look({ "AGENTS.md": "`make old`\n", Makefile: "include a.mk\n", "a.mk": "new:\n" }, "diff --git a/a.mk b/a.mk\n--- a/a.mk\n+++ b/a.mk\n@@ -1 +1 @@\n-old:\n+new:\n");
    assert.deepEqual(brief(r.questions), ["missing-target make old"]);
  });
});
