// How much Claude Code reads at the start of every session in a repository,
// from https://code.claude.com/docs/en/memory. A number, with no opinion.
// Left out: what is above the repository, a person's own files, and what
// loads only when it is needed (skills, rules with `paths`, other folders).
import { posix } from "node:path";
import { insideRepo, namesIn, readText, realPlace, stat } from "./files.js";
import { readLines } from "./markdown.js";

const MAX_HOPS = 4;
const MAX_LINE = 10_000;
const MAX_FILES = 1000;
const MAX_LOOKS = 3000; // imports looked for: a hostile file can name any number
const MAX_BYTES = 4 * 1024 * 1024; // Claude Code skips what is larger

/** The text without the comments that Claude Code leaves out: those that start a line outside code. */
function withoutComments(text) {
  if (!text.includes("<!--")) return text;
  const kinds = kindsOf(text);
  let out = "";
  let from = 0;
  let start = 0;
  for (const [i, line] of text.split("\n").entries()) {
    if (start >= from && !kinds[i]?.fence && /^\s{0,3}<!--/.test(line)) {
      const end = text.indexOf("-->", start);
      if (end < 0) break;
      out += text.slice(from, start);
      from = end + 3;
    }
    start += line.length + 1;
  }
  return out + text.slice(from);
}

const linesOf = (text) => text.split(/\r?\n/).map((l) => l.slice(0, MAX_LINE));
const kindsOf = (text) => readLines(linesOf(text));

function countWords(text) {
  let n = 0;
  for (const word = /\S+/g; word.test(text); ) n++;
  return n;
}

/** The files that a text brings in with `@path`, outside code. */
function importsOf(rel, text) {
  if (!text.includes("@")) return [];
  const kinds = kindsOf(text);
  return linesOf(text).flatMap((line, i) =>
    kinds[i].fence || !line.includes("@")
      ? []
      : [...line.replace(/`[^`]*`/g, "").matchAll(/(?:^|\s)@((?:[^\s\\]|\\ )+)/g)].map(([, to]) =>
          posix.normalize(posix.join(posix.dirname(rel), to.replaceAll("\\ ", " "))),
        ),
  );
}

/** A rule without its header, or null when the header says which files it is for. */
function ruleText(text) {
  const [, header, rest] = text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/) ?? [];
  if (header === undefined) return text;
  return /^paths\s*:/m.test(header) ? null : rest;
}

/** @returns {{words: number, files: {file: string, words: number}[], isCut?: true}} `isCut` when there was more than it counts */
export function alwaysLoaded(root) {
  const files = [];
  const seen = new Set();
  const asked = new Set();
  let isCut = false;
  const add = (rel, hops, change = (text) => text) => {
    if (asked.has(rel) || !insideRepo(rel)) return;
    if (asked.size >= MAX_LOOKS + MAX_FILES || files.length >= MAX_FILES) {
      isCut = true;
      return;
    }
    asked.add(rel);
    const real = realPlace(root, rel);
    if (!real || seen.has(real)) return;
    seen.add(real);
    const size = stat(root, rel)?.size ?? 0;
    const text = size > MAX_BYTES ? null : change(readText(root, rel, MAX_BYTES).text ?? "");
    if (!text) return;
    const said = withoutComments(text);
    files.push({ file: rel, words: countWords(said) });
    if (hops < MAX_HOPS) for (const to of importsOf(rel, said)) add(to, hops + 1);
  };
  const own = ["CLAUDE.md", ".claude/CLAUDE.md", "CLAUDE.local.md"].filter((rel) => stat(root, rel)?.isFile());
  // Only without a CLAUDE.md does it read AGENTS.md.
  for (const rel of own.length > 0 ? own : ["AGENTS.md", ".claude/AGENTS.md"]) add(rel, 0);
  // The folders of rules may be links to a place that several projects share.
  const folders = [".claude/rules"];
  const entered = new Set();
  const rules = [];
  while (folders.length > 0 && entered.size < MAX_FILES) {
    const folder = folders.pop();
    const real = realPlace(root, folder);
    if (real === null || entered.has(real)) continue;
    entered.add(real);
    for (const name of namesIn(root, folder)) {
      const rel = `${folder}/${name}`;
      if (stat(root, rel)?.isDirectory()) folders.push(rel);
      else if (name.endsWith(".md")) rules.push(rel);
    }
  }
  if (folders.length > 0) isCut = true;
  for (const rel of rules.sort()) add(rel, 0, ruleText);
  return { words: files.reduce((n, f) => n + f.words, 0), files, ...(isCut && { isCut }) };
}
