// Reads what `git diff` prints: which files are new or gone, and enough to know
// the text that each one had before. Its contents are only compared, never shown.
import { unquote } from "./quotes.js";

const COLORS = /\x1b\[[0-9;]*[mK]/g; // eslint-disable-line no-control-regex
const SUBMODULE = /^Submodule (.+?) (?:[0-9a-f]{7,}\.{2,3}[0-9a-f]{7,}|contains \w+ content)/;
const UNTRACKED = /^\? (.+)$/; // as `git ls-files -ot` says it
const START = /^(?:\x1b\[[0-9;]*m)*(?:diff --(?:git|cc|combined) |Submodule .{1,1000} (?:[0-9a-f]{7,}\.{2,3}[0-9a-f]{7,}|contains ))/m; // eslint-disable-line no-control-regex
const HUNK = /^@@ -\d{1,9}(?:,(\d{1,9}))? \+(\d{1,9})(?:,(\d{1,9}))? @@/;

export const isDiff = (text) => text.startsWith("? ") || START.test(text);

/** Lines without the carriage return of Windows: a pipe may add or drop it. */
const linesOf = (text) => text.split("\n").map((l) => (l.endsWith("\r") ? l.slice(0, -1) : l));
const withoutMark = (line) => line.replace(/^\uFEFF/, "");

/**
 * The path in "a/x b/x", or null. Both sides are the same path; git can be told
 * to change the prefixes or leave them out, and the path can have spaces.
 */
function pathOf(header) {
  const middle = (header.length - 1) / 2;
  if (header[middle] === " " && header.slice(0, middle) === header.slice(middle + 1)) return unquote(header.slice(0, middle));
  const bare = (side) => unquote(side).replace(/^[^/]*\//, "");
  let tries = 0;
  for (let at = header.indexOf(" "); at > 0 && tries < 100; at = header.indexOf(" ", at + 1), tries++) {
    // The prefixes differ in a few letters, so the space is close to the middle.
    if (Math.abs(at - middle) > 40) continue;
    const [one, other] = [header.slice(0, at), header.slice(at + 1)].map(bare);
    if (one && one === other) return one;
  }
  return null;
}

/**
 * @returns {{files: Map<string, File>, isDoubtful: boolean, isUnreadable: boolean}} files by path:
 *   { isNew, isGone, isFolder, isLink, isUnknown, idBefore, id, hunks: {at, lines}[] }. `isUnknown` when the
 *   diff does not say line by line what changed; `isLink` when it was one; the ids are what git calls the
 *   contents before and after the change. New files that git does not follow can come first, as "? path"
 */
export function readDiff(text) {
  const files = new Map();
  let isDoubtful = false;
  let isUnreadable = false;
  let file = null;
  let isNameless = false;
  let hunk = null;
  let left = { old: 0, new: 0 };

  const open = (rel, more = {}) => {
    // Twice, as in the log of several commits: nobody knows what was there before both.
    if (files.has(rel)) isDoubtful = true;
    file = { isNew: false, isGone: false, isFolder: false, isLink: false, isUnknown: false, idBefore: null, id: null, hunks: [], ...more };
    files.set(rel, file);
  };
  const isCut = () => left.old > 0 || left.new > 0;
  const giveUp = () => {
    file.isUnknown = true;
    left = { old: 0, new: 0 };
  };
  const endHeader = () => {
    if (isNameless) isUnreadable = true;
    isNameless = false;
  };

  const isColored = text.startsWith("\x1b") || /\n\x1b\[[0-9;]*mdiff --/.test(text); // eslint-disable-line no-control-regex
  const lines = linesOf(isColored ? text.replace(COLORS, "") : text);
  if (lines.at(-1) === "") lines.pop();
  for (const l of lines) {
    if (l.startsWith("\\")) continue; // "\ No newline at end of file"
    if (isCut()) {
      const sign = l[0] ?? " "; // git can be told to cut the space of an empty line
      if (sign === "+" || sign === " ") left.new--;
      if (sign === "-" || sign === " ") left.old--;
      if ("+- ".includes(sign) && left.old >= 0 && left.new >= 0) {
        hunk.lines.push(l || " ");
        continue;
      }
      giveUp();
    }
    const submodule = l.match(SUBMODULE);
    const untracked = file || isNameless ? null : l.match(UNTRACKED);
    if (untracked) {
      open(unquote(untracked[1]).replace(/\/$/, ""), { isNew: true, isUnknown: true });
      file = null;
    } else if (l.startsWith("diff --git ")) {
      endHeader();
      const rel = pathOf(l.slice(11));
      if (rel === null) {
        // Two names: the lines that follow say them, or nobody does.
        isNameless = true;
        file = null;
      } else open(rel);
    } else if (/^diff --(cc|combined) /.test(l)) {
      endHeader();
      open(unquote(l.replace(/^diff --\w+ /, "")), { isUnknown: true });
    } else if (submodule) {
      endHeader();
      open(submodule[1], { isFolder: true, isUnknown: true, isNew: l.includes("(new submodule"), isGone: l.includes("(submodule deleted") });
    } else if (/^(rename|copy) (from|to) /.test(l)) {
      const [, what, way] = l.match(/^(\w+) (\w+) /);
      isNameless = false;
      const rel = unquote(l.slice(what.length + way.length + 2));
      if (way === "to") open(rel, { isNew: true });
      else if (what === "rename") open(rel, { isGone: true, isUnknown: true });
    } else if (!file) continue;
    else if (l.startsWith("new file mode ")) Object.assign(file, { isNew: true, isFolder: l.endsWith(" 160000") });
    else if (l.startsWith("deleted file mode ")) Object.assign(file, { isGone: true, isFolder: l.endsWith(" 160000"), isLink: l.endsWith(" 120000") });
    else if (l.startsWith("index ")) {
      const [, idBefore = null, id = null, mode] = l.match(/^index ([0-9a-f]{4,64})\.\.([0-9a-f]{4,64})(?: (\d+))?$/) ?? [];
      Object.assign(file, { idBefore, id, isLink: file.isLink || mode === "120000" });
    }
    else if (l.startsWith("Binary files ") || l === "GIT binary patch") file.isUnknown = true;
    else {
      const [, old = "1", at, now = "1"] = l.match(HUNK) ?? [];
      if (at === undefined) continue;
      left = { old: Number(old), new: Number(now) };
      hunk = { at: left.new === 0 ? Number(at) : Number(at) - 1, lines: [] };
      file.hunks.push(hunk);
    }
  }
  if (isCut()) giveUp();
  endHeader();
  return { files, isDoubtful, isUnreadable };
}

/** The text before the change, from the text of now ("" when the file is gone); null when they do not fit. */
export function textBefore({ isUnknown, hunks }, now) {
  if (isUnknown) return null;
  const lines = linesOf(now);
  const before = [];
  let at = 0;
  for (const hunk of hunks) {
    if (hunk.at < at || hunk.at > lines.length) return null;
    for (; at < hunk.at; at++) before.push(lines[at]);
    for (const l of hunk.lines) {
      const line = withoutMark(l.slice(1));
      if (l[0] !== "-" && withoutMark(lines[at++] ?? "") !== line) return null;
      if (l[0] !== "+") before.push(line);
    }
  }
  return [...before, ...lines.slice(at)].join("\n");
}

/** The line that `line` was before the change, or null when the change wrote it. */
export function lineBefore({ hunks }, line) {
  let moved = 0;
  for (const { at, lines } of hunks) {
    let now = at;
    if (line <= now) break;
    for (const l of lines) {
      if (l[0] !== "-") now++;
      if (l[0] === "+") moved--;
      if (l[0] === "-") moved++;
      if (now === line && l[0] !== "-") return l[0] === "+" ? null : line + moved;
    }
  }
  return line + moved;
}
