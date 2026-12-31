// How much Claude Code reads at the start of every session in a repository,
// from https://code.claude.com/docs/en/memory. A number, with no opinion.
// Left out: what is above the repository, a person's own files, and what
// loads only when it is needed (skills, rules with `paths`, other folders).
import { posix } from "node:path";
import { filesIn, insideRepo, readText, realPlace } from "./files.js";
import { readLines } from "./markdown.js";

const MAX_HOPS = 4;
const MAX_LINE = 10_000;
const MAX_IMPORTS = 200;

/** The text without the comments that Claude Code leaves out: those that start a line outside code. */
function withoutComments(text) {
  const kinds = readLines(text.split(/\r?\n/).map((l) => l.slice(0, MAX_LINE)));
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

const countWords = (text) => text.match(/\S+/g)?.length ?? 0;

/** The files that a text brings in with `@path`, outside code. */
function importsOf(rel, text) {
  const lines = text.split(/\r?\n/).map((l) => l.slice(0, MAX_LINE));
  const kinds = readLines(lines);
  return lines.flatMap((line, i) =>
    kinds[i].fence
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

/** @returns {{words: number, files: {file: string, words: number}[]}} */
export function alwaysLoaded(root) {
  const files = [];
  const seen = new Set();
  const add = (rel, hops, change = (text) => text) => {
    const real = insideRepo(rel) ? realPlace(root, rel) : null;
    if (!real || seen.has(real) || seen.size >= MAX_IMPORTS) return;
    const text = change(readText(root, rel).text ?? "");
    if (!text) return;
    seen.add(real);
    const said = withoutComments(text);
    files.push({ file: rel, words: countWords(said) });
    if (hops < MAX_HOPS) for (const to of importsOf(rel, said)) add(to, hops + 1);
  };
  for (const rel of ["CLAUDE.md", ".claude/CLAUDE.md", "CLAUDE.local.md"]) add(rel, 0);
  if (files.length === 0) add("AGENTS.md", 0);
  for (const rel of filesIn(root, ".claude/rules", (f) => f.endsWith(".md"), 1000).sort()) add(rel, 0, ruleText);
  return { words: files.reduce((n, f) => n + f.words, 0), files };
}
