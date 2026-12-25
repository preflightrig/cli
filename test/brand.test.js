// specs/0011-one-place-for-each-truth.md: one owner of the brand, and copies that are never "skipped".
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { makeRepo, removeRepo } from "./helpers.js";

const BRAND = fileURLToPath(new URL("../docs/brand", import.meta.url));
const read = (name) => fs.readFileSync(path.join(BRAND, name), "utf8");

function withRepo(files, fn) {
  const root = makeRepo(files);
  try {
    return fn(root);
  } finally {
    removeRepo(root);
  }
}

/** A project with copies of an owner that is a folder, or any other source. */
const project = (files, copies, fn, source = "../owner") =>
  withRepo(
    {
      "owner/logo.svg": "<svg>1</svg>\n",
      "owner/pic.png": "\u0000\r\n1",
      ...Object.fromEntries(Object.entries(files).map(([k, v]) => [`app/${k}`, v])),
      "app/brand/copies.json": JSON.stringify({ source, copies }),
    },
    (root) => {
      const run = (...args) => {
        const r = spawnSync(process.execPath, [path.join(BRAND, "sync.mjs"), "brand/copies.json", ...args], { cwd: path.join(root, "app"), encoding: "utf8" });
        return { code: r.status, out: r.stdout + r.stderr };
      };
      return fn(run, path.join(root, "app"));
    },
  );

describe("copies of the brand", () => {
  test("the same: 0, also with the line ends of Windows", () =>
    project({ "logo.svg": "<svg>1</svg>\r\n" }, { "logo.svg": "logo.svg" }, (run) => {
      const { code, out } = run();
      assert.equal(code, 0, out);
      assert.match(out, /1 copy.*same/);
    }));

  test("different or missing: 1, with the file and the way out", () =>
    project({ "logo.svg": "<svg>edited</svg>\n" }, { "logo.svg": "logo.svg", "gone.svg": "logo.svg" }, (run) => {
      const { code, out } = run();
      assert.equal(code, 1);
      assert.match(out, /logo\.svg/);
      assert.match(out, /gone\.svg/);
      assert.match(out, /--write/);
    }));

  test("the owner cannot be read: 2, never a pass", () => {
    for (const source of ["../nowhere", "http://127.0.0.1:9/brand"])
      project({ "logo.svg": "<svg>1</svg>\n" }, { "logo.svg": "logo.svg" }, (run) => {
        const { code, out } = run();
        assert.equal(code, 2, out);
        assert.match(out, /not checked/i);
      }, source);
  });

  test("no copies declared is a mistake, not a pass", () => project({}, {}, (run) => assert.equal(run().code, 2)));

  test("--write: brings the copies, byte by byte, and then all is the same", () =>
    project({}, { "a/logo.svg": "logo.svg", "pic.png": "pic.png" }, (run, dir) => {
      assert.equal(run("--write").code, 0);
      assert.equal(fs.readFileSync(path.join(dir, "a/logo.svg"), "utf8"), "<svg>1</svg>\n");
      assert.equal(fs.readFileSync(path.join(dir, "pic.png"), "utf8"), "\u0000\r\n1");
      assert.equal(run().code, 0);
    }));

  test("--write: writes nothing when one file of the owner is missing", () =>
    project({}, { "logo.svg": "logo.svg", "x.svg": "missing.svg" }, (run, dir) => {
      assert.equal(run("--write").code, 2);
      assert.equal(fs.existsSync(path.join(dir, "logo.svg")), false);
    }));

  test("a copy cannot be outside the project", () => project({}, { "../out.svg": "logo.svg" }, (run) => assert.equal(run("--write").code, 2)));
});

describe("the owner of the brand", () => {
  test("every colour of its README is in tokens.css", () => {
    const tokens = read("tokens.css").toUpperCase();
    const colours = [...new Set(read("README.md").match(/#[0-9A-F]{6}\b/gi))];
    assert.ok(colours.length >= 7);
    for (const c of colours) assert.ok(tokens.includes(c.toUpperCase()), c);
  });

  test("the mark has one shape in its three files", () => {
    for (const stroke of ["M9.5 10.5 4.5 16l5 5.5M22.5 10.5l5 5.5-5 5.5", "M12.4 6.4h7.2M13.6 6.4v15.7a2.4 2.4 0 0 0 4.8 0V6.4"])
      for (const name of ["logo.svg", "logo-square.svg", "logo-working.svg"]) assert.ok(read(name).includes(stroke), name);
  });
});
