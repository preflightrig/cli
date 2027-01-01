// specs/0012-any-project-not-only-code.md: an invented project with the shape of a real one that is not code.
// The root ignores everything but a few files, the scripts live in a second repository, names have spaces and accents.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "../src/checks.js";
import { run } from "../src/cli.js";
import { link, makeRepo, removeRepo } from "./helpers.js";

const PLAN = "3 Reparación del faro/00 Plan";
const SCRIPTS = "3 Reparación del faro/90 Cálculos y guiones/guiones";
const project = (instructions, more = {}) => ({
  ".gitignore": "/*\n!/.gitignore\n!/CLAUDE.md\n!/.claude/\n",
  "CLAUDE.md": instructions,
  [`${PLAN}/Plan de obra.md`]: "plan\n",
  [`${SCRIPTS}/.git/HEAD`]: "ref: refs/heads/main\n",
  [`${SCRIPTS}/.gitignore`]: ".venv/\n",
  [`${SCRIPTS}/medir_lente.py`]: "x = 1\n",
  [`${SCRIPTS}/calculo/escalera.py`]: "x = 1\n",
  [`${SCRIPTS}/.venv/lib/python3.12/site-packages/otra/instalado.py`]: "x = 1\n",
  ...more,
});

function checked(files) {
  const root = makeRepo(files);
  try {
    const { verified, foundElsewhere, problems, questions, notChecked } = inspect(root);
    return {
      found: verified.paths,
      elsewhere: foundElsewhere.map((i) => i.evidence[0].file),
      asked: [...problems, ...questions].map((i) => i.value),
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

describe("a project that is not a code repository", () => {
  test("a path that exists is found, although git ignores it", () => assert.equal(checked(project(`[plan](<${PLAN}/Plan de obra.md>)\n`)).found, 1));

  test("ignoring everything does not hide what is gone", () => assert.deepEqual(checked(project("Use `calculo/borrado.py`.\n")).asked, ["calculo/borrado.py"]));

  test("a path with spaces that is gone is not lost", () => assert.deepEqual(checked(project(`Read \`${PLAN}/Perdido.md\`.\n`)).asked, [`${PLAN}/Perdido.md`]));

  test("a name, or the end of a path, that only one file has is found, and it says where", () =>
    assert.deepEqual(checked(project("Run `medir_lente.py` and `calculo/escalera.py`.\n")).elsewhere, [`${SCRIPTS}/medir_lente.py`, `${SCRIPTS}/calculo/escalera.py`]));

  test("a path written short is found", () => assert.deepEqual(checked(project("Read `3 Reparación…/00 Plan/Plan de obra.md`.\n")).elsewhere, [`${PLAN}/Plan de obra.md`]));

  test("what a package brought is not found", () => {
    const { found, elsewhere } = checked(project("Run `instalado.py`.\n"));
    assert.deepEqual([found, elsewhere], [0, []]);
  });

  test("the file that Python runs has to be there", () => assert.deepEqual(checked(project("```bash\n.venv/bin/python perdido.py\n```\n")).asked, ["perdido.py"]));

  test("a skill is read", () => assert.deepEqual(checked(project("Hola.\n", { ".claude/skills/cerrar/SKILL.md": "Run `calculo/perdido.py`.\n" })).asked, ["calculo/perdido.py"]));

  test("the four that are gone are asked about, and nothing else", () => {
    const { asked } = checked(
      project(
        `\`borrado_hace_meses.py\`, \`${PLAN}/Perdido.md\`, \`3 Reparación…/00 Plan/Otro perdido.md\` and [this](<${PLAN}/Enlace perdido.md>).\n` +
          "Also `medir_lente.py` and `resumen.py`.\n",
        { [`${SCRIPTS}/fase1/resumen.py`]: "", [`${SCRIPTS}/fase2/resumen.py`]: "" },
      ),
    );
    assert.deepEqual(asked.sort(), [`${PLAN}/Enlace perdido.md`, `${PLAN}/Perdido.md`, "3 Reparación…/00 Plan/Otro perdido.md", "borrado_hace_meses.py"].sort());
  });

  test("a name that several files have is not asked about, and it says how many", () => {
    const files = project("Run `resumen.py`.\n", { [`${SCRIPTS}/fase1/resumen.py`]: "", [`${SCRIPTS}/fase2/resumen.py`]: "" });
    const { asked, left } = checked(files);
    assert.deepEqual([asked, left], [[], ["partial-path resumen.py"]]);
    const { out } = cli(files, "--json");
    assert.equal(JSON.parse(out).notChecked.find((n) => n.code === "partial-path").examples[0].places, 2);
  });

  test("the repository inside says what it ignores", () => {
    const files = project("See `salida/total.csv`.\n", { [`${SCRIPTS}/.gitignore`]: ".venv/\nsalida/\n", [`${SCRIPTS}/salida/`]: "" });
    assert.deepEqual(checked(files).left, ["ignored-by-git salida/total.csv"]);
  });

  test("a folder that the root ignores by its name does not excuse what is not in the one inside", () => {
    const files = project("See `calculo/perdido.py`.\n", { ".gitignore": "/*\n!/CLAUDE.md\n!/3 Reparación del faro/\n/3 Reparación del faro/*\n" });
    assert.deepEqual(checked(files).asked, ["calculo/perdido.py"]);
  });

  test("a rule that names it still excuses a path", () => {
    const files = project("See `notas/mias.md`.\n", { ".gitignore": "/*\n!/CLAUDE.md\nnotas/\n" });
    assert.deepEqual(checked(files).left, ["ignored-by-git notas/mias.md"]);
  });

  test("the same name written with other bytes is found", () => {
    const files = project("Run `medición.py` and `cálculo final.py`.\n".normalize("NFD"), { [`${SCRIPTS}/medición.py`]: "", [`${SCRIPTS}/cálculo final.py`]: "" });
    assert.equal(checked(files).elsewhere.length, 2);
  });
});

describe("text with spaces in code marks", () => {
  const files = { "docs/a.md": "a\n", "docs/my plan.md": "b\n", "bin/tool": "x\n" };
  const of = (text) => checked({ ...files, "AGENTS.md": `${text}\n` });

  test("a path is found", () => assert.equal(of("Read `docs/my plan.md`.").found, 1));
  test("one that is gone is asked about", () => assert.deepEqual(of("Read `docs/my old plan.md`.").asked, ["docs/my old plan.md"]));
  for (const text of ["docs/a.md docs/b.md", "docs/a.md and docs/b.md", "bin/tool docs/b.md", "bin/tool --out docs/b.md", "git add docs/b.md", "docs/ lib/b.md"])
    test(`"${text}" is not asked about, and is counted`, () => {
      const { asked, left } = of(`Then \`${text}\`.`);
      assert.deepEqual([asked, left.length], [[], 1]);
    });
  for (const text of ["GET /users/a", "a sentence", "x = a / b"])
    test(`"${text}" is not a path`, () => assert.deepEqual(of(`Then \`${text}\`.`).left, []));
});

describe("what was left out comes first", () => {
  test("when it is more than what was checked", () => {
    const { out } = cli({ "AGENTS.md": "`docs/a.md`\n\n`one/a.md`\n\n`two/b.md`\n", "docs/a.md": "a\n" });
    assert.match(out, /^Checked 1 of 3 paths\. 2 are left out\. The most common reason: .+\. No problems/);
  });
  test("and not when it is less", () => {
    const { out } = cli({ "AGENTS.md": "`docs/a.md`\n\n`one/a.md`\n", "docs/a.md": "a\n" });
    assert.match(out, /^No problems/);
  });
});

describe("a copy of this repository", () => {
  test("a work copy of git does not hide what is gone", () => {
    const { asked, elsewhere } = checked({ "AGENTS.md": "Read `docs/old.md`.\n", "docs/a.md": "a\n", ".trees/x/.git": "gitdir: /w/.git/worktrees/x\n", ".trees/x/docs/old.md": "old\n" });
    assert.deepEqual([asked, elsewhere], [["docs/old.md"], []]);
  });
});

describe("what is always loaded", () => {
  const files = { "CLAUDE.md": "one two three\n@more.md\n", "more.md": "four five\n", ".claude/rules/a.md": "six\n", ".claude/rules/b.md": "---\npaths: src/**\n---\nseven\n", "AGENTS.md": "not loaded when there is a CLAUDE.md\n" };

  test("it counts the words and names the files", () => {
    const { loaded } = JSON.parse(cli(files, "--json").out);
    assert.deepEqual(loaded, { words: 7, files: [{ file: "CLAUDE.md", words: 4 }, { file: "more.md", words: 2 }, { file: ".claude/rules/a.md", words: 1 }] });
    assert.match(cli(files).out, /Claude Code always loads 7 words: CLAUDE\.md 4, more\.md 2, \.claude\/rules\/a\.md 1\./);
  });
  test("AGENTS.md counts when there is no CLAUDE.md", () => assert.equal(JSON.parse(cli({ "AGENTS.md": "one two\n" }, "--json").out).loaded.words, 2));
  test("a limit that is passed fails, and one that is not does not", () => {
    assert.equal(cli(files, "--max-words", "6").code, 1);
    assert.match(cli(files, "--max-words", "6").out, /over the limit of 6/);
    assert.equal(cli(files, "--max-words", "7").code, 0);
  });
  test("a limit has to be a number", () => {
    for (const wrong of [["--max-words"], ["--max-words", "many"], ["--max-words", "-1"]]) assert.equal(cli(files, ...wrong).code, 2);
  });
});

describe("skills", () => {
  const skill = "Read `src/gone.js`.\n";
  test("one that was installed is not read: nobody here can correct it", () => {
    const base = { "CLAUDE.md": "Hola.\n", "src/a.js": "" };
    const listed = { ...base, ".claude/skills/a/SKILL.md": skill, "skills-lock.json": { version: 1, skills: { a: { source: "x/y" } } } };
    const linked = { ...base, ".agents/skills/a/SKILL.md": skill, ".claude/skills/a": link("../../.agents/skills/a") };
    for (const files of [listed, linked]) assert.deepEqual(checked(files).asked, []);
    assert.deepEqual(checked({ ...listed, "skills-lock.json": "{" }).asked, ["src/gone.js"]);
  });
  test("what it took from another project is not looked for here", () => {
    const files = { "CLAUDE.md": "Hola.\n", "scripts/a.sh": "", "skills/a.md": "" };
    for (const text of ["`skills/grill/x.md`, MIT, © 2026 Somebody.", "The upstream `scripts/loop.sh` is not here.", "Run `scripts/b.sh` (run from the vault root).", "See `COMPANION.md`."])
      assert.deepEqual(checked({ ...files, ".claude/skills/a/SKILL.md": `${text}\n` }).asked, [], text);
    assert.deepEqual(checked({ ...files, ".claude/skills/a/SKILL.md": "Run `scripts/b.sh` from the repo root.\n" }).asked, ["scripts/b.sh"]);
  });

  test("a path may start in the folder of the skill", () => {
    const { found, left } = checked({ "CLAUDE.md": "Hola.\n", ".claude/skills/a/SKILL.md": "Read `references/x.md`.\n", ".claude/skills/a/references/x.md": "x\n" });
    assert.deepEqual([found, left], [1, []]);
  });
});

// What an independent reviewer broke, 2026-12-31.
describe("words that excuse do not hide a mistake", () => {
  const files = { "package.json": { scripts: { a: "x" } }, "src/a.js": "" };
  for (const text of ["Before syncing with upstream, run `npm run gone`.", "Run `npm run gone` from the workspace root."])
    test(text, () => assert.deepEqual(checked({ ...files, "AGENTS.md": `${text}\n` }).asked, ["npm run gone"]));
  test("the upstream service", () => assert.deepEqual(checked({ ...files, "AGENTS.md": "It forwards to the upstream service in `src/gone.js`.\n" }).asked, ["src/gone.js"]));
});

describe("a repository inside a code repository", () => {
  test("its .gitignore does not excuse a path of the one outside", () => {
    const files = { "AGENTS.md": "See `src/config/gone.json`.\n", "src/a.js": "", "tools/o/.git/HEAD": "x", "tools/o/.gitignore": "*.json\n" };
    assert.deepEqual(checked(files).asked, ["src/config/gone.json"]);
  });
  test("its folders are not those of the one outside", () => {
    const files = { "AGENTS.md": "See `api/users.json`.\n", "vendor/x/.git/HEAD": "x", "vendor/x/api/a.js": "" };
    assert.deepEqual(checked(files).asked, []);
  });
  test("a place in it is not the only one when another folder ends like it", () => {
    const files = { "AGENTS.md": "See `src/a.py`.\n", "in/.git/HEAD": "x", "in/src/a.py": "", "x/src/a.py": "" };
    assert.deepEqual([checked(files).elsewhere, checked(files).left], [[], ["partial-path src/a.py"]]);
  });
});

describe("two things in one span are not a path", () => {
  const files = { "src/lib/x.ts": "", "src/index.ts": "", "docs/api/a.md": "" };
  for (const text of ["src/lib → src/index.ts", "src/lib and src/index.ts", "docs/api vs src/index.ts", "src/lib imports src/index.ts", "src/other and src/index.ts"])
    test(text, () => assert.deepEqual(checked({ ...files, "AGENTS.md": `\`${text}\`\n` }).asked, []));
});

describe("a .gitignore for everything", () => {
  const of = (ignore, text = "See `secrets.json`.\n") => checked({ ".gitignore": ignore, "AGENTS.md": text });
  test("a rule before it that names the path still counts", () => assert.deepEqual(of("secrets.json\n*\n!AGENTS.md\n").asked, []));
  test("one that keeps every folder and some kinds of file says why the others are not here", () => assert.deepEqual(of("*\n!*/\n!*.go\n!*.md\n").asked, []));
  for (const all of ["*", "/*", "**", "**/*", "/**"]) test(`"${all}" is everything`, () => assert.deepEqual(of(`${all}\n!AGENTS.md\n`).asked, ["secrets.json"]));
});

describe("found in another folder", () => {
  const files = { "AGENTS.md": "See `src/config/gone.js`.\n", "lib/a.js": "" };
  test("a build does not count", () => {
    const { elsewhere, left } = checked({ ...files, ".gitignore": "dist/\n", "dist/src/config/gone.js": "" });
    assert.deepEqual([elsewhere, left], [[], ["partial-path src/config/gone.js"]]);
  });
  test("when the root ignores everything, its rules do not say what is a build", () => {
    const files = project("See `Plano 1.pdf` and `medir_lente.py`.\n", { ".gitignore": "/*\n!/CLAUDE.md\n!/3 Reparación del faro/\n/3 Reparación del faro/*\n", [`${PLAN}/Plano 1.pdf`]: "" });
    assert.deepEqual(checked(files).elsewhere, [`${PLAN}/Plano 1.pdf`, `${SCRIPTS}/medir_lente.py`]);
  });

  test("an example does not count", () => assert.deepEqual(checked({ ...files, "examples/demo/src/config/gone.js": "" }).elsewhere, []));
});

describe("skills, with care", () => {
  const base = { "CLAUDE.md": "Hola.\n", "package.json": { scripts: { a: "x" } } };
  const skill = "```bash\nnpm run dev\n```\n";
  test("a command that is not here may be of another project", () => {
    const { asked, left } = checked({ ...base, ".claude/skills/a/SKILL.md": skill });
    assert.deepEqual([asked, left], [[], ["skill-command npm run dev"]]);
  });
  test("one that git ignores belongs to one person", () => assert.deepEqual(checked({ ...base, ".gitignore": ".claude/\n", ".claude/skills/a/SKILL.md": "[x](gone.md)\n" }).asked, []));
});

describe("the words, as Claude Code loads them", () => {
  const words = (files, ...args) => JSON.parse(cli(files, "--json", ...args).out).loaded;
  test("rules in a folder that is a link", () => assert.equal(words({ "CLAUDE.md": "a\n", "shared/x.md": "b c\n", ".claude/rules/shared": link("../../shared") }).words, 3));
  test(".claude/AGENTS.md without a CLAUDE.md", () => assert.equal(words({ ".claude/AGENTS.md": "a b\n" }).words, 2));
  test("an empty CLAUDE.md is a CLAUDE.md", () => assert.equal(words({ "CLAUDE.md": "", "AGENTS.md": "a b\n" }).words, 0));
  test("a file larger than what is checked", () => assert.equal(words({ "CLAUDE.md": "word ".repeat(200_000) }).words, 200_000));
  test("many rules", () => assert.equal(words(Object.fromEntries([...Array(300).keys()].map((n) => [`.claude/rules/${n}.md`, "a b\n"]))).words, 600));
  test("the limit is in the JSON", () => assert.equal(words({ "CLAUDE.md": "a b\n" }, "--max-words", "1").limit, 1));
});

test("what the words excuse is also left out", () => {
  const { out } = cli({ "AGENTS.md": "`docs/a.md`\n\nIt creates `docs/b.md`.\n\nIt creates `docs/c.md`.\n", "docs/a.md": "" }, "--json");
  assert.deepEqual(JSON.parse(out).paths, { checked: 1, leftOut: 2, reason: "later-path" });
});

for (const name of ["Obra #2/Plano 1.pdf", "Obra/Plano; v2.pdf", "Obra/Coste = 5.xlsx", "Obra/Foto!.pdf", "Obra/Plano  2.pdf", "IMG 1.jpg"])
  test(`"${name}" leaves a trace`, () => assert.equal(checked({ "AGENTS.md": `See \`${name}\`.\n` }).left.length, 1));

test("a name stored with other bytes is found at its place", () => {
  const files = { [`${"Cálculos".normalize("NFD")}/medición.md`.normalize("NFD")]: "x", "AGENTS.md": "[x](Cálculos/medición.md) `Cálculos/medición.md`\n".normalize("NFC") };
  const { found, asked } = checked(files);
  assert.deepEqual([found, asked], [1, []]);
});

test("a path written short whose file changed is read again", () => {
  const root = makeRepo({ "AGENTS.md": "See `docs…/plan.md`.\n", "docs of 2026/plan.md": "x" });
  try {
    let out = "";
    run(["check", "--changed", "-"], { cwd: root, env: {}, isTTY: false, stdin: () => "docs of 2026/plan.md\n", stdout: (s) => (out += s), stderr: () => {} });
    assert.match(out, /1 line to read again/);
  } finally {
    removeRepo(root);
  }
});

describe("hostile repositories do not take long", () => {
  const fast = (files) => {
    const from = performance.now();
    checked(files);
    const ms = performance.now() - from;
    assert.ok(ms < 8000, `${Math.round(ms)} ms`);
  };
  const many = (n, name) => Object.fromEntries([...Array(n).keys()].map((i) => [name(i), ""]));
  test("many short paths and many files", () => fast({ ...many(3000, (i) => `src/a${i}.ts`), "AGENTS.md": [...Array(300).keys()].map((i) => `\`src/a${i % 9}…\` \`s…/${i}.ts\``).join("\n") }));
  test("very long text with spaces", () => fast({ "src/a.js": "", "AGENTS.md": [...Array(50).keys()].map((i) => `\`src/${i} ${"a ".repeat(4500)}z.md\``).join("\n") }));
  test("many repositories inside", () => fast({ ...many(300, (i) => `n/${i}/.git/HEAD`), "AGENTS.md": [...Array(500).keys()].map((i) => `\`x/${i}.md\``).join("\n") }));
  test("many imports of nothing", () => fast({ "CLAUDE.md": "@i0.md\n", ...Object.fromEntries([...Array(4).keys()].map((i) => [`i${i}.md`, `@i${i + 1}.md\n${[...Array(20000).keys()].map((n) => `@q${i}_${n}`).join(" \n")}`])) }));
});

// The second round of the same review.
describe("the second review", () => {
  const code = { "src/a.ts": "", "package.json": { scripts: { a: "x" } } };
  const kinds = (files) => {
    const root = makeRepo(files);
    try {
      const { problems, questions } = inspect(root);
      return [problems.map((i) => i.value), questions.map((i) => i.value)];
    } finally {
      removeRepo(root);
    }
  };

  test("a link to what a .gitignore for everything may hide is a question, not a problem", () =>
    assert.deepEqual(kinds({ ".gitignore": "/*\n!/src/\n!/AGENTS.md\n", "src/a.ts": "", "AGENTS.md": "[setup](docs/setup.md)\n" }), [[], ["docs/setup.md"]]));

  test("the rules of a repository inside do not excuse a workflow or a document of the root", () =>
    assert.deepEqual(kinds({ ...code, "vendor/x/.git/HEAD": "x", "vendor/x/.gitignore": "*.md\n.github/\n", "AGENTS.md": "`.github/workflows/ci.yml` `ARCHITECTURE.md`\n" })[1].sort(), [".github/workflows/ci.yml", "ARCHITECTURE.md"]));

  test("many skills do not push out what the instructions import", () => {
    const skills = Object.fromEntries([...Array(200).keys()].map((i) => [`.claude/skills/s${i}/SKILL.md`, "x\n"]));
    assert.deepEqual(kinds({ ...code, ...skills, "CLAUDE.md": "@docs/rules.md\n", "docs/rules.md": "`npm run gone`\n" })[0], ["npm run gone"]);
  });

  test("a skill that the instructions import is part of them", () =>
    assert.deepEqual(kinds({ ...code, "AGENTS.md": "@.claude/skills/dev/SKILL.md\n", ".claude/skills/dev/SKILL.md": "`npm run gone`\n" })[0], ["npm run gone"]));

  test("a path written short, without spaces, is asked about when nothing is like it", () =>
    assert.deepEqual(kinds({ ...code, "AGENTS.md": "`src/Inpu….tsx`\n" })[1], ["src/Inpu….tsx"]));

  test("what follows # is not part of the name", () => assert.deepEqual(kinds({ ...code, "docs/a.md": "", "AGENTS.md": "`docs/gone.md # the guide.md`\n" })[1], ["docs/gone.md"]));

  test("rules behind a link inside another folder are counted", () => {
    const { out } = cli({ "CLAUDE.md": "a\n", "shared/x.md": "b c d\n", ".claude/rules/x/y": link("../../../shared") }, "--json");
    assert.equal(JSON.parse(out).loaded.words, 4);
  });

  test("lines of slashes and thousands of names with spaces do not take long", () => {
    const from = performance.now();
    checked({ "src/a.js": "", "AGENTS.md": [...Array(50).keys()].map(() => `\`${"/".repeat(9900)}\``).join("\n") });
    checked({ "src/a.js": "", "AGENTS.md": [...Array(4700).keys()].map((i) => `\`src/${i} ${"a ".repeat(22)}z.md\``).join("\n") });
    const ms = performance.now() - from;
    assert.ok(ms < 6000, `${Math.round(ms)} ms`);
  });
});
