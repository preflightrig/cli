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
  for (const text of ["GET /users/a", "a sentence", "x = a / b", "const a = b/c.js"])
    test(`"${text}" is not a path`, () => assert.deepEqual(of(`Then \`${text}\`.`).left, []));
});

describe("what was left out comes first", () => {
  test("when it is more than what was checked", () => {
    const { out } = cli({ "AGENTS.md": "`docs/a.md`\n\n`one/a.md`\n\n`two/b.md`\n", "docs/a.md": "a\n" });
    assert.match(out, /^Checked 1 of 3 paths\. 2 are left out, most of them because .+\. No problems/);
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
