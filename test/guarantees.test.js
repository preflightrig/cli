// Promises made in the README, enforced as tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "../src/cli.js";
import { makeRepo, removeRepo, fixtures, link } from "./helpers.js";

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

/** The JSON report for root, without the root path itself. */
function reportOf(root) {
  let out = "";
  run(["check", root, "--json"], { cwd: root, env: {}, isTTY: false, stdout: (s) => (out += s), stderr() {} });
  const report = JSON.parse(out);
  delete report.root;
  return report;
}

test("never reads a file through a symlink that leaves the repo", () => {
  // Everything here would turn checks green if it were read.
  const outside = makeRepo({
    "AGENTS.md": "# Rules\n\nSpecs live in `specs/`. Run `npm test` and `npm run lint`.\n",
    "package.json": { scripts: { test: "node --test", lint: "eslint ." } },
    "login.md": "# Login\n",
  });
  const plain = makeRepo({ "specs/": "" });
  const linked = makeRepo({
    "AGENTS.md": link(path.join(outside, "AGENTS.md")), // absolute target
    "specs/login.md": link(path.join(outside, "login.md")),
  });
  // A relative target that climbs out of the repo, resolved from the link's folder.
  fs.symlinkSync(path.relative(linked, path.join(outside, "package.json")), path.join(linked, "package.json"));
  try {
    assert.deepEqual(reportOf(linked), reportOf(plain));
    assert.equal(reportOf(linked).summary.verified, 0);
  } finally {
    removeRepo(outside);
    removeRepo(plain);
    removeRepo(linked);
  }
});

test("still reads a symlink whose target stays inside the repo", () => {
  const real = makeRepo(fixtures.complete);
  const linked = makeRepo({
    "docs/AGENTS.md": "# Rules\n",
    "AGENTS.md": link("docs/AGENTS.md"),
    "specs/login.md": "# Login\n",
    "package.json": { scripts: { test: "node --test" } },
    "eslint.config.js": "export default [];\n",
  });
  try {
    assert.equal(reportOf(linked).summary.missing, reportOf(real).summary.missing);
    assert.equal(reportOf(linked).checks[0].status, "verified");
  } finally {
    removeRepo(real);
    removeRepo(linked);
  }
});

test("a repo reached through a symlinked path is not mistaken for an escape", () => {
  const real = makeRepo(fixtures.complete);
  const holder = makeRepo({ via: link(real) });
  try {
    const through = path.join(holder, "via");
    assert.deepEqual(reportOf(through).summary, reportOf(real).summary);
  } finally {
    removeRepo(holder);
    removeRepo(real);
  }
});
