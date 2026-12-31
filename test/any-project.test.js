// specs/0012-any-project-not-only-code.md: an invented project with the shape of a real one that is not code.
// The root ignores everything but a few files, the scripts live in a second repository, names have spaces and accents.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "../src/checks.js";
import { makeRepo, removeRepo } from "./helpers.js";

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
    const { verified, problems, questions } = inspect(root);
    return { found: verified.paths, asked: [...problems, ...questions].map((i) => i.value) };
  } finally {
    removeRepo(root);
  }
}

const waiting = { todo: "spec 0012 is waiting for the owner" };

describe("a project that is not a code repository", () => {
  test("a path that exists is found, although git ignores it", () => assert.equal(checked(project(`[plan](<${PLAN}/Plan de obra.md>)\n`)).found, 1));

  test("ignoring everything does not hide what is gone", waiting, () => assert.deepEqual(checked(project("Use `calculo/borrado.py`.\n")).asked, ["calculo/borrado.py"]));

  test("a path with spaces that is gone is not lost", waiting, () => assert.deepEqual(checked(project(`Read \`${PLAN}/Perdido.md\`.\n`)).asked, [`${PLAN}/Perdido.md`]));

  test("a name, or the end of a path, that only one file has is found", waiting, () => assert.equal(checked(project("Run `medir_lente.py` and `calculo/escalera.py`.\n")).found, 2));

  test("a path written short is found", waiting, () => assert.equal(checked(project("Read `3 Reparación…/00 Plan/Plan de obra.md`.\n")).found, 1));

  test("what a package brought is not found", () => assert.equal(checked(project("Run `instalado.py`.\n")).found, 0));

  test("the file that Python runs has to be there", waiting, () => assert.deepEqual(checked(project("```bash\n.venv/bin/python perdido.py\n```\n")).asked, ["perdido.py"]));

  test("a skill is read", waiting, () => assert.deepEqual(checked(project("Hola.\n", { ".claude/skills/cerrar/SKILL.md": "Run `calculo/perdido.py`.\n" })).asked, ["calculo/perdido.py"]));
});
