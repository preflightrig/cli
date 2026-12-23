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

export function formatJson(report) {
  return escapeJson(`${JSON.stringify(report, null, 2)}\n`);
}

/** One result: where and what, what it means, and what it is based on. */
function lines(item, mark, p) {
  const { says, advice } = CODES[item.code];
  const head = [place(item), item.value].filter(Boolean).map(shown).join("  ");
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

function changeSummary({ problems, questions, review, changed }, p) {
  const counts = [
    [problems, "problem"],
    [questions, "question"],
    [review, "line"],
  ].map(([list, word]) => list.length > 0 && plural(list.length, word) + (word === "line" ? " to read again" : ""));
  const said = counts.filter(Boolean).join(", ");
  const outside = changed.outside > 0 ? ` Outside this folder: ${changed.outside}.` : "";
  const outcome = said ? p("bold", `${said}.`) : p("green", "No instructions to update.");
  return `${outcome} Changed: ${plural(changed.paths, "file")}.${outside}`;
}

/** One line: the outcome, what was found, and what was left out. */
function summary({ verified, problems, questions, notChecked, review = [], changed }, p) {
  if (changed) return changeSummary({ problems, questions, review, changed }, p);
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
  const others = notChecked.length - undeclared.length;
  return [
    outcome,
    inPlace.length > 0 && `Found as stated: ${inPlace.map(([n, word]) => plural(n, word)).join(", ")}.`,
    undeclared.length > 0 && `Not declared: ${undeclared.map((i) => CODES[i.code].says).join(", ")}.`,
    others > 0 && `Not checked: ${others} (--json lists them).`,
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
  ].flatMap((l) => [...l, ""]);
  return `${[...out, summary(report, p)].join("\n")}\n`;
}
