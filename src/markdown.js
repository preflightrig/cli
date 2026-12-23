// Just enough Markdown to tell a live link from an example of one: fences,
// code spans, comments and link targets. Every function takes time
// proportional to the text, whatever the text is.

/** `line` with the inside of its code spans blanked, so positions stay the same. */
export function blankCode(line) {
  const runs = [...line.matchAll(/`+/g)].map((m) => ({ at: m.index, size: m[0].length }));
  const bySize = new Map();
  for (const run of runs) bySize.set(run.size, [...(bySize.get(run.size) ?? []), run.at]);
  let out = "";
  let from = 0;
  for (const { at, size } of runs) {
    if (at < from) continue;
    const later = bySize.get(size);
    while (later.length > 0 && later[0] <= at) later.shift();
    if (later.length === 0) continue;
    const end = later[0] + size;
    out += line.slice(from, at) + " ".repeat(end - at);
    from = end;
  }
  return out + line.slice(from);
}

/**
 * What each line is: { fence: "open" | "in" | "close" | null, live, hasComment }.
 * `live` is the text where a link works; "" in code blocks and comments.
 */
export function readLines(lines) {
  const lastClose = lines.findLastIndex((l) => l.includes("-->"));
  let fence = null;
  let inComment = false;
  let inList = false;
  return lines.map((line, i) => {
    const [, mark, info] = line.match(/^[\s>]*(`{3,}|~{3,})(.*)$/) ?? [];
    if (!inComment && fence) {
      const closes = mark && mark[0] === fence[0] && mark.length >= fence.length && !info.trim();
      if (closes) fence = null;
      return { fence: closes ? "close" : "in", live: "", hasComment: false };
    }
    if (!inComment && mark && !(mark[0] === "`" && info.includes("`"))) {
      fence = mark;
      return { fence: "open", live: "", hasComment: false };
    }
    let rest = inComment ? line : blankCode(line);
    let live = "";
    let hasComment = inComment;
    while (rest) {
      const at = rest.indexOf(inComment ? "-->" : "<!--");
      if (at < 0 || (!inComment && i >= lastClose && !rest.includes("-->", at))) {
        live += inComment ? " ".repeat(rest.length) : rest;
        break;
      }
      const end = at + (inComment ? 3 : 4);
      live += inComment ? " ".repeat(end) : rest.slice(0, at) + "    ";
      rest = rest.slice(end);
      inComment = !inComment;
      hasComment = true;
    }
    if (/^[\s>]*([-*+]|\d+[.)])\s/.test(line)) inList = true;
    else if (/^\S/.test(line)) inList = false;
    // Four spaces make code, except inside a list, where they continue the item.
    if (!inList && /^( {4}|\t)/.test(line)) live = "";
    return { fence: null, live, hasComment };
  });
}

const MAX_TARGET = 1000;

/** The target that begins at `from`, just after "](", or null when it does not end as a link does. */
function targetAt(line, from) {
  const text = line.slice(from, from + MAX_TARGET).trimStart();
  let target;
  let rest;
  if (text.startsWith("<")) {
    const end = text.indexOf(">");
    if (end < 0) return null;
    target = text.slice(1, end);
    rest = text.slice(end + 1);
  } else {
    let depth = 0;
    let i = 0;
    for (; i < text.length && !/\s/.test(text[i]); i++) {
      if (text[i] === "(") depth++;
      if (text[i] === ")" && depth-- === 0) break;
    }
    target = text.slice(0, i);
    rest = text.slice(i);
  }
  return /^\s*("[^"]*"|'[^']*'|\([^()]*\))?\s*\)/.test(rest) ? target : null;
}

/** The link targets in the live text of a line; null for one that cannot be read. */
export function linkTargets(live) {
  const targets = [];
  for (let at = live.indexOf("]("); at >= 0; at = live.indexOf("](", at + 2)) {
    const open = live.slice(Math.max(0, at - MAX_TARGET), at).lastIndexOf("[");
    if (open < 0 || live[Math.max(0, at - MAX_TARGET) + open - 1] === "\\") continue;
    targets.push(targetAt(live, at + 2));
  }
  const definition = live.match(/^ {0,3}\[[^\]]{1,200}\]:\s{0,9}(<[^>]{1,1000}>|\S{1,1000})/);
  if (definition) targets.push(definition[1].replace(/^<|>$/g, ""));
  return targets;
}
