// Text that comes from the analysed repository is data. These helpers keep it
// from acting on a terminal, hiding from a person, or flooding the reader.

/** Longest repository value shown, in UTF-16 units, the cut mark included. */
export const MAX_VALUE = 300;
const CUT = "… (cut)";

// Control characters and line breaks; format characters (direction marks,
// zero-width, invisible tags); lone surrogates; and characters drawn as nothing,
// which can hide data. One emoji selector right after its emoji is ordinary text.
const UNSAFE =
  /(?!(?<=\p{Extended_Pictographic})\ufe0f)[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}\p{Default_Ignorable_Code_Point}\u2800]/gu;

const hex4 = (unit) => `\\u${unit.toString(16).padStart(4, "0")}`;

/** `text` on one line, with unsafe characters written out, e.g. \u001b or \u{e0041}. */
export function visible(text) {
  return String(text).replace(UNSAFE, (c) => {
    const code = c.codePointAt(0);
    return code > 0xffff ? `\\u{${code.toString(16)}}` : hex4(code);
  });
}

/** `text` cut to MAX_VALUE, saying so. Never splits a character. */
export function clip(text) {
  const s = String(text);
  if (s.length <= MAX_VALUE) return s;
  return s.slice(0, MAX_VALUE - CUT.length).replace(/[\ud800-\udbff]$/, "") + CUT;
}

/** `text` for a terminal: visible, within the limit, and without gaps that push it to a new row. */
export const shown = (text) => clip(visible(text).replace(/\p{Zs}{2,}/gu, " "));

/** The same JSON, with unsafe characters inside strings as \uXXXX escapes. */
export function escapeJson(json) {
  // Line feeds in serialised JSON are always layout: inside a string they are already "\n".
  return json.replace(UNSAFE, (c) =>
    c === "\n" ? c : [...Array(c.length).keys()].map((i) => hex4(c.charCodeAt(i))).join(""),
  );
}
