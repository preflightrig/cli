// Promises made in the README, enforced as tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "../src/cli.js";
import { makeRepo, removeRepo, fixtures } from "./helpers.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SHIPPED = ["bin", "src"];

function shippedSources() {
  return SHIPPED.flatMap((dir) =>
    fs
      .readdirSync(path.join(ROOT, dir), { recursive: true })
      .filter((f) => f.endsWith(".js"))
      .map((f) => path.join(ROOT, dir, f)),
  );
}

/** Every file path + mtime + content under root. */
function snapshot(root) {
  return fs
    .readdirSync(root, { recursive: true })
    .sort()
    .map((rel) => {
      const full = path.join(root, rel);
      const st = fs.statSync(full);
      return [rel, st.mtimeMs, st.isFile() ? fs.readFileSync(full, "utf8") : "<dir>"];
    });
}

test("no runtime dependencies", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.dependencies, undefined);
  for (const file of shippedSources()) {
    for (const [, spec] of fs.readFileSync(file, "utf8").matchAll(/from\s+"([^"]+)"/g)) {
      assert.ok(spec.startsWith("node:") || spec.startsWith("."), `${file} imports ${spec}`);
    }
  }
});

test("no network access and no subprocesses in shipped code", () => {
  const forbidden = /node:(http|https|http2|net|dns|tls|dgram|child_process|worker_threads)\b|\bfetch\(|WebSocket/;
  for (const file of shippedSources()) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), forbidden, file);
  }
});

test("read-only: the analysed repo is byte-for-byte unchanged", () => {
  for (const files of [fixtures.complete, fixtures.empty, fixtures.npmInitPlaceholder]) {
    const root = makeRepo(files);
    try {
      const before = snapshot(root);
      run(["check", root], { cwd: root, env: {}, isTTY: false, stdout() {}, stderr() {} });
      run(["check", root, "--json"], { cwd: root, env: {}, isTTY: false, stdout() {}, stderr() {} });
      assert.deepEqual(snapshot(root), before);
    } finally {
      removeRepo(root);
    }
  }
});
