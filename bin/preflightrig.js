#!/usr/bin/env node
import fs from "node:fs";
import process from "node:process";
import { run } from "../src/cli.js";
import { canPlay, play } from "../src/play.js";

/** Standard input as text, or null when it is a keyboard and nobody sent a list. */
function readStdin() {
  if (process.stdin.isTTY) return null;
  const chunks = [];
  const buf = Buffer.alloc(64 * 1024);
  for (;;) {
    let n;
    try {
      n = fs.readSync(0, buf, 0, buf.length, null);
    } catch (err) {
      if (err.code === "EOF") break; // how Windows ends an empty pipe
      if (err.code !== "EAGAIN") throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10); // nothing yet
      continue;
    }
    if (n === 0) break;
    chunks.push(Buffer.from(buf.subarray(0, n)));
  }
  return Buffer.concat(chunks).toString("utf8");
}

let view = null;
const result = [];
process.exitCode = run(process.argv.slice(2), {
  cwd: process.cwd(),
  env: process.env,
  isTTY: Boolean(process.stdout.isTTY),
  stdin: readStdin,
  show: (v) => (view = v),
  stdout: (s) => result.push(s),
  stderr: (s) => process.stderr.write(s),
});

if (view && canPlay(view, process.env, process.stdout, process.stderr)) await play(view, process.stderr);
process.stdout.write(result.join(""));
