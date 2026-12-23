// Finds the agent instruction files and the declarations in them: paths and
// commands written in backticks, fenced code blocks or Markdown links, each
// with its file, line and nearest heading. Read-only and bounded.
import path from "node:path";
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
export const INSTRUCTION_DIRS = [".cursor/rules"];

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
    "turbo nx tsc stylelint rubocop"
  ).split(" "),
);
const FILE_EXT = /\.(md|mdc|mdx|txt|js|mjs|cjs|jsx|ts|mts|cts|tsx|json|jsonc|ya?ml|toml|py|go|rs|rb|php|sh|sql|css|scss|html|astro|vue|svelte|java|kt|cs|swift)$/i;
const BAD_PATH_CHARS = /[\s*?<>{}[\]|$()'",;=`!]/;

/** The lines that are not read to the end. */
export const longLines = (files) =>
  files.flatMap(({ rel, text }) =>
    text.split("\n").flatMap((l, i) => (l.length > MAX_LINE ? [{ file: rel, line: i + 1 }] : [])),
  );

/** Normalises a code span or link target into a repo-relative path, or null. */
export function asPath(raw) {
  let s = raw.trim();
  // "`file.md § Section`" and "`file.md#anchor`" name the file.
  s = s.replace(/\s[§#].*$/, "").replace(/#.*$/, "").trim();
  s = s.replace(/^\.\//, "").replace(/:\d+(:\d+)?$/, "");
  const isDir = s.endsWith("/");
  s = s.replace(/\/+$/, "");
  if (!s || s.includes("://") || s.startsWith("mailto:")) return null;
  if (/^[/~@\-.]/.test(s) && !/^\.[\w-]/.test(s)) return null;
  // ".." leaves the repo; "..." and "…" mean "and so on", not a folder.
  if (BAD_PATH_CHARS.test(s) || s.split("/").some((seg) => seg === ".." || seg === "..." || seg === "…")) return null;
  if (!isDir && !s.includes("/") && !FILE_EXT.test(s)) return null;
  if (!insideRepo(s)) return null;
  return s;
}

/** The command in a code span or a fenced line, or null if it does not start with a known tool. */
export function asCommand(raw) {
  let s = raw.trim().replace(/^[$>]\s+/, "");
  s = s.replace(/^(\w+=\S*\s+)+/, ""); // CI=1 npm test
  const first = s.split(/\s+/)[0];
  return RUNNERS.has(first) ? s : null;
}

/**
 * @param {{rel: string, text: string}[]} files
 * @returns {{paths: {file, line, ref, context}[], commands: {file, line, cmd, context}[]}}
 */
export function extractDeclarations(files) {
  const paths = [];
  const commands = [];
  for (const { rel, text } of files) {
    let heading = "";
    let fence = false;
    const lines = linesOf(text);
    lines.forEach((lineText, i) => {
      const line = i + 1;
      if (/^\s*(```|~~~)/.test(lineText)) {
        fence = !fence;
        return;
      }
      if (fence) {
        for (const part of lineText.split(/&&|\|\||;/)) {
          const cmd = asCommand(part);
          if (cmd) commands.push({ file: rel, line, cmd, context: `${heading} ${lineText}` });
        }
        return;
      }
      const h = lineText.match(/^#{1,6}\s+(.*)/);
      if (h) heading = h[1];
      const context = `${heading} ${lineText}`;
      for (const m of lineText.matchAll(/`([^`\n]+)`/g)) {
        const code = m[1];
        // "the vault's `_docs/x.md`": a path in someone else's tree, maybe wrapped from the line before.
        const before = `${lines[i - 1] ?? ""} ${lineText.slice(0, m.index)}`;
        const foreign = /\w['’]s\s*$/.test(before);
        let isCommand = false;
        for (const part of code.split(/&&|\|\||;/)) {
          const cmd = asCommand(part);
          if (cmd) {
            isCommand = true;
            commands.push({ file: rel, line, cmd, context });
          }
        }
        const ref = isCommand ? null : asPath(code);
        if (ref) paths.push({ file: rel, line, ref, context, foreign });
      }
      for (const [, target] of lineText.matchAll(/\]\(\s{0,9}<?([^)\s>]{1,1000})>?(?:\s{1,9}"[^"]{0,1000}")?\s{0,9}\)/g)) {
        const ref = asPath(safeDecode(target));
        if (ref) paths.push({ file: rel, line, ref, context, foreign: false });
      }
    });
  }
  return { paths, commands };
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
  const dir = path.posix.dirname(rel);
  const out = [];
  for (const lineText of linesOf(text)) {
    const plain = lineText.replace(/`[^`]*`/g, "");
    for (const [, target] of plain.matchAll(/(?:^|\s)@([\w./-]+\.mdc?)\b/g)) {
      const joined = path.posix.normalize(path.posix.join(dir, target.replace(/^\.\//, "")));
      if (insideRepo(joined)) out.push(joined);
    }
  }
  return out;
}

/**
 * Reads the instruction files, their @imports (up to 3 levels) and, one hop
 * away, the Markdown docs they cite.
 * @returns {{files: {rel, text}[], linked: {rel, text, from: {file, line, value}}[], unreadable: {file, reason}[]}}
 */
export function readInstructions(root) {
  const files = [];
  const linked = [];
  const unreadable = [];
  const seen = new Set();

  const ruleFiles = INSTRUCTION_DIRS.flatMap((d) => filesIn(root, d, (f) => /\.mdc?$/i.test(f), 20));
  let queue = [...INSTRUCTION_FILES, ...ruleFiles].map((rel) => ({ rel, depth: 0 }));
  while (queue.length > 0 && files.length < MAX_FILES) {
    const { rel, depth } = queue.shift();
    if (seen.has(rel)) continue;
    seen.add(rel);
    const { text, error } = readText(root, rel);
    if (error) unreadable.push({ file: rel, reason: error });
    if (text === null) continue;
    files.push({ rel, text });
    if (depth < MAX_IMPORT_DEPTH) queue = queue.concat(imports(rel, text).map((r) => ({ rel: r, depth: depth + 1 })));
  }

  for (const p of extractDeclarations(files).paths) {
    if (files.length + linked.length >= MAX_FILES) break;
    if (seen.has(p.ref) || !/\.mdc?$/i.test(p.ref) || !stat(root, p.ref)?.isFile()) continue;
    seen.add(p.ref);
    const { text } = readText(root, p.ref);
    if (text !== null) linked.push({ rel: p.ref, text, from: { file: p.file, line: p.line, value: null } });
  }
  return { files, linked, unreadable };
}
