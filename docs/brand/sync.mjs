// Compares the copies of the brand with their owner, or brings them.
//   node sync.mjs <copies.json>           0: the same. 1: a copy is old or edited. 2: not checked, which is not a pass.
//   node sync.mjs <copies.json> --write   writes them. It never commits.
//
// copies.json: { "source": "<https address or folder of the owner>", "copies": { "<file here>": "<file of the owner>" } }
// A folder is relative to where the command runs. Files here have to be inside it.
import fs from "node:fs";
import path from "node:path";

class NotChecked extends Error {}

async function readOwner(source, name) {
  try {
    if (!/^https?:/.test(source)) return fs.readFileSync(path.resolve(source, name));
    const answer = await fetch(`${source}/${name}`, { signal: AbortSignal.timeout(20_000) });
    if (!answer.ok) throw new Error(`answer ${answer.status}`);
    return Buffer.from(await answer.arrayBuffer());
  } catch (error) {
    throw new NotChecked(`${source}/${name} cannot be read (${error.cause?.code ?? error.message})`);
  }
}

/** Git may change the line ends of a text on Windows. That is not a difference. */
const plain = (data) => (data.includes(0) ? data : Buffer.from(data.toString("utf8").replaceAll("\r\n", "\n")));

function isSame(file, owner) {
  return fs.existsSync(file) && plain(fs.readFileSync(file)).equals(plain(owner));
}

async function main([list, option]) {
  if (!list || (option && option !== "--write")) throw new NotChecked("usage: node sync.mjs <copies.json> [--write]");
  let config;
  try {
    config = JSON.parse(fs.readFileSync(list, "utf8"));
  } catch (error) {
    throw new NotChecked(`${list}: ${error.message}`);
  }
  const copies = Object.entries(config.copies ?? {});
  if (!config.source || copies.length === 0) throw new NotChecked(`${list} declares no source or no copies`);
  for (const [file] of copies) if (path.relative(".", file).startsWith("..") || path.isAbsolute(file)) throw new NotChecked(`${file} is outside this project`);

  // All of them are read before one is written: half of a brand is not a brand.
  const read = await Promise.all(copies.map(async ([file, name]) => ({ file, name, owner: await readOwner(config.source, name) })));
  const different = read.filter(({ file, owner }) => !isSame(file, owner));
  const count = `${copies.length} ${copies.length === 1 ? "copy" : "copies"}`;
  if (different.length === 0) return console.log(`brand: ${count}, the same as the owner.`);

  if (option === "--write") {
    for (const { file, owner } of different) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, owner);
      console.log(`brand: wrote ${file}`);
    }
    return;
  }
  for (const { file, name } of different) console.error(`brand: ${file} is not the same as ${name} of the owner.`);
  console.error("Do not edit a copy. To change the brand, change the owner; to bring what it has now, add --write to this command.");
  process.exitCode = 1;
}

main(process.argv.slice(2)).catch((error) => {
  if (!(error instanceof NotChecked)) throw error;
  console.error(`brand: not checked, and this is not a pass: ${error.message}.`);
  process.exitCode = 2;
});
