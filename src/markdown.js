// Just enough Markdown to tell a live link from an example of one: fences,
// code spans, comments and link targets. Every function takes time
// proportional to the text, whatever the text is.

const spaces = (n) => " ".repeat(n);

/**
 * `line` with its code spans blanked, so positions stay the same. `open` is the
 * size of a span that began on the line before; the result's `open`, of one
 * that may go on in the next.
 */
export function blankCode(line, open = 0) {
  const runs = [...line.matchAll(/`+/g)].map((m) => ({ at: m.index, end: m.index + m[0].length, size: m[0].length }));
  const lastOf = new Map(runs.map((run, i) => [run.size, i]));
  const next = new Map();
  let out = "";
  let from = 0;
  let begin = 0;
  if (open && lastOf.has(open)) {
    begin = runs.findIndex((run) => run.size === open) + 1;
    from = runs[begin - 1].end;
    out = spaces(from);
  }
  let left = 0;
  for (let i = begin; i < runs.length; i++) {
    const { at, size } = runs[i];
    if (at < from) continue;
    if (lastOf.get(size) <= i) {
      left ||= size;
      continue;
    }
    let close = Math.max(next.get(size) ?? 0, i + 1);
    while (runs[close].size !== size) close++;
    next.set(size, close);
    out += line.slice(from, at) + spaces(runs[close].end - at);
    from = runs[close].end;
  }
  return { text: out + line.slice(from), open: left };
}

const FENCE = /^([\s>]*)((?:[-*+]|\d{1,9}[.)])\s+)?(`{3,}|~{3,})(.*)$/;
// What a person or an agent marks as an example, and HTML that shows text as it is.
const OPENS = /<!--|<(examples?|pre|code)(?:\s[^<>]{0,200})?>/i;

/**
 * What each line is: { fence: "open" | "in" | "close" | null, live, text, isHidden }.
 * `text` is the line without comments, examples and indented code; `live`, also
 * without code spans: where a link works. Positions are those of the line.
 */
export function readLines(lines) {
  const all = lines.map((l) => l.toLowerCase());
  const lastWith = new Map();
  const closesLater = (mark, i, from) => {
    if (!lastWith.has(mark)) lastWith.set(mark, all.findLastIndex((l) => l.includes(mark)));
    return lastWith.get(mark) > i || all[i].includes(mark, from);
  };
  const frontMatter = lines[0]?.trimEnd() === "---" ? lines.findIndex((l, i) => i > 0 && l.trimEnd() === "---") : -1;
  let fence = null;
  let hiddenUntil = null;
  let inList = false;
  let openSpan = 0;
  return lines.map((line, i) => {
    if (i <= frontMatter) return { fence: null, live: "", text: "", isHidden: false };
    if (!hiddenUntil) {
      const [, before = "", item, mark, info] = line.match(FENCE) ?? [];
      // A fence in a quote ends with the quote.
      if (fence?.inQuote && !/^\s*>/.test(line)) fence = null;
      if (fence) {
        const closes = mark && !item && mark[0] === fence.mark[0] && mark.length >= fence.mark.length && !info.trim();
        if (closes) fence = null;
        return { fence: closes ? "close" : "in", live: "", text: "", isHidden: false };
      }
      if (mark && !(mark[0] === "`" && info.includes("`"))) {
        fence = { mark, inQuote: before.includes(">") };
        if (item) inList = true;
        return { fence: "open", live: "", text: "", isHidden: false };
      }
    }
    // A span goes on in the next line only if it closes there.
    const goesOn = openSpan && line.trim() && blankCode(line, openSpan);
    const code = hiddenUntil ? { text: line, open: 0 } : goesOn || blankCode(line);
    openSpan = code.open;
    const isCode = (at) => code.text[at] === " " && line[at] !== " ";
    let live = "";
    let text = "";
    let at = 0;
    let isHidden = Boolean(hiddenUntil);
    while (at < line.length) {
      const rest = code.text.slice(at);
      let end;
      if (hiddenUntil) {
        const found = all[i].indexOf(hiddenUntil, at);
        end = found < 0 ? line.length : found + hiddenUntil.length;
        live += spaces(end - at);
        text += spaces(end - at);
        if (found >= 0) hiddenUntil = null;
      } else {
        const m = rest.match(OPENS);
        const mark = m && (m[1] ? `</${m[1].toLowerCase()}>` : "-->");
        const opens = m && !isCode(at + m.index) && closesLater(mark, i, at + m.index + m[0].length);
        end = opens ? at + m.index : m ? at + m.index + m[0].length : line.length;
        live += code.text.slice(at, end);
        text += line.slice(at, end);
        if (opens) {
          hiddenUntil = mark;
          isHidden = true;
        }
      }
      at = end;
    }
    if (/^[\s>]*([-*+]|\d+[.)])\s/.test(line)) inList = true;
    else if (/^\S/.test(line)) inList = false;
    // Four spaces make code, except inside a list, where they continue the item.
    if (!inList && /^( {4}|\t)/.test(line)) return { fence: null, live: "", text: "", isHidden: true };
    return { fence: null, live, text, isHidden };
  });
}

const MAX_TARGET = 500;
const MAX_UNREAD = 20;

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

/** The link targets in the live text of a line, { target, at }; target is null for one that cannot be read. */
export function linkTargets(live) {
  const targets = [];
  let unread = 0;
  for (let at = live.indexOf("]("); at >= 0 && unread < MAX_UNREAD; at = live.indexOf("](", at + 2)) {
    const open = live.slice(Math.max(0, at - MAX_TARGET), at).lastIndexOf("[");
    if (live[at - 1] === "\\" || open < 0 || live[Math.max(0, at - MAX_TARGET) + open - 1] === "\\") continue;
    const target = targetAt(live, at + 2);
    if (target === null) unread++;
    targets.push({ target, at });
  }
  const definition = live.match(/^ {0,3}\[[^\]^][^\]]{0,200}\]:\s{0,9}(<[^>]{1,500}>|\S{1,500})\s*(?:"[^"]*"|'[^']*'|\([^()]*\))?\s*$/);
  if (definition) targets.push({ target: definition[1].replace(/^<|>$/g, ""), at: 0 });
  return targets;
}
