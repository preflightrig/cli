// Finds the agent instruction files and the declarations in them: paths and
// commands written in backticks, fenced code blocks or Markdown links, each
// with its file, line and nearest heading. Read-only and bounded.
import { posix } from "node:path";
import { stat, readText, filesIn, insideRepo } from "./files.js";

export const INSTRUCTION_FILES = [
  "AGENTS.md",
  "CLAUDE.md",
  "GEMINI.md",
  ".github/copilot-instructions.md",
  ".cursorrules",
  ".windsurfrules",
  ".clinerules",
];
export const INSTRUCTION_DIRS = [".cursor/rules", ".clinerules"];

const MAX_FILES = 50;
const MAX_IMPORT_DEPTH = 3;
// Longer lines are not written by people; without a limit they could make matching very slow.
const MAX_LINE = 10_000;
const linesOf = (text) => text.split("\n").map((l) => l.slice(0, MAX_LINE));

export const RUNNERS = new Set(
  (
    "npm npx pnpm pnpx yarn bun bunx node deno vitest jest mocha ava playwright cypress pytest python python3 " +
    "uv poetry tox nox hatch go cargo make just mvn ./mvnw mvnw gradle ./gradlew gradlew dotnet phpunit " +
    "composer bundle rspec rake ruff eslint biome oxlint xo golangci-lint flake8 pylint mypy mix swift ctest " +
    "turbo nx tsc stylelint rubocop gofmt pyright"
  ).split(" "),
);
const FILE_EXT = /\.(md|mdc|mdx|txt|js|mjs|cjs|jsx|ts|mts|cts|tsx|json|jsonc|ya?ml|toml|py|go|rs|rb|php|sh|sql|css|scss|html|astro|vue|svelte|java|kt|cs|swift)$/i;
const BAD_PATH_CHARS = /[\s*?<>{}[\]|$()'",;=`!]/;

/** The lines that are not read to the end. */
export const longLines = (files) =>
  files.flatMap(({ rel, text }) =>
    text.split("\n").flatMap((l, i) => (l.length > MAX_LINE ? [{ file: rel, line: i + 1 }] : [])),
  );

const ONE_COMPUTER = /^(file:\/\/)?(\/(Users|home)\/|\/?[A-Za-z]:[\\/])/;
const TEMPLATE = /(^|[^A-Za-z])(N{3,}|X{3,}|YYYY)([^A-Za-z]|$)/;

/**
 * Reads a code span or link target as a path.
 * @returns {{ref: string, isDir: boolean} | {code: string, value: string} | null}
 *          null when it is not a path; a code when it is one that cannot be checked
 */
export function asPath(raw, isLink = false) {
  let s = raw.trim();
  // "`file.md § Section`" and "`file.md#anchor`" name the file.
  s = isLink ? s.split(/[?#]/)[0] : s.replace(/\s[§#].*$/, "").replace(/#.*$/, "").trim();
  s = s.replace(/^\.\//, "").replace(/:\d+(:\d+)?$/, "");
  // `a.ts:12-20`, `a.ts:L12`, `a.py::test_x` and `a.py:load()` name the file too.
  s = s.replace(/^([^\s:]+\.[A-Za-z][A-Za-z0-9]{0,7}):\S*$/, "$1");
  const isDir = s.endsWith("/");
  s = s.replace(/\/+$/, "");
  if (isLink && ONE_COMPUTER.test(s)) return { code: "local-link", value: s };
  if (!s || s.includes("://") || s.startsWith("mailto:")) return null;
  if (/^\.\.\/[\w./-]+$/.test(s) || !insideRepo(s)) return s.startsWith("../") ? { code: "outside-path", value: s } : null;
  if (/^[/~@\-.]/.test(s) && !/^\.[\w-]/.test(s)) return null;
  const segments = s.split("/");
  const badChars = BAD_PATH_CHARS.test(isLink ? s.replaceAll(" ", "") : s);
  // "..." and "…" mean "and so on", not a folder.
  const pattern = /[*?<>{}[\]]/.test(s) || segments.some((seg) => seg === "..." || seg === "…") || TEMPLATE.test(s) || /^path\/to\//.test(s);
  if (pattern) return segments.length > 1 && /^[\w.*-][^\s()$"'`=;|!]*$/.test(s) ? { code: "path-pattern", value: s } : null;
  if (badChars || segments.includes("..")) return null;
  if (!isDir && segments.length === 1 && !FILE_EXT.test(s)) return null;
  return { ref: s, isDir };
}

const SCRIPT_FILE = /^(\.\/)?[\w.-]+(\/[\w.-]+)*\.(sh|bash|py|[cm]?js|[cm]?ts|rb|ps1)$/;
const INTERPRETERS = new Set("bash sh node python python3 deno bun tsx ts-node ruby".split(" "));

const DEPENDENCY_BIN = /^(\.\/)?(vendor\/bin|node_modules\/\.bin)\/[\w.-]+$/;
const NEEDS_ARGUMENTS = new Set("ruff eslint biome oxlint flake8 pylint mypy pyright stylelint gofmt".split(" "));

/** The command in a code span or a fenced line, or null if it does not start with a known tool or a script. */
export function asCommand(raw) {
  let s = raw.trim().replace(/^[$>]\s+/, "").replace(/^\(\s*/, "");
  s = s.replace(/^(\w+=\S*\s+)+/, ""); // CI=1 npm test
  s = s.replace(/\s+#\s.*$/, "");
  const [first, second] = s.split(/\s+/);
  if (!second && NEEDS_ARGUMENTS.has(first)) return null; // "we use `biome`"
  if (DEPENDENCY_BIN.test(first)) return s;
  if (RUNNERS.has(first) || INTERPRETERS.has(first)) return s;
  // "src/a.js  the entry" in a list of files is not a command; "./run.sh npm test" is.
  return second && /^\.\/|\.sh$/.test(first) && SCRIPT_FILE.test(first) ? s : null;
}

/** The script file a command runs, e.g. scripts/x.py in "python scripts/x.py --all", or null. */
function scriptFile(cmd) {
  const tokens = cmd.split(/\s+/);
  if (SCRIPT_FILE.test(tokens[0])) return tokens[0];
  if (!INTERPRETERS.has(tokens[0])) return null;
  const arg = tokens.slice(1).find((t) => !t.startsWith("-") && t !== "run");
  return arg && SCRIPT_FILE.test(arg) ? arg : null;
}

const CD = /^\(?\s*(cd|pushd)\s/;
// "the vault's `_docs/x.md`" is in someone else's tree; "the project's" is not.
const OWNER = /(\w+\s+)?(\w+)['’]s\s*$/;
const OURS = /^(project|repo|repository|package|app|library|module|codebase|it|that|here|let|there)$/i;
const ANOTHER = /^(private|other|another|upstream|sister|website)\s/i;
const NOT_BEFORE = /\b(no|never|not|without|don['’]t|instead of|rather than|legacy|removed|deleted|reintroduce)\b/i;
const NOT_AFTER =
  /\b(does not exist|doesn['’]t exist|do not exist|don['’]t exist|is gone|(was|were|been) (removed|deleted|renamed)|no longer|deprecated|not (found|present|used))\b/i;
const LATER = /\b(creates?|created|writes?|generates?|generated|saves?|puts?|stores?|outputs?|produces?|e\.g\.|for example|such as|example:)(\s|$)/i;
const NEW_BLOCK = /^[\s>]*([-*+|#]|\d+[.)]|$)/;

/** What the words around a path or command, from `index` for `length` characters, say about it. */
function flagsAt(lines, i, index, length) {
  const lineText = lines[i];
  const plain = (s) => s.replace(/\*\*|__/g, "");
  // A paragraph goes on from the line before; a list item, table row or heading does not.
  const previous = NEW_BLOCK.test(lineText) || i === 0 ? "" : lines[i - 1].slice(-200);
  const before = plain(`${previous} ${lineText.slice(Math.max(0, index - 300), index)}`);
  const after = plain(lineText.slice(index + length, index + length + 200));
  const clause = before.split(/(?:[;!?]|(?<!e\.g|i\.e)\.)\s/).pop();
  const [, word, owner] = `${lines[i - 1]?.slice(-100) ?? ""} ${before.slice(-100)}`.match(OWNER) ?? [];
  return {
    foreign: Boolean(owner) && (!OURS.test(owner) || ANOTHER.test(word ?? "")) || /\b(its|their)\s*$/i.test(before),
    negated: NOT_BEFORE.test(clause) || NOT_AFTER.test(after.split(/[.;]\s/)[0]),
    later: LATER.test(clause),
  };
}

/**
 * What the files declare. Every declaration has its file, line and context;
 * `negated` when the line may say it is not there, `later` when it may be
 * created then or be an example, `isLink` for Markdown links, `elsewhere` when a command
 * runs after a change of folder. `others` are the ones seen and not understood.
 */
export function extractDeclarations(files) {
  const paths = [];
  const commands = [];
  const others = [];
  for (const { rel, text } of files) {
    let heading = "";
    let fence = null;
    const lines = linesOf(text);
    lines.forEach((lineText, i) => {
      const at = { file: rel, line: i + 1, context: `${heading} ${lineText}`, text: lineText.trim() };

      /** Reads commands from `code`, which starts at `index`. True when there was one. */
      const readCommands = (code, state, flags) => {
        let any = false;
        for (const part of code.split(/&&|\|\||;/)) {
          if (CD.test(part.trim())) state.elsewhere = true;
          const cmd = asCommand(part);
          if (!cmd) continue;
          any = true;
          commands.push({ ...at, cmd, elsewhere: state.elsewhere, ...flags });
          const script = scriptFile(cmd);
          const path = script && asPath(script);
          if (path?.ref) paths.push({ ...at, ...path, elsewhere: state.elsewhere, foreign: false, ...flags });
        }
        return any;
      };
      const readPath = (raw, isLink, flags) => {
        const path = asPath(raw, isLink);
        const dir = posix.dirname(rel);
        // A link starts from its own file, so there "../" may stay in the repository.
        const near = isLink && dir !== "." && asPath(posix.join(dir, raw.split(/[?#]/)[0]), true);
        if (path?.ref) paths.push({ ...at, ...path, ...flags });
        else if (near?.ref) paths.push({ ...at, ...near, ...flags });
        else if (path?.code) others.push({ file: rel, line: i + 1, ...path });
      };

      if (/^\s*(```|~~~)/.test(lineText)) {
        if (fence?.unread) others.push({ code: "code-block", file: rel, line: fence.line, value: null });
        fence = fence ? null : { line: i + 1, elsewhere: false, unread: false };
        return;
      }
      if (fence) {
        const read = readCommands(lineText, fence, { negated: false, later: false });
        if (!read && lineText.includes("/")) fence.unread = true;
        return;
      }
      const h = lineText.match(/^#{1,6}\s+(.*)/);
      if (h) heading = h[1];
      at.context = `${heading} ${lineText}`;
      for (const m of lineText.matchAll(/`([^`\n]+)`/g)) {
        const flags = flagsAt(lines, i, m.index, m[0].length);
        if (!readCommands(m[1], { elsewhere: false }, flags)) readPath(m[1], false, flags);
      }
      // A link inside a code span is an example of how to write one.
      const outside = lineText.replace(/`[^`]*`/g, (span) => " ".repeat(span.length));
      const link = { foreign: false, negated: false, later: false, isLink: true };
      for (const m of outside.matchAll(/\]\(\s{0,9}<?([^)\s>]{1,1000})>?(?:\s{1,9}"[^"]{0,1000}")?\s{0,9}\)/g)) {
        readPath(safeDecode(m[1]), true, link);
      }
      const definition = outside.match(/^\s{0,3}\[[^\]]{1,200}\]:\s{0,9}<?([^\s>]{1,1000})/);
      if (definition) readPath(safeDecode(definition[1]), true, link);
    });
  }
  return { paths, commands, others };
}

function safeDecode(s) {
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
}

/** `@path/to/file.md` imports (Claude's syntax), outside code spans, relative to the importing file. */
function imports(rel, text) {
  const dir = posix.dirname(rel);
  const out = [];
  for (const lineText of linesOf(text)) {
    const plain = lineText.replace(/`[^`]*`/g, "");
    for (const [, target] of plain.matchAll(/(?:^|\s)@([\w./-]+\.mdc?)\b/g)) {
      const joined = posix.normalize(posix.join(dir, target.replace(/^\.\//, "")));
      if (insideRepo(joined)) out.push(joined);
    }
  }
  return out;
}

/**
 * Reads the instruction files, their @imports (up to 3 levels) and, one hop
 * away, the Markdown docs they cite.
 * @returns {{files: {rel, text}[], linked: {rel, text, from: {file, line, value}}[], unreadable: {file, reason}[],
 *            cut: string[], skipped: number}}
 */
export function readInstructions(root) {
  const files = [];
  const linked = [];
  const unreadable = [];
  const cut = [];
  let skipped = 0;
  const seen = new Set();

  const ruleFiles = INSTRUCTION_DIRS.flatMap((d) => filesIn(root, d, (f) => /\.mdc?$/i.test(f), 1000));
  let queue = [...INSTRUCTION_FILES, ...ruleFiles].map((rel) => ({ rel, depth: 0 }));
  while (queue.length > 0) {
    const { rel, depth } = queue.shift();
    if (seen.has(rel)) continue;
    seen.add(rel);
    if (files.length >= MAX_FILES) {
      if (stat(root, rel)?.isFile()) skipped++;
      continue;
    }
    const { text, error, isCut } = readText(root, rel);
    if (isCut) cut.push(rel);
    if (error) unreadable.push({ file: rel, reason: error });
    if (text === null) continue;
    files.push({ rel, text });
    if (depth < MAX_IMPORT_DEPTH) queue = queue.concat(imports(rel, text).map((r) => ({ rel: r, depth: depth + 1 })));
  }

  for (const p of extractDeclarations(files).paths) {
    if (seen.has(p.ref) || !/\.mdc?$/i.test(p.ref) || !stat(root, p.ref)?.isFile()) continue;
    seen.add(p.ref);
    if (files.length + linked.length >= MAX_FILES) {
      skipped++;
      continue;
    }
    const { text } = readText(root, p.ref);
    if (text !== null) linked.push({ rel: p.ref, text, from: { file: p.file, line: p.line, value: null } });
  }
  return { files, linked, unreadable, cut, skipped };
}
