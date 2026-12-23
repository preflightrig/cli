import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const LINK = Symbol("link");

/** Value for makeRepo: creates a symlink to `target` instead of a file. */
export const link = (target) => ({ [LINK]: target });

/**
 * chmod 000 cannot make a file unreadable for root, or at all on Windows
 * (there it only toggles the read-only flag), so permission tests skip there.
 */
export const skipAsRoot =
  (process.platform === "win32" && "Windows has no POSIX read permission") ||
  (process.getuid?.() === 0 && "root ignores file permissions");

/**
 * Creates a throwaway repo in the OS temp dir.
 * Keys are relative paths; a key ending in "/" creates an empty folder.
 * A value made with link() creates a symlink; a Buffer is written as raw bytes.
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
    if (content?.[LINK]) {
      fs.symlinkSync(content[LINK], full);
      continue;
    }
    const raw = typeof content === "string" || Buffer.isBuffer(content);
    fs.writeFileSync(full, raw ? content : JSON.stringify(content));
  }
  return root;
}

export function removeRepo(root) {
  // Restore permissions a test removed, so the cleanup can enter every folder.
  // Walks by hand: symlinks are never followed.
  const pending = [root];
  while (pending.length > 0) {
    const dir = pending.pop();
    fs.chmodSync(dir, 0o755);
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) pending.push(path.join(dir, entry.name));
      else if (entry.isFile()) fs.chmodSync(path.join(dir, entry.name), 0o644);
    }
  }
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
    "AGENTS.md": "Run `npm test`.\n",
    "package.json": {
      scripts: { test: 'echo "Error: no test specified" && exit 1' },
    },
  },
};
