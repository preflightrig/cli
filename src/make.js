// The targets of a Makefile, as far as they can be read without running make.
// What a variable, a function or a pattern decides is kept as a glob, so that
// a target that may exist is never said to be missing.
import path from "node:path";
import { namesIn, readText, whyMissing } from "./files.js";

const NAMES = ["GNUmakefile", "makefile", "Makefile"]; // in the order make looks for them
// Something here writes the Makefile.
const WRITERS = new Set(["CMakeLists.txt", "configure", "configure.ac", "configure.py", "Makefile.in", "Makefile.am", "Makefile.PL", "Kbuild"]);
const MAX_READ = 30; // included files
const MAX_VALUE = 10_000;
const MAX_EXPANDED = 1_000_000; // characters, in all the lines
const MAX_GLOBS = 500;

/** The Makefile of a folder, or null. */
export function makefileIn(root, folder) {
  const names = new Set(namesIn(root, folder));
  const name = NAMES.find((n) => names.has(n));
  return name ? path.posix.join(folder, name) : null;
}

export const isWritten = (root, folder) => namesIn(root, folder).some((n) => WRITERS.has(n));

/** Where the reference that starts at `$` ends, or -1. */
function endOfReference(text, start) {
  const open = text[start + 1];
  const close = { "(": ")", "{": "}" }[open];
  if (!close) return start + 2;
  let depth = 0;
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === open) depth++;
    else if (text[i] === close && --depth === 0) return i + 1;
  }
  return -1;
}

/** `text` with the variables that have one plain value; `*` stands for any other. */
function expand(text, variables) {
  let out = "";
  for (let i = 0; i < text.length && out.length < MAX_VALUE; ) {
    if (text[i] !== "$") {
      out += text[i++];
      continue;
    }
    const end = endOfReference(text, i);
    if (end < 0) return `${out}*`;
    const name = text.slice(i, end).replace(/^\$[({]?|[)}]$/g, "");
    // $(OBJ:.c=.o), here without its colon: all its names end like that.
    const ending = name.match(/^[\w.%-]+=([\w.%-]*)$/)?.[1];
    out += ending === undefined ? (variables.get(name) ?? "*") : `*${ending.replaceAll("%", "*")}`;
    i = end;
  }
  return out.length < MAX_VALUE ? out : "*";
}

function withoutComment(line) {
  let at = line.indexOf("#");
  while (at > 0 && line[at - 1] === "\\") at = line.indexOf("#", at + 1);
  return at < 0 ? line : line.slice(0, at);
}

/** Lines as make reads them: joined after a backslash, without recipes, comments and `define` blocks. */
function statements(text) {
  const out = [];
  let defining = 0;
  let joined = "";
  for (const line of text.split(/\r?\n/)) {
    if (line.endsWith("\\")) {
      joined += `${line.slice(0, -1)} `;
      continue;
    }
    const whole = joined + line;
    joined = "";
    // Inside a definition, a line that starts with a tab is only text.
    if (defining && whole.startsWith("\t")) continue;
    if (/^\s*((override|export)\s+)*define\s/.test(whole)) {
      if (!defining++) out.push(`${whole.trim().split(/\s+/).find((w) => !/^(override|export|define)$/.test(w)) ?? "_"} != define`);
    } else if (defining && /^\s*endef(\s|$)/.test(whole)) defining--;
    else if (!defining && /^(?!\t)|^\s+(-?include\s|[\w.-]+\s*[:?+]?=)/.test(whole) && whole.trim()) out.push(withoutComment(whole).trim());
  }
  return out;
}

const ASSIGNS = /^(?:(?:export|override|private)\s+)*([\w.-]+)\s*(\+=|\?=|!=|:{0,3}=)\s*(.*)$/;
const DIRECTIVE = /^(ifn?eq|ifn?def|else|endif|export|unexport|override|undefine|vpath|load)(?=\s|$)(?!\s*:)/;

/**
 * @returns {{files: string[], size: number, targets: Set<string>, globs: string[]}} `globs` are targets with a part
 *          that cannot be known; "*" when it may have any target
 */
export function readMakefile(root, rel) {
  const folder = path.posix.dirname(rel);
  const targets = new Set();
  const globs = new Set();
  const variables = new Map();
  const changed = new Set();
  const files = [];
  let expanded = 0;
  let size = 0;
  const valueOf = (text) => {
    if (expanded > MAX_EXPANDED) return "*";
    const value = expand(text, variables);
    expanded += value.length;
    return value;
  };

  const read = (file, isOptional) => {
    if (files.includes(file)) return;
    if (files.length >= MAX_READ) return globs.add("*");
    const { text, isCut, error } = readText(root, file);
    files.push(file);
    // It may be written later, and have rules.
    if (text === null) return (error || whyMissing(root, file) === "unreadable" || !isOptional || /\.mk$|makefile/i.test(file)) && globs.add("*");
    size += text.length;
    const lines = statements(text);
    // Those with two values are unknown from the start: another one may already have used the first.
    const given = new Set([...variables.keys()]);
    const used = new Set();
    for (const line of lines) {
      const [, name, how] = line.match(ASSIGNS) ?? [];
      for (const [, word] of line.matchAll(/\$[({]([\w.-]+)/g)) used.add(word);
      if (!name) continue;
      // What is added after another one used it.
      if (how === "+=" && !used.has(name)) continue;
      if (given.has(name)) changed.add(name);
      given.add(name);
    }
    // The rules may be written by the Makefile itself. `$(eval NAME := x)` only gives a value.
    if (isCut || /\$[({]eval\s+(?![\w.-]+\s*[:?+]{0,3}=)|^\.RECIPEPREFIX/m.test(text)) globs.add("*");
    for (const line of lines) {
      const include = line.match(/^(-include|sinclude|include)\s+(.*)$/);
      if (include) {
        for (const name of valueOf(include[2]).split(/\s+/).filter(Boolean)) {
          if (/[*?[]/.test(name) || name.startsWith("/")) globs.add("*");
          else read(path.posix.normalize(path.posix.join(folder, name)), include[1] !== "include");
        }
        continue;
      }
      const assigned = line.match(ASSIGNS);
      if (assigned) {
        const [, name, how, value] = assigned;
        const now = how === "!=" ? "*" : valueOf(value);
        // Two values: which one it has depends on a condition.
        if (how === "+=") variables.set(name, `${variables.get(name) ?? ""} ${now}`.slice(0, MAX_VALUE));
        else variables.set(name, changed.has(name) ? "*" : now);
        continue;
      }
      if (DIRECTIVE.test(line)) continue;
      // A call that writes a line can write a rule.
      if (/^\$[({]/.test(line) && endOfReference(line, 0) >= line.length) {
        if (!/^\$[({](info|warning|error)\b/.test(line)) globs.add("*");
        continue;
      }
      const [left] = valueOf(line.replace(/\$[({][^(){}]*[)}]/g, (r) => r.replaceAll(":", ""))).split(/&?:/);
      // "test: ARGS=1" gives a variable to a rule that is somewhere else.
      if (!line.includes(":") || left.includes("=") || /^[^:]*:\s*((export|override|private)\s+)*[\w.-]+\s*(\+|\?|:{1,3})?=/.test(line)) continue;
      for (const word of left.trim().split(/\s+/)) {
        const name = word.replace(/^\.\/(?=.)/, "");
        if (name === ".DEFAULT") globs.add("*");
        else if (/[*%]/.test(name)) globs.add(name.replaceAll("%", "*"));
        else if (name && !/^\.[A-Z_]+$/.test(name)) targets.add(name);
      }
    }
  };
  read(rel, false);
  return { files, size, targets, globs: globs.size > MAX_GLOBS || expanded > MAX_EXPANDED ? ["*"] : [...globs] };
}

/** True when the glob can be this name. Goes through it once, whatever it holds. */
export function mayBe(glob, name) {
  const parts = glob.split("*");
  if (parts.length === 1) return glob === name;
  const last = parts.pop();
  const first = parts.shift();
  if (name.length < first.length + last.length || !name.startsWith(first) || !name.endsWith(last)) return false;
  let at = first.length;
  for (const part of parts) {
    const found = name.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return at <= name.length - last.length;
}

// Another folder or file, or what is not there to run.
const ELSEWHERE = /^(-[A-Za-z]*[CfI]|--(directory|file|makefile|include-dir|eval|version|help))/;

/**
 * The targets of a `make` command.
 * @returns {{targets: string[], isElsewhere: boolean}}
 */
export function targetsOf(cmd) {
  // "make test   runs the tests", "make test | tee log", "make test - all of them"
  const line = cmd
    .replace(/(?<![\w.-])\w[\w.-]*[:+?]?=("[^"]*("|$)|'[^']*('|$)|\S*)/g, "=")
    .split(/(?<!\s)\s{2,}(?![-=\s])|\t|\s(?=[A-Z][a-z]+\s)|\s\d?[|&>]|\s(?:--?|–|—|→|->)\s/)[0];
  const words = line.trim().split(/\s+/).slice(1).map((w) => w.replace(/(?<=\w)[:.,]$/, ""));
  const targets = words.filter((w, i) => !w.startsWith("-") && w !== "=" && !(/^\d+$/.test(w) && /^-[jl]$/.test(words[i - 1])));
  return { targets, isElsewhere: words.some((w) => ELSEWHERE.test(w)) };
}
