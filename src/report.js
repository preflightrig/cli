// Turns results into text or JSON. Values carry repository text: they are
// escaped here, in one place.
import { CODES } from "./codes.js";
import { shown, escapeJson } from "./untrusted.js";

const ANSI = { bold: 1, dim: 2, red: 31, green: 32, yellow: 33 };

function painter(color) {
  return (style, text) => (color ? `\x1b[${ANSI[style]}m${text}\x1b[0m` : text);
}

const MAX_PLACES = 5;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const place = ({ file, line }) => [file, line].filter((x) => x !== null).join(":");

const SCHEMA_VERSION = 1; // docs/agents.md says when it goes up
const MAX_ITEMS = 200;
const MAX_EXAMPLES = 3;
const UNREAD = "unread-instructions";
const LISTS = ["problems", "questions", "foundElsewhere", "review", "alreadyThere"];

/** The object as JSON with one item per line: short to read, and a diff shows what changed. */
function toJson(object) {
  const fields = Object.entries(object).map(([key, value]) => {
    const isList = Array.isArray(value) && value.length > 0;
    const text = isList ? `[\n${value.map((v) => `  ${JSON.stringify(v)}`).join(",\n")}\n]` : JSON.stringify(value);
    return `${JSON.stringify(key)}: ${text}`;
  });
  return escapeJson(`{\n${fields.join(",\n")}\n}\n`);
}

const header = (version) => ({ schemaVersion: SCHEMA_VERSION, tool: { name: "preflightrig", version } });

/** What was not checked, by reason: how many, and a few to look at. Files that were not read are all named. */
function byReason(items, isAll) {
  const reasons = new Map();
  for (const { code, file, line, value, places, also } of items) {
    if (!reasons.has(code)) reasons.set(code, { code, count: 0, examples: [] });
    const reason = reasons.get(code);
    reason.count++;
    if (isAll || reason.examples.length < (code === UNREAD ? MAX_ITEMS : MAX_EXAMPLES)) reason.examples.push({ file, line, value, ...(places && { places }), ...(isAll && also?.length > 0 && { also }) });
  }
  return [...reasons.values()];
}

export function formatJson({ version, root, verified, changed, notChecked, paths, loaded, maxWords = null, found, isAll = false, ...lists }) {
  const max = isAll ? Infinity : MAX_ITEMS;
  const present = LISTS.filter((name) => lists[name]);
  const left = present.map((name) => [name, lists[name].length - max]).filter(([, n]) => n > 0);
  const used = new Set(present.flatMap((name) => lists[name].map((i) => i.code)));
  return toJson({
    ...header(version),
    root,
    ...(verified && { verified }),
    ...(paths && { paths }),
    ...(loaded && { loaded: { ...loaded, ...(maxWords !== null && { limit: maxWords }), files: loaded.files.slice(0, max) } }),
    ...(changed && { changed }),
    ...Object.fromEntries(present.map((name) => [name, lists[name].slice(0, max)])),
    ...(isAll && { found }),
    notChecked: byReason(notChecked, isAll),
    ...(left.length > 0 && { omitted: Object.fromEntries(left) }),
    help: Object.fromEntries([...used].map((code) => [code, `${CODES[code].says} ${CODES[code].advice}`])),
  });
}

export const formatError = (version, code, message) => toJson({ ...header(version), error: { code, message } });

const headOf = (item) => [place(item), item.value].filter(Boolean).map(shown).join("  ");

/** One result: where and what, what it means, and what it is based on. */
function lines(item, mark, p) {
  const { says, advice } = CODES[item.code];
  const head = headOf(item);
  const evidence = item.evidence.map((e) => shown([place(e), e.value].filter(Boolean).join(" ")));
  const also = item.also.slice(0, MAX_PLACES).map((e) => shown(place(e))).join(", ");
  const more = item.also.length - MAX_PLACES;
  return [
    `${mark} ${head || says}`,
    `  ${head ? `${says} ` : ""}${advice}`,
    ...(also ? [`  ${p("dim", `Also at ${also}${more > 0 ? ` and ${more} more` : ""}`)}`] : []),
    ...(evidence.length > 0 ? [`  ${p("dim", `See ${evidence.join(" · ")}`)}`] : []),
  ];
}

function changeSummary({ problems, questions, review, alreadyThere = [], notChecked, changed }, p) {
  if (changed.paths + changed.outside === 0) return "The list was empty: nothing to check.";
  const counts = [
    [problems, "problem"],
    [questions, "question"],
    [review, "line"],
  ].map(([list, word]) => list.length > 0 && plural(list.length, word) + (word === "line" ? " to read again" : ""));
  const said = counts.filter(Boolean).join(", ");
  const outside = changed.outside > 0 ? ` Outside this folder: ${changed.outside}.` : "";
  const unchecked = notChecked.length > 0 ? ` Not checked: ${notChecked.length} (--json says why).` : "";
  const outcome = said ? p("bold", `${said}.`) : p("green", "No instructions to update.");
  const before = alreadyThere.length > 0 ? ` Already there before this change: ${alreadyThere.length}.` : "";
  return `${outcome} Changed: ${plural(changed.paths, "file")}.${before}${outside}${unchecked}`;
}

/** What Claude Code reads in every session, and the limit that the project put, if it did. */
function loadedLine({ loaded, maxWords }, p) {
  if (!loaded || loaded.words === 0) return false;
  const files = loaded.files.slice(0, MAX_PLACES).map((f) => `${shown(f.file)} ${f.words}`).join(", ");
  const more = loaded.files.length > MAX_PLACES ? ` and ${loaded.files.length - MAX_PLACES} more` : "";
  const over = maxWords !== null && maxWords !== undefined && loaded.words > maxWords;
  const text = `Claude Code always loads ${loaded.isCut ? "more than " : ""}${plural(loaded.words, "word")}: ${files}${more}.`;
  return over ? `${text} ${p("bold", `That is over the limit of ${maxWords}.`)}` : text;
}

/** One line: the outcome, what was found, and what was left out. */
function summary(report, p) {
  if (report.changed) return changeSummary(report, p);
  const { verified, problems, questions, foundElsewhere, notChecked, paths } = report;
  const isMostlyOut = paths.leftOut > paths.checked;
  const counts = [problems.length > 0 && plural(problems.length, "problem"), questions.length > 0 && plural(questions.length, "question")];
  const outcome =
    problems.length + questions.length === 0
      ? p("green", "No problems or questions.")
      : p("bold", `${counts.filter(Boolean).join(", ")}.`);

  const inPlace = [
    [verified.paths, "path"],
    [verified.scripts, "script"],
    [verified.specs, "spec folder"],
  ].filter(([n]) => n > 0);
  const undeclared = notChecked.filter((i) => i.code.endsWith("-not-declared"));
  const unread = notChecked.filter((i) => i.code === UNREAD).length;
  const others = notChecked.length - undeclared.length - unread;
  return [
    isMostlyOut &&
      p("bold", `Checked ${paths.checked} of ${paths.checked + paths.leftOut} paths. ${paths.leftOut} ${paths.leftOut === 1 ? "is" : "are"} left out. The most common reason: ${CODES[paths.reason].says}.`),
    outcome,
    inPlace.length > 0 && `Found as stated: ${inPlace.map(([n, word]) => plural(n, word)).join(", ")}.`,
    foundElsewhere.length > 0 && `Found in another folder: ${foundElsewhere.length} (--json says where).`,
    undeclared.length > 0 && `Not declared: ${undeclared.map((i) => CODES[i.code].says).join(", ")}.`,
    unread > 0 && `Instruction files not read: ${unread}.`,
    others > 0 && `Not checked: ${others} (--json says why).`,
    loadedLine(report, p),
  ]
    .filter(Boolean)
    .join(" ");
}

export function formatText(report, { color = false } = {}) {
  const p = painter(color);
  const out = [
    ...report.problems.map((i) => lines(i, p("red", "✗"), p)),
    ...report.questions.map((i) => lines(i, p("yellow", "?"), p)),
    ...(report.review ?? []).map((i) => lines(i, p("bold", "→"), p)),
    ...(report.alreadyThere?.length > 0 ? [report.alreadyThere.slice(0, MAX_PLACES).map((i) => p("dim", `· ${headOf(i)}`))] : []),
  ].flatMap((l) => [...l, ""]);
  const isOver = report.maxWords !== null && report.maxWords !== undefined && report.loaded?.words > report.maxWords;
  const isOnlyAsked = !isOver && report.questions.length > 0 && report.problems.length === 0 && !report.isStrict;
  const note = isOnlyAsked ? " Questions do not make it fail; with --strict they do." : "";
  return `${[...out, summary(report, p) + note].join("\n")}\n`;
}
