import { columns } from "./tube.js";
import { terminal, ROWS } from "./term.js";
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(";"), out = process.stdout, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const slow = process.argv.includes("--slow") ? 4 : 1, list = process.argv.slice(2).filter((a) => a[0] !== "-");
const frame = (t, r) => terminal(t, r, 1).map((row, i) => "\x1b[2K" + row.map(([c, f, b, w]) => `${w ? "\x1b[1m" : ""}${f ? `\x1b[38;2;${rgb(f)}m` : ""}${b ? `\x1b[48;2;${rgb(b)}m` : ""}${c}\x1b[0m`).join("") + "    " + columns(t, r, 1)[i].map(([s, c, b]) => `${b ? "\x1b[1m" : ""}${c ? `\x1b[38;2;${rgb(c)}m` : ""}${s}\x1b[0m`).join("")).join("\n");
process.on("SIGINT", () => { out.write("\x1b[?25h\n"); process.exit(130); });
out.write("\x1b[?25l");
for (const r of list.length ? list : ["pass", "problem", "question"]) {
  const t0 = Date.now(); let t = 0, first = true;
  while (t < 1650) { t = Math.min(1650, (Date.now() - t0) / slow); out.write((first ? "\n" : `\x1b[${ROWS - 1}A\r`) + frame(t, r)); first = false; await wait(33); }
  out.write("\n"); await wait(500);
}
out.write("\x1b[?25h");
