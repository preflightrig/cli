// Turns check results into text (for people) or JSON (for machines).
export const SITE = "https://galacalero.com";

const ANSI = { bold: 1, dim: 2, red: 31, green: 32, cyan: 36 };

function painter(color) {
  return (style, text) => (color ? `\x1b[${ANSI[style]}m${text}\x1b[0m` : text);
}

export function toReport({ version, root, checks }) {
  return {
    version,
    root,
    passed: checks.filter((c) => c.ok).length,
    total: checks.length,
    checks,
  };
}

export function formatJson(report) {
  return `${JSON.stringify(report, null, 2)}\n`;
}

export function formatText(report, { color = false } = {}) {
  const p = painter(color);
  const width = Math.max(...report.checks.map((c) => c.title.length));
  const lines = ["", `${p("bold", "preflightrig check")} ${p("dim", `v${report.version} · ${report.root}`)}`, ""];

  for (const c of report.checks) {
    const title = c.title.padEnd(width);
    if (c.ok) {
      lines.push(`  ${p("green", "✓")} ${title}  ${p("dim", c.found)}`);
    } else {
      lines.push(`  ${p("red", "✗")} ${title}  ${p("red", "missing")}`);
      lines.push(`    ${p("cyan", "→")} ${c.hint}`);
    }
  }

  const all = report.passed === report.total;
  const summary = `${report.passed}/${report.total} checks passed`;
  lines.push("", `${p("bold", all ? p("green", summary) : summary)}`);
  lines.push(p("dim", `Why these four, and what comes next: ${SITE}`), "");
  return lines.join("\n");
}
