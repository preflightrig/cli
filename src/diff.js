// Reads what `git diff` prints: which lines of each file are new, and enough to
// know the text a file had before. Its contents are only compared, never shown.
import { unquote } from "./quotes.js";

const START = /^(?:\x1b\[[0-9;]*m)*diff --(?:git|cc|combined) /m; // eslint-disable-line no-control-regex
const COLOR = /\x1b\[[0-9;]*[mK]/g; // eslint-disable-line no-control-regex
const HUNK = /^@@ -\d{1,9}(?:,(\d{1,9}))? \+(\d{1,9})(?:,(\d{1,9}))? @@/;

export const isDiff = (text) => START.test(text);

/** Lines without the carriage return of Windows: a pipe may add or drop it. */
export const linesOf = (text) => text.split("\n").map((l) => (l.endsWith("\r") ? l.slice(0, -1) : l));

/**
 * The path in "a/x b/x". Both halves are the same path, with prefixes that git
 * can be told to change or leave out, so the middle is always the space between.
 */
function pathOf(header) {
  const half = (header.length - 1) / 2;
  const [one, other] = [unquote(header.slice(0, half)), unquote(header.slice(half + 1))];
  return one === other ? one : other.replace(/^\w\//, "");
}

/**
 * @returns {Map<string, {isUnknown: boolean, added: Map<number, string>, hunks: {at: number, lines: string[]}[]}>}
 *          by path. `isUnknown` when the diff does not say line by line what changed
 */
export function readDiff(text) {
  const files = new Map();
  let file = null;
  let hunk = null;
  let left = { old: 0, new: 0 };
  let line = 0;

  const open = (rel, isUnknown) => {
    // Twice, as in the log of several commits: the lines of the first are not those on disk.
    file = { isUnknown: isUnknown || files.has(rel), added: new Map(), hunks: [] };
    files.set(rel, file);
  };
  const isCut = () => left.old > 0 || left.new > 0;
  const giveUp = () => {
    if (file) file.isUnknown = true;
    left = { old: 0, new: 0 };
  };

  const lines = linesOf(text.includes("\x1b") ? text.replace(COLOR, "") : text);
  if (lines.at(-1) === "") lines.pop();
  for (const l of lines) {
    if (l.startsWith("\\")) continue; // "\ No newline at end of file"
    if (isCut()) {
      const sign = l[0] ?? " "; // some tools cut the space of an empty line
      if (sign === "+" || sign === " ") left.new--;
      if (sign === "-" || sign === " ") left.old--;
      if ("+- ".includes(sign) && left.old >= 0 && left.new >= 0) {
        hunk.lines.push(l || " ");
        if (sign === "+") file.added.set(line, l.slice(1));
        if (sign !== "-") line++;
        continue;
      }
      giveUp();
    }
    if (l.startsWith("diff --git ")) open(pathOf(l.slice(11)), false);
    else if (/^diff --(cc|combined) /.test(l)) open(unquote(l.replace(/^diff --\w+ /, "")), true);
    else if (!file) continue;
    else if (/^rename from /.test(l)) {
      // The header has two paths of different length: these lines have them whole.
      const last = [...files.keys()].at(-1);
      if (files.get(last) === file) files.delete(last);
      open(unquote(l.slice(12)), true);
    } else if (l.startsWith("rename to ") || l.startsWith("copy to ")) {
      if (l.startsWith("copy")) files.delete([...files.keys()].at(-1));
      open(unquote(l.replace(/^\w+ to /, "")), true);
    } else if (l.startsWith("Binary files ") || l === "GIT binary patch") file.isUnknown = true;
    else {
      const [, old = "1", at, now = "1"] = l.match(HUNK) ?? [];
      if (at === undefined) continue;
      left = { old: Number(old), new: Number(now) };
      line = Number(at);
      hunk = { at: left.new === 0 ? line : line - 1, lines: [] };
      file.hunks.push(hunk);
    }
  }
  if (isCut()) giveUp();
  return files;
}

/** The text before the change, from the text of now; null when they do not fit. */
export function textBefore({ isUnknown, hunks }, now) {
  if (isUnknown) return null;
  const lines = linesOf(now);
  const before = [];
  let at = 0;
  for (const hunk of hunks) {
    if (hunk.at < at || hunk.at > lines.length) return null;
    for (; at < hunk.at; at++) before.push(lines[at]);
    for (const l of hunk.lines) {
      if (l[0] !== "-" && lines[at++] !== l.slice(1)) return null;
      if (l[0] !== "+") before.push(l.slice(1));
    }
  }
  return [...before, ...lines.slice(at)].join("\n");
}
