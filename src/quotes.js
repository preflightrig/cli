/** Undoes the quotes git puts around unusual names: "a\\303\\261o.js". */
export function unquote(line) {
  if (!/^".*"$/.test(line)) return line;
  const bytes = [];
  const body = Buffer.from(line.slice(1, -1), "utf8").toString("latin1");
  const named = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11 };
  for (const [, octal, char, plain] of body.matchAll(/\\([0-7]{3})|\\(.)|([^\\])/gs)) {
    bytes.push(octal ? parseInt(octal, 8) : char ? (named[char] ?? char.charCodeAt(0)) : plain.charCodeAt(0));
  }
  return Buffer.from(bytes).toString("utf8");
}
