// Finds the agent instruction files and the declarations in them: paths and
// commands written in backticks, fenced code blocks or Markdown links, each
// with its file, line and nearest heading. Read-only and bounded.
import { posix } from "node:path";
import { stat, readText, filesIn, namesIn, insideRepo, realPlace } from "./files.js";
import { gitignored } from "./ignore.js";
import { linkTargets, readLines } from "./markdown.js";
import { Shell } from "./shell.js";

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

// What Claude Code loads in any folder: https://code.claude.com/docs/en/memory
const IN_ANY_FOLDER = /(^|\/)((\.claude\/)?(AGENTS|CLAUDE)\.md|\.claude\/rules\/.+\.md)$/;
// Also instructions for an agent, and not read: they are for one task, one person or another tool's folders.
const NOT_READ = /(^|\/)(CLAUDE\.local\.md|\.[\w-]+\/skills\/.+\/SKILL\.md|\.claude\/(agents|commands)\/.+\.md|\.github\/instructions\/.+\.instructions\.md)$/;
const IN_A_FOLDER = /\/(GEMINI\.md|\.cursorrules|\.windsurfrules|\.clinerules(\/.+\.md)?|\.cursor\/rules\/.+\.mdc?)$/;
// They speak of a project that does not exist yet, is made up, or is someone else's.
const NOT_THIS_PROJECT =
  /(^|\/)(templates?(-[\w.-]+)?|boilerplates?|starters?|scaffolds?|fixtures?|__fixtures__|__tests__|testdata|tests?\/data|vendor|third[_-]party)\//i;

const MAX_FILES = 200;
const MAX_LINKED = 50;
const MAX_IMPORT_DEPTH = 4;
// Longer lines are not written by people; without a limit they could make matching very slow.
const MAX_LINE = 10_000;
const linesOf = (text) => text.split(/\r?\n/).map((l) => l.slice(0, MAX_LINE));

export const RUNNERS = new Set(
  (
    "npm npx pnpm pnpx yarn bun bunx node deno vitest jest mocha ava playwright cypress pytest python python3 " +
    "uv poetry tox nox hatch go cargo make just mvn ./mvnw mvnw gradle ./gradlew gradlew dotnet phpunit " +
    "composer bundle rspec rake ruff eslint biome oxlint xo golangci-lint flake8 pylint mypy mix swift ctest " +
    "turbo nx tsc stylelint rubocop gofmt pyright"
  ).split(" "),
);
// Nobody writes a longer path with spaces, and each word is a place to look.
const MAX_SPACED = 400;
const MAX_WORDS = 40;
const MAX_NAME_LENGTH = 80;
const FILE_EXT = /\.(md|mdc|mdx|txt|js|mjs|cjs|jsx|ts|mts|cts|tsx|json|jsonc|ya?ml|toml|py|go|rs|rb|php|sh|sql|css|scss|html|astro|vue|svelte|java|kt|cs|swift)$/i;
// What people keep in a project that is not code. Only for a name in code marks: a link to one may be made later.
const DOCUMENT_EXT = /\.(pdf|docx?|xlsx?|pptx?|csv|dwg|dxf|odt|ods|ipynb|png|jpe?g|gif|webp|svg)$/i;
const isFileName = (s) => FILE_EXT.test(s) || DOCUMENT_EXT.test(s);
const BAD_PATH_CHARS = /[\s*?<>{}[\]|$()'",;=`!]/;

/** The lines that are not read to the end. */
export const longLines = (files) =>
  files.flatMap(({ rel, text }) =>
    text.split("\n").flatMap((l, i) => (l.length > MAX_LINE ? [{ file: rel, line: i + 1 }] : [])),
  );

// "/home/start" may be a page of a site; after file://, or with a drive, there is no doubt.
const ONE_COMPUTER = /^(file:\/\/\/?(Users|home|[A-Za-z]:)\/|\/Users\/[^/]+\/[^/]+|[A-Za-z]:[\\/])/;
const MAX_FOLDERS = 50;
const TEMPLATE = /(^|[^A-Za-z])(N{3,}|X{3,}|YYYY)([^A-Za-z]|$)|YYYY-?MM|X\.Y\.Z|(^|[/_.-])(my|your)[_-]|(^|\/)(\w+_)?(foo|baz)(_\w+)?\.\w+$|(^|\/)bar\.\w+$|\/[A-Z]\//;
// `core/server.Start` is a name in the code.
const CODE_NAME = /\/[a-z]\w*\.[A-Z][a-z]+\w*$/;

/** A model of a path. "..." and "…" mean "and so on", not a folder. */
const isPattern = (s) =>
  /[*?<>{}[\]]/.test(s) || s.split("/").some((seg) => seg === "..." || seg === "…") || TEMPLATE.test(s) || CODE_NAME.test(s) || /^path\/to\//.test(s);

/**
 * Reads the target of a link in the file `from`.
 * @returns {{ref: string, fromRoot?: string, isSure: boolean} | {code: string, value: string} | null}
 *          `ref` starts at the root of the repository; `fromRoot` is the same
 *          target read from the root, when that is another place; null when it
 *          is not a file
 */
export function asLink(raw, from) {
  if (raw === null) return { code: "unclear-link", value: null };
  if (ONE_COMPUTER.test(raw)) return { code: "local-link", value: raw.split("#")[0] };
  const isCursors = raw.startsWith("mdc:");
  const target = isCursors ? raw.slice(4) : raw;
  if (!target || /^(#|\/\/|[a-z][a-z0-9+.-]*:)/i.test(target)) return null;
  const s = decode(target.replaceAll("&amp;", "&").replace(/\\([!-/:-@[-`{-~])/g, "$1").split(/[?#]/)[0])
    .replaceAll("\\", "/")
    .replace(/(\.\w{1,20}):\d+(:\d+)?$/, "$1"); // a.py:117
  if (!s) return null;
  if (isPattern(s) || s.split("/").length > MAX_FOLDERS) return { code: "path-pattern", value: s };
  const isRooted = s.startsWith("/") || isCursors || /\.mdc$/.test(from);
  const clean = (rel) => posix.normalize(rel).replace(/^\/+|\/+$/g, "");
  const here = clean(isRooted ? s : posix.join(posix.dirname(from), s));
  if (!insideRepo(here)) return { code: "outside-path", value: s };
  const fromRoot = clean(s);
  return {
    ref: here || ".",
    isDir: s.endsWith("/"),
    ...(fromRoot !== here && insideRepo(fromRoot) && { fromRoot }),
    // "/docs/a.md" may be a page of a site, and "foo/bar" anything.
    isSure: !s.startsWith("/") && (FILE_EXT.test(s) || s.endsWith("/")),
  };
}

/**
 * Reads a code span as a path.
 * @returns {{ref: string, isDir: boolean} | {code: string, value: string} | null}
 *          null when it is not a path; a code when it is one that cannot be checked
 */
export function asPath(raw) {
  let s = raw.trim();
  // A place of somebody's computer. "/api/users" may be a route, and it says nothing.
  if (s.length <= MAX_SPACED && OF_A_COMPUTER.test(s) && (isFileName(s) || !/\s/.test(s) || (s.startsWith("/") && !/\s-/.test(s))) && !/[*?<>{}[\]|$"`]/.test(s)) return { code: "outside-path", value: s };
  // "…/guide.md" says how it ends.
  const [, end] = s.match(/^(?:…|\.\.\.)\/([^…]+)$/) ?? [];
  if (end && !end.includes("...")) {
    const path = asPath(end);
    return path?.ref && !path.ref.startsWith("…") ? { ref: s, isDir: path.isDir, isEnd: true, tail: path.ref } : { code: "path-pattern", value: s };
  }
  // "Plans #2/1.pdf": more signs than a path usually has, but it may be one.
  if (s.length <= MAX_SPACED && (s.includes(" ") || (s.includes("/") && s.includes("!"))) && isFileName(s) && !(s.includes("#") && isFileName(s.split("#")[0].trim())) && /[#;=!]|\s\s/.test(s) && !/[<>{}[\]|$"`*?]|:\/\//.test(s)) return { code: "path-with-spaces", value: s };
  // "`file.md § Section`" and "`file.md#anchor`" name the file.
  s = s.replace(/\s[§#].*$/, "").replace(/#.*$/, "").trim();
  s = s.replace(/^\.\//, "").replace(/:\d+(:\d+)?$/, "");
  // `a.ts:12-20`, `a.ts:L12`, `a.py::test_x` and `a.py:load()` name the file too.
  s = s.replace(/^([^\s:]+\.[A-Za-z][A-Za-z0-9]{0,7}):\S*$/, "$1");
  const isDir = s.endsWith("/");
  s = s.replace(/\/+$/, "");
  if (!s || s.includes("://") || s.startsWith("mailto:")) return null;
  if (/^\.\.\/[\w./-]+$/.test(s) || !insideRepo(s)) return s.startsWith("../") ? { code: "outside-path", value: s } : null;
  if (/^[/~@\-.]/.test(s) && !/^\.[\w-]/.test(s)) return null;
  const segments = s.split("/");
  if (segments.length > MAX_FOLDERS) return { code: "path-pattern", value: s };
  const badChars = BAD_PATH_CHARS.test(s);
  if (badChars && !isPattern(s)) return withSpaces(s, isDir);
  if (isPattern(s)) return segments.length > 1 && /^[\w.*-][^\s()$"'`=;|!]*$/.test(s) ? { code: "path-pattern", value: s } : null;
  if (segments.includes("..")) return null;
  if (!isDir && segments.length === 1 && !isFileName(s)) return null;
  return { ref: s, isDir, ...(s.includes("…") && { isShort: true, isClear: isDir || isFileName(s) }) };
}

/**
 * Text with spaces as a path, or null. `isClear` is false when it may be
 * something else, as a command or two paths: then it is only worth looking for.
 */
function withSpaces(s, isDir) {
  if (/[*?<>{}[\]|$"=;`!\t]|\s\/|\s\s/.test(s) || !s.includes(" ") || s.split("/").includes("..")) return null;
  // `Work plan` is a folder only when there is one: it may also be the text of a button.
  if (!isFileName(s) && !s.includes("/")) return s.length <= MAX_NAME_LENGTH && /^[\p{L}\p{N}]/u.test(s) ? { ref: s, isDir, isName: true } : null;
  const parts = s.split(" ");
  if (s.length > MAX_SPACED || parts.length > MAX_WORDS) return { code: "path-with-spaces", value: s };
  const isSeveral = parts.some((part, i) => part.startsWith("-") && part.length > 1 ? true : i < parts.length - 1 && (isFileName(part) || part.endsWith("/")));
  return { ref: s, isDir, hasSpaces: true, isClear: !isSeveral && !/[()',]/.test(s) && (isDir || isFileName(s)), ...(s.includes("…") && { isShort: true }) };
}

const OF_A_COMPUTER = /^(\/(Users|home|Volumes)\/[^/]+\/.|~\/.|[A-Za-z]:\\.)/;
const SCRIPT_FILE = /^(\.\/)?[\w.-]+(\/[\w.-]+)*\.(sh|bash|py|[cm]?js|[cm]?ts|rb|ps1)$/;
const INTERPRETERS = new Set("bash sh node python python3 deno bun tsx ts-node ruby".split(" "));

// The Python of a virtual environment.
const OWN_PYTHON = /^(\.\/)?([\w.-]+\/)+bin\/python[\d.]*$/;
const DEPENDENCY_BIN = /^(\.\/)?(vendor\/bin|node_modules\/\.bin)\/[\w.-]+$/;
const NEEDS_ARGUMENTS = new Set("ruff eslint biome oxlint flake8 pylint mypy pyright stylelint gofmt".split(" "));

/** The command in a part of a line without comments (src/shell.js), or null if it does not start with a known tool or a script. */
export function asCommand(raw) {
  let s = raw.trim().replace(/^[$>]\s+/, "").replace(/^\(\s*/, "");
  s = s.replace(/^(\w+=\S*\s+)+/, ""); // CI=1 npm test
  const [first, second] = s.split(/\s+/);
  if (!second && NEEDS_ARGUMENTS.has(first)) return null; // "we use `biome`"
  if (DEPENDENCY_BIN.test(first)) return s;
  if (RUNNERS.has(first) || INTERPRETERS.has(first)) return s;
  if (second && OWN_PYTHON.test(first)) return s;
  // "src/a.js  the entry" in a list of files is not a command; "./run.sh npm test" is.
  return second && /^\.\/|\.sh$/.test(first) && SCRIPT_FILE.test(first) ? s : null;
}

/** The script file a command runs, e.g. scripts/x.py in "python scripts/x.py --all", or null. */
function scriptFile(cmd) {
  const tokens = cmd.split(/\s+/);
  if (SCRIPT_FILE.test(tokens[0])) return tokens[0];
  if (!INTERPRETERS.has(tokens[0]) && !OWN_PYTHON.test(tokens[0])) return null;
  const arg = tokens.slice(1).find((t) => !t.startsWith("-") && t !== "run");
  return arg && SCRIPT_FILE.test(arg) ? arg : null;
}

// "the vault's `_docs/x.md`" is in someone else's tree; "the project's" is not.
const OWNER = /(\w+\s+)?(\w+)['’]s\s*$/;
const OURS = /^(project|repo|repository|package|app|library|module|codebase|it|that|here|let|there)$/i;
const ANOTHER = /^(private|other|another|upstream|sister|website)\s/i;
const NOT_BEFORE = /\b(no|none|never|not|without|don['’]t|instead of|rather than|legacy|formerly|previously|used to|(renamed|moved) from|removed|deleted|reintroduce)\b/i;
const NOT_AFTER =
  /^\s*(→|->|=>)|\b((moved|renamed|merged|split) (in)?to|replaced (by|with)|does not exist|doesn['’]t exist|do not exist|don['’]t exist|is gone|removed (under|in|by|from)|(was|were|been) (removed|deleted|renamed)|no longer|deprecated|(do not|don['’]t|never|must not) (add|create|recreate|restore)|not (found|present|used))\b/i;
const LATER = /\b(creates?|created|writes?|generates?|generated|saves?|puts?|stores?|outputs?|produces?|e\.g\.|for example|such as|example:)(\s|$)/i;
// The same, in the languages most instructions are written in besides English.
// They are single words, so they are looked for in the sentence of the path only.
const NOT_ELSEWHERE = new RegExp(
  "不要|不得|不再|禁止|[请切]?勿|删除|移除|しない|削除|않|금지|삭제|" +
    "(^|[^\\p{L}])(nicht|keine?[nmrs]?|gelöscht|entfernt|nunca|jamás|no (crees?|crear|añad\\p{L}+|uses?|usar|existe)|" +
    "eliminad[oa]s?|n['’]existe|ne \\p{L}+ pas|supprimée?s?|não|removid[oa]s?)(?!\\p{L})",
  "iu",
);
// "generated from `a.py`": that one is not what is generated.
const MADE_FROM = /\b(generate[ds]?|built|made|compiled|created|produced|derived|exported|gener(a|an|ad[oa]s?)|cread[oa]s?|hech[oa]s?)\b[^.;`]{0,60}\s(from|desde|a partir de)\s+((the|el|la|los|las)\s+)?((file|script|folder|archivo|carpeta)s?\s+)?(`[^`]*`\s*(,|and|y|,\s*and)\s+)*$/i;
const LATER_ELSEWHERE = new RegExp(
  "生成|创建|新建|写入|保存|输出|产出|作成|出力|생성|저장|" +
    "(^|[^\\p{L}])(speicher\\p{L}*|erstell\\p{L}*|erzeug\\p{L}*|crea[nr]?|genera[nr]?|guarda[nr]?|escribe[n]?|" +
    "crée[nrz]?t?|génère|enregistre[rz]?|cria[mr]?|gera[mr]?|salva[mr]?)(?!\\p{L})",
  "iu",
);
// "the site repo", but not "this repo" nor "the whole repo".
// After a command, an arrow tells what it does, and "generates" too.
const LATER_COMMAND = /\b(e\.g\.|for example|such as|example:)(\s|$)|\b(creates?|adds?|writes?|define) (an?|your|new|the) (\w+ )?(scripts?|commands?|targets?)\b/i;
const OTHER_REPO = /\b(?:the|our|a|an) ([\w-]+)(?: [\w-]+)? repo(?:sitory)?\b/gi;
const THIS_REPO = /^(same|whole|entire|current|git|github|gitlab|local|main|root|own|workspace|full|public|private|actual|present|target|given|cloned|user|project|source|code|npm|pnpm|yarn|bun|node|go|rust|python|typescript|javascript|monorepo|mono)$/i;
const IN_ANOTHER = /^\s+(?:in|from) (?:the )?`([\w.]+(?:-[\w.]+)+)`/;
// "A decision gets a record in `docs/decisions/`" says where to put the next one.
const NEW_ONES_GO = /\b(gets?|goes?|belongs?|place|add|put|record)\s(\S+\s){0,6}(in|into|to|under)\s*$/i;
// The name of the folder that `git clone` makes.
const CLONED = /\bclone [^\n`]{0,200}\/([\w.-]+)/g;
const IGNORE = /\bignor(e|ar?|er)\s+(?:[\p{L}-]+\s+){0,5}$/iu;
const NOT_YET = /\b(roadmap item|not (a )?current(ly)?|is planned|not yet|to be (added|created|written))\b/i;
// `main` is the branch where these instructions usually are.
const OTHER_BRANCH = /\b(branch|ramo|rama) `(?!(main|master)`)|(?<!`(main|master))` branch\b/i;
// "Don't forget to run X" and "Instead of X, run" ask for what comes after.
const ASKS_FOR = /\b(do not|don['’]t|never) forget\b|\b(instead of|rather than) `[^`]*`,/gi;
// What excuses a command that is not there, besides what excuses a path.
const COMMAND_IF = /^\s*,?\s*\(?\s*(if|when|once) ((it|they) (exists?|(is|are) (present|available|defined|configured))|there is one|present|available|defined|configured)\b/i;
const HAS_SCRIPT = /\bif\b(?:[^.;]|\.(?=\w)){0,80}\b(has|have|defines?|there is|exists?)\b[^.;]{0,40}\b(scripts?|commands?|targets?)\b/i;
const PLANNED_COMMAND = /^\s*[(—–:-]*\s*(planned|coming soon|todo|not (yet )?(available|implemented))\b/i;
const WARNED_OF = /\b(avoid(ing)?( running| using)?|wrong|bad|incorrect)[*_]*:?[*_]*\s*$/i;
const THAT_REPO = /^\s+(?:in|from|of) (?:the|our|a|an) ([\w-]+)(?: [\w-]+)? repo(?:sitory)?\b/i;
const IF_THERE = /^\s*\(?\s*(once|if|when) (it|they) exists?\b/i;
// In a skill: the credits of a text that was copied, and what is said of where it came from.
const CREDITS = /©/;
const UPSTREAM = /\bupstream\s+$/i;
const OTHER_ROOT = /\bfrom the ([\w-]+) root\b/i;
const IN_SKILL = /^\.claude\/skills\/[^/]+\/SKILL\.md$/;
const LINK_ELSEWHERE = /^\]\((https?:)?\/\//;
const PLANNED = /\b(planned|proposed|intended) (layout|structure|architecture)\b/i;
// "In a generated app, `npm run dev`": its scripts are not the ones here.
const PROJECT = "(apps?|applications?|projects?|repos?|repositor(y|ies)|sites?|workspaces?)(?! \\w*(feature|page|file|route))\\b";
const MADE_FROM_THIS = new RegExp(
  `\\b(generated|scaffolded|bootstrapped|resulting|consuming|downstream|users?['’]s?) (\\w+ )?${PROJECT}|` +
    `\\b(in|inside|into|from) ((a|an|the|each|every|your) )?(new|created|target) (\\w+ )?${PROJECT}|\\bnew ${PROJECT} (is|are|comes?|has|have|gets?|starts?|runs?) |` +
    "\\b(in|inside) (a|an|the|each|every|your) (\\w+ )?(template|starter|boilerplate|scaffold)\\b|\\b(template|starter|boilerplate) repo\\b|\\b(template|starter|boilerplate)['’]s\\b",
  "i",
);
const NEW_BLOCK = /^[\s>]*([-*+|#]|\d+[.)]|$)/;

/** What the words around a path or command, from `index` for `length` characters, say about it. */
function flagsAt(lines, i, index, length, isCommand = false, isCopy = false) {
  const lineText = lines[i];
  const plain = (s) => s.replace(/\*\*|__/g, "");
  // A paragraph goes on from the line before; a list item, table row or heading does not.
  const previous = NEW_BLOCK.test(lineText) || i === 0 ? "" : lines[i - 1].slice(-200);
  const before = plain(`${previous} ${lineText.slice(Math.max(0, index - 300), index)}`);
  const next = NEW_BLOCK.test(lines[i + 1] ?? "") ? "" : lines[i + 1].slice(0, 200);
  const after = plain(`${lineText.slice(index + length, index + length + 200)} ${next}`);
  const clause = before.split(/(?:[;!?]|(?<!e\.g|i\.e)\.)\s|[。！？；]/).pop();
  const rest = after.split(/[.;!?]\s|[。！？；]/)[0];
  const sentence = `${clause} ${rest}`;
  const root = sentence.match(OTHER_ROOT)?.[1];
  const denied = clause.replace(ASKS_FOR, " ");
  const [, word, owner] = `${lines[i - 1]?.slice(-100) ?? ""} ${before.slice(-100)}`.match(OWNER) ?? [];
  return {
    foreign: Boolean(owner) && (!OURS.test(owner) || ANOTHER.test(word ?? "")) || /\b(its|their)\s*$/i.test(before) || /^\s+there\b/.test(after) ||
      [...clause.matchAll(OTHER_REPO), ...[after.match(THAT_REPO) ?? []]].some(([, which]) => which && !THIS_REPO.test(which)) ||
      (isCopy && !isCommand && (CREDITS.test(sentence) || UPSTREAM.test(before) || (root !== undefined && !THIS_REPO.test(root) && !OURS.test(root)))) ||
      OTHER_BRANCH.test(sentence) || LINK_ELSEWHERE.test(after),
    owner: owner ?? null,
    within: after.match(IN_ANOTHER)?.[1] ?? null,
    negated: (!isCommand && IGNORE.test(before)) || NOT_BEFORE.test(denied) || (isCommand && WARNED_OF.test(clause)) || NOT_AFTER.test(isCommand ? rest.replace(/^\s*(→|->|=>)/, "") : rest) || NOT_ELSEWHERE.test(sentence),
    later: isCommand ? LATER_COMMAND.test(clause) || HAS_SCRIPT.test(clause) || COMMAND_IF.test(after) || PLANNED_COMMAND.test(after) || NOT_YET.test(rest) : NOT_YET.test(rest) || LATER.test(clause) || LATER_ELSEWHERE.test(sentence),
    isSource: !isCommand && MADE_FROM.test(before.slice(-400)) && !NOT_YET.test(rest),
    newOnesGo: NEW_ONES_GO.test(clause),
    // One of several places, or only when there is one.
    optional: IF_THERE.test(after) || (/\bif\s+$/i.test(before) && /^\s+exists?\b/.test(after)) || /^\s+or\b|^\s*或/.test(after) || /`\s+or\s+$|或\s*$/.test(before) || /^[^`]{0,80},\s+if (an?|any|one|there|it|you)\b/i.test(rest),
  };
}

/**
 * What the files declare. Every declaration has its file, line and context;
 * `negated` when the line may say it is not there, `later` when it may be
 * created then or be an example, `madeFromThis` when it speaks of a project that this one makes, `isLink` for Markdown links, `cd` when it
 * comes after a change of folder (src/shell.js); `moved` when an earlier block of the section changed it. `others` are the ones seen and not understood.
 */
export function extractDeclarations(files) {
  const paths = [];
  const commands = [];
  const others = [];
  for (const { rel, text } of files) {
    let heading = "";
    let fence = null;
    let moved = false;
    const planned = PLANNED.test(text);
    const cloned = [...text.matchAll(CLONED)].slice(0, 20).map(([, name]) => name.replace(/\.git$/, ""));
    const lines = linesOf(text);
    const kinds = readLines(lines);
    lines.forEach((lineText, i) => {
      const at = { file: rel, line: i + 1, context: `${heading} ${lineText}`, text: lineText.trim(), moved, planned };

      /** Reads commands from `code`, a line of `shell`. True when there was one. */
      const readCommands = (code, shell, flags) => {
        let any = false;
        for (const { text, folder, cd } of shell.read(code)) {
          // `cd web` says that web/ is there.
          const place = folder && asPath(`${folder.ref}/`);
          if (place?.ref) paths.push({ ...at, ...place, cd: folder.cd, foreign: false, ...flags() });
          const cmd = asCommand(text);
          if (cmd || place?.ref) any = true;
          if (!cmd) continue;
          commands.push({ ...at, cmd, cd, ...flags(true) });
          const script = scriptFile(cmd);
          const path = script && asPath(script);
          if (path?.ref) paths.push({ ...at, ...path, isRun: OWN_PYTHON.test(cmd.split(/\s+/)[0]), cd, foreign: false, ...flags() });
        }
        return any;
      };
      const readPath = (raw, flags) => {
        const path = asPath(raw);
        if (path?.ref) paths.push({ ...at, ...path, ...flags() });
        else if (path?.code) others.push({ file: rel, line: i + 1, ...path });
      };

      const { fence: part, live, text: said, isHidden } = kinds[i];
      if (part === "open") {
        // "Never run:" speaks of the block that follows.
        const intro = lines[i - 1]?.trim() ? i - 1 : i - 2;
        const isIntro = /:[*_]*\s*$|^[^.!?]*\b(in|inside)\b[^.!?]*[^.!?\s]\s*$/i.test(lines[intro]?.slice(-300) ?? "") && !/^#/.test(lines[intro]);
        const said = /:[*_]*\s*$/.test(lines[intro]?.slice(-300) ?? "") ? flagsAt(lines, intro, lines[intro].length, 0) : {};
        const about = `${heading} ${isIntro ? lines[intro] : ""}`;
        fence = {
          line: i + 1,
          shell: new Shell(cloned),
          unread: false,
          flags: { negated: Boolean(said.negated), later: Boolean(said.later), foreign: Boolean(said.foreign), owner: said.owner ?? null, madeFromThis: MADE_FROM_THIS.test(about) },
        };
      }
      if (part === "in") {
        const read = readCommands(lineText, fence.shell, () => fence.flags);
        if (!read && lineText.includes("/")) fence.unread = true;
      }
      // After `git clone` and `cd`, one is at the root.
      if (part === "close" && fence.shell.hasMoved) moved = true;
      if (part === "close" && fence.unread) others.push({ code: "code-block", file: rel, line: fence.line, value: null });
      if (part) return;
      if (isHidden) {
        others.push({ code: "hidden-text", file: rel, line: i + 1, value: null });
        if (!said.trim()) return;
      }
      const h = lineText.match(/^#{1,6}\s+(.*)/);
      if (h) {
        heading = h[1];
        moved = false;
      }
      at.context = `${heading} ${lineText}`;
      let isMade = null; // the same for all the line
      for (const m of said.matchAll(/`([^`\n]+)`/g)) {
        const flags = (isCommand) => ({ ...flagsAt(lines, i, m.index, m[0].length, isCommand, IN_SKILL.test(rel)), madeFromThis: (isMade ??= MADE_FROM_THIS.test(at.context)) });
        if (!readCommands(m[1], new Shell(cloned), flags)) readPath(m[1], flags);
      }
      for (const { target, at: index } of linkTargets(live)) {
        const link = asLink(target, rel);
        const { negated, later } = flagsAt(lines, i, index, (target?.length ?? 0) + 3);
        if (link?.ref) paths.push({ ...at, ...link, isLink: true, negated, later });
        else if (link?.code === "local-link" && (negated || later)) others.push({ file: rel, line: i + 1, code: "unclear-link", value: target });
        else if (link?.code) others.push({ file: rel, line: i + 1, ...link });
      }
    });
  }
  return { paths, commands, others };
}

function decode(s) {
  try {
    return decodeURIComponent(s);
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

// A path is looked for in this many folders above the file, and in the root.
const MAX_ABOVE = 7;
// Nobody works deeper than this, and each path there is slow to look for.
const MAX_DEPTH = 25;

const IN_CLAUDE = /(^|\/)\.claude\/(rules\/.+|skills\/[^/]+\/SKILL\.md|(AGENTS|CLAUDE)\.md)$/;

/**
 * Where the instructions in `rel` speak from. Those of the root speak of the
 * root, and of the folder they are in. Those of a subfolder speak of it, of
 * the folders above it and of the root, nearest first.
 * @returns {{isRoot: boolean, folders: string[], places: string[]}} `folders` may have the package.json it
 *          means; `places` are where its paths may start
 */
function speaksFrom(rel) {
  const own = posix.dirname(rel);
  const home = IN_CLAUDE.test(rel) ? posix.normalize(rel.replace(IN_CLAUDE, "$1.")) : own;
  const isRoot = home === "." || INSTRUCTION_FILES.includes(rel) || INSTRUCTION_DIRS.some((d) => rel.startsWith(`${d}/`));
  if (isRoot) return { isRoot, folders: ["."], places: [...new Set([".", own, ...(IN_CLAUDE.test(rel) ? [".claude"] : [])])] };
  const above = [];
  for (let at = home; at !== "." && above.length < MAX_ABOVE; at = posix.dirname(at)) above.push(at);
  const folders = [...above, "."];
  const inClaude = own === home ? [] : [own, posix.join(home, ".claude")];
  return { isRoot, folders, places: [...new Set([...inClaude, ...folders])] };
}

/** A file that another one imports speaks from the same place, and of its own folder. */
function importedBy(from, rel) {
  const own = posix.dirname(rel);
  return { ...from, places: [...new Set(from.isRoot ? [...from.places, own] : [own, ...from.places])] };
}

/** Where a declared path can be, from the root of the repository. */
export const placesOf = ({ ref, isLink }, from) => (isLink ? [ref] : [...new Set(from.places.map((dir) => posix.join(dir, ref)))]);

/**
 * The skills that the project wrote. An installer leaves links, or a list of
 * the ones it brought: those speak of any project, so nobody here can correct them.
 */
function ownSkills(root) {
  let installed = {};
  try {
    installed = JSON.parse(readText(root, "skills-lock.json").text ?? "{}")?.skills ?? {};
  } catch {
    // A list that cannot be read says nothing.
  }
  // One that git ignores belongs to a person, not to the project.
  const ignored = gitignored(root);
  return namesIn(root, ".claude/skills").flatMap((name) => {
    const rel = `.claude/skills/${name}/SKILL.md`;
    return !Object.hasOwn(installed, name) && !ignored(rel) && realPlace(root, rel) === rel && stat(root, rel)?.isFile() ? [rel] : [];
  });
}

/** Instruction files in any folder: those to read, and those to name. Copies of other projects are left out. */
function findEverywhere(root) {
  const isCopy = (dir) => namesIn(root, dir).includes(".git");
  const ignored = gitignored(root);
  const isOurs = (dir) => !ignored(dir, true) && !isCopy(dir);
  const all = filesIn(root, ".", (f) => IN_ANY_FOLDER.test(f) || NOT_READ.test(f) || IN_A_FOLDER.test(f), Infinity, isOurs);
  // A rule about templates is a rule.
  const isAbout = (f) => !NOT_THIS_PROJECT.test(f.replace(/\.claude\/rules\/.*$/, ""));
  const depth = (f) => f.split("/").length;
  const toRead = all.filter((f) => IN_ANY_FOLDER.test(f) && isAbout(f) && depth(f) <= MAX_DEPTH);
  // Those of the root come first even when git ignores the folder: the agent loads them.
  const rules = ".claude/rules";
  const shared = namesIn(root, rules).map((name) => `${rules}/${name}`); // the folders may be links
  const own = [rules, ...shared].flatMap((dir) => filesIn(root, dir, (f) => f.endsWith(".md"), 1000, (d) => !isCopy(d))).sort();
  const skills = ownSkills(root);
  toRead.sort((a, b) => depth(a) - depth(b) || (a < b ? -1 : 1));
  const isRead = new Set([...toRead, ...skills]);
  return { toRead: [".claude/AGENTS.md", ".claude/CLAUDE.md", ...own, ...toRead], skills, unread: all.filter((f) => !isRead.has(f)) };
}

/**
 * Reads the instruction files, their @imports (up to 4 levels, as Claude Code
 * does) and, one hop away, the Markdown docs they cite.
 * @returns {{files: {rel, text}[], linked: {rel, text, from: {file, line, value}}[], unreadable: {file, reason}[],
 *            cut: string[], unread: string[], skippedDocs: number, from: (rel: string) => object}} `unread` are
 *            instruction files left out; `from` says where a file speaks from
 */
export function readInstructions(root) {
  const files = [];
  const linked = [];
  const unreadable = [];
  const cut = [];
  const overLimit = [];
  let skippedDocs = 0;
  const seen = new Set();
  const speaks = new Map();
  const from = (rel) => speaks.get(rel) ?? { isRoot: true, folders: ["."], places: ["."] };

  const ruleFiles = INSTRUCTION_DIRS.flatMap((d) => filesIn(root, d, (f) => /\.mdc?$/i.test(f), 1000));
  const everywhere = findEverywhere(root);
  const queue = [...INSTRUCTION_FILES, ...ruleFiles].map((rel) => ({ rel, depth: 0, by: speaksFrom(rel) }));
  for (const link of everywhere.toRead) {
    // One file with several names is read once, and its links start where it is.
    const rel = realPlace(root, link);
    if (rel) queue.push({ rel, link, depth: 0, by: rel === link ? speaksFrom(rel) : importedBy(speaksFrom(link), rel) });
  }
  // Skills go last: they must not take the place of what the instructions import.
  let hasSkills = false;
  const skills = new Set();
  for (let at = 0; at < queue.length || !hasSkills; at++) {
    if (at === queue.length) {
      hasSkills = true;
      for (const rel of everywhere.skills) {
        if (seen.has(rel)) continue;
        skills.add(rel);
        queue.push({ rel, link: rel, depth: 0, by: speaksFrom(rel) });
      }
      if (at === queue.length) break;
    }
    const { rel, link, depth, by } = queue[at];
    if (seen.has(rel)) {
      // Each folder that shares it may be the one that a line is about.
      const first = speaks.get(rel);
      if (link && link !== rel && first && !first.isRoot) first.places = [...new Set([...first.places, ...by.places])].slice(0, 30);
      continue;
    }
    seen.add(rel);
    speaks.set(rel, by);
    if (files.length >= MAX_FILES) {
      if (stat(root, rel)?.isFile()) overLimit.push(rel);
      continue;
    }
    const { text, error, isCut } = readText(root, rel);
    if (isCut) cut.push(rel);
    if (error) unreadable.push({ file: rel, reason: error });
    if (text === null) continue;
    files.push({ rel, text });
    if (depth < MAX_IMPORT_DEPTH) for (const r of new Set(imports(rel, text))) if (!seen.has(r)) queue.push({ rel: r, depth: depth + 1, by: importedBy(by, r) });
  }

  for (const p of extractDeclarations(files).paths) {
    if (!/\.mdc?$/i.test(p.ref)) continue;
    const rel = placesOf(p, from(p.file)).find((place) => stat(root, place)?.isFile());
    if (!rel || seen.has(rel)) continue;
    seen.add(rel);
    if (linked.length >= MAX_LINKED) {
      skippedDocs++;
      continue;
    }
    const { text } = readText(root, rel);
    if (text === null) continue;
    speaks.set(rel, importedBy(from(p.file), rel));
    linked.push({ rel, text, from: { file: p.file, line: p.line, value: null } });
  }
  const unread = [...overLimit, ...everywhere.unread.filter((rel) => !seen.has(rel))];
  return { files, linked, unreadable, cut, unread, skippedDocs, from, isSkill: (rel) => skills.has(rel) };
}
