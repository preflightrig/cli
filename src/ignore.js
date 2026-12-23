// What git leaves out of the repository: .gitignore patterns and submodules.
// Patterns are compared folder by folder, never as regular expressions, so a
// hostile file cannot make them slow.
import { posix } from "node:path";
import { readText } from "./files.js";

const MAX_PATTERNS = 500;

/** True when `name` fits a pattern with * and ?, in time proportional to both. */
function fits(name, pattern) {
  let n = 0;
  let p = 0;
  let star = -1;
  let from = 0;
  while (n < name.length) {
    if (pattern[p] === "*") {
      star = p++;
      from = n;
    } else if (p < pattern.length && (pattern[p] === "?" || pattern[p] === name[n])) {
      p++;
      n++;
    } else if (star >= 0) {
      p = star + 1;
      n = ++from;
    } else {
      return false;
    }
  }
  while (pattern[p] === "*") p++;
  return p === pattern.length;
}

function readRules(root, folder) {
  const rules = { literal: new Set(), patterns: [], kept: [] };
  for (const raw of (readText(root, posix.join(folder, ".gitignore")).text ?? "").split("\n")) {
    let line = raw.trim();
    const isKept = line.startsWith("!");
    if (isKept) line = line.slice(1);
    line = line.replace(/^\*\*\//, "").replace(/\/\*\*$/, "/*").replace(/\/$/, "");
    // [a-z] and ** in the middle are rare; leaving them out only means asking.
    if (!line || line.startsWith("#") || line.includes("[") || line.includes("**")) continue;
    const anchored = line.includes("/");
    line = line.replace(/^\//, "");
    if (!isKept && !/[*?]/.test(line)) rules.literal.add(anchored ? `/${line}` : line);
    else if (rules.patterns.length + rules.kept.length < MAX_PATTERNS) {
      (isKept ? rules.kept : rules.patterns).push({ anchored, segments: line.split("/") });
    }
  }
  return rules;
}

/** True when the rule covers the path itself or a folder that contains it. */
function covers({ anchored, segments }, parts) {
  const last = anchored ? 0 : parts.length - segments.length;
  for (let at = 0; at <= last; at++) {
    if (parts.length >= segments.length && segments.every((s, i) => fits(parts[at + i], s))) return true;
  }
  return false;
}

/** Tells whether git ignores a path, from the .gitignore of its folder and those above. */
export function gitignored(root) {
  const read = new Map();
  return (rel) => {
    const parts = rel.split("/");
    return parts.some((_, depth) => {
      const folder = parts.slice(0, depth).join("/") || ".";
      if (!read.has(folder)) read.set(folder, readRules(root, folder));
      const { literal, patterns, kept } = read.get(folder);
      const inside = parts.slice(depth);
      if (kept.some((r) => covers(r, inside))) return false;
      return (
        inside.some((part, i) => literal.has(part) || literal.has(`/${inside.slice(0, i + 1).join("/")}`)) ||
        patterns.some((r) => covers(r, inside))
      );
    });
  };
}

/** The folders that .gitmodules fills from other repositories. */
export function submodules(root) {
  const text = readText(root, ".gitmodules").text ?? "";
  return text.split("\n").flatMap((l) => l.match(/^\s*path\s*=\s*(\S.*)$/)?.[1].trim() ?? []);
}
