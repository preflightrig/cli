import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Creates a throwaway repo in the OS temp dir.
 * Keys are relative paths; a key ending in "/" creates an empty folder.
 */
export function makeRepo(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "preflightrig-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    if (rel.endsWith("/")) {
      fs.mkdirSync(full, { recursive: true });
      continue;
    }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content));
  }
  return root;
}

export function removeRepo(root) {
  fs.rmSync(root, { recursive: true, force: true });
}

/** Example repos shared by unit and CLI tests. */
export const fixtures = {
  empty: {},
  complete: {
    "AGENTS.md": "# Rules\n",
    "specs/login.md": "# Login\n",
    "package.json": { scripts: { test: "node --test" } },
    "eslint.config.js": "export default [];\n",
  },
  npmInitPlaceholder: {
    "package.json": {
      scripts: { test: 'echo "Error: no test specified" && exit 1' },
    },
  },
};
