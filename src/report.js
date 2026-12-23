// Turns check results into text (for people) or JSON (for machines).
// `found` and `evidence` carry repository text: they are escaped here, in one place.
import { visible, shown, escapeJson } from "./untrusted.js";

export const SITE = "https://galacalero.com";
export const CONTRACT_URL = "https://github.com/preflightrig/cli#the-contract";

const ANSI = { bold: 1, dim: 2, red: 31, green: 32, yellow: 33, cyan: 36 };
const MARK = { verified: ["green", "✓"], detected: ["yellow", "~"], missing: ["red", "✗"] };

function painter(color) {
  return (style, text) => (color ? `\x1b[${ANSI[style]}m${text}\x1b[0m` : text);
}

export function toReport({ version, root, checks }) {
  const count = (s) => checks.filter((c) => c.status === s).length;
  return {
    version,
    root,
    passed: checks.filter((c) => c.ok).length,
    total: checks.length,
    summary: { verified: count("verified"), detected: count("detected"), missing: count("missing") },
    checks,
  };
}

export function formatJson(report) {
  return escapeJson(`${JSON.stringify(report, null, 2)}\n`);
}

export function formatText(report, { color = false } = {}) {
  const p = painter(color);
  const width = Math.max(...report.checks.map((c) => c.title.length));
  const lines = ["", `${p("bold", "preflightrig check")} ${p("dim", `v${report.version} · ${visible(report.root)}`)}`, ""];

  for (const c of report.checks) {
    const [style, mark] = MARK[c.status];
    const found = shown(c.found ?? "missing");
    lines.push(`  ${p(style, mark)} ${c.title.padEnd(width)}  ${c.status === "missing" ? p("red", found) : found}`);
    if (c.evidence.length > 0) lines.push(`      ${p("dim", c.evidence.map(shown).join(" · "))}`);
    if (c.hint) lines.push(`    ${p("cyan", "→")} ${visible(c.hint)}`);
  }

  const { verified, detected, missing } = report.summary;
  const summary = `${verified} verified · ${detected} detected · ${missing} missing`;
  lines.push("", p("bold", verified === report.total ? p("green", summary) : summary));
  lines.push(
    p("dim", "preflightrig checks what the instructions declare and what exists; it cannot tell whether your team follows them."),
  );
  lines.push(p("dim", `How to declare things so they verify: ${CONTRACT_URL}`));
  lines.push(p("dim", `Why these checks, and what comes next: ${SITE}`), "");
  return lines.join("\n");
}
