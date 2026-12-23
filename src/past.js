// The repository as it was before a change, from the diff of the change and the
// files of now. files.js asks here, so every check can be run on both.
import { createHash } from "node:crypto";
import path from "node:path";
import { textBefore } from "./diff.js";
import { MAX_PATH } from "./files.js";

const MAX_DEPTH = 100; // folders

const up = (rel) => path.posix.dirname(rel);

/** True when any of `contents` is what git calls `id`; also when there is no id to compare. */
function isContent(contents, id) {
  if (!id || /^0+$/.test(id)) return true;
  return contents.some((b) =>
    ["sha1", "sha256"].some((kind) => createHash(kind).update(`blob ${b.length}\0`).update(b).digest("hex").startsWith(id)),
  );
}

/** What is on disk, and as git keeps it when it changes the line endings. */
const asKept = (bytes) => [bytes, Buffer.from(bytes.toString("latin1").replaceAll("\r\n", "\n"), "latin1")];

/** A text made from lines, in every way that the original may have been written. */
function asWritten(text) {
  const ends = text.endsWith("\n") ? [text, text.slice(0, -1)] : [text, `${text}\n`];
  return ends.flatMap((t) => [t, t.replaceAll("\n", "\r\n")]).flatMap((t) => [Buffer.from(t), Buffer.from(`\ufeff${t}`)]);
}

export class Past {
  /** True once something was asked that the diff cannot answer: then nothing here can be relied on. */
  isDoubtful;
  #files;
  #children = new Map();
  #newFolders = new Set();

  constructor({ files, isDoubtful }) {
    this.#files = files;
    this.isDoubtful = isDoubtful;
    for (const [rel, file] of files) {
      const isTooDeep = rel.length > MAX_PATH || rel.split("/").length > MAX_DEPTH;
      if (isTooDeep || path.posix.normalize(rel) !== rel || path.posix.isAbsolute(rel) || rel.startsWith("../")) {
        this.isDoubtful = true;
        continue;
      }
      for (let at = rel; at !== "."; at = up(at)) {
        if (file.isNew && at !== rel) this.#newFolders.add(at);
        if (!file.isGone) continue;
        if (!this.#children.has(up(at))) this.#children.set(up(at), new Map());
        const siblings = this.#children.get(up(at));
        siblings.set(path.posix.basename(at), siblings.get(path.posix.basename(at)) || at !== rel || file.isFolder);
      }
    }
  }

  /** The files and folders of a folder that the change removed: name → whether it is a folder. */
  removedFrom(folder) {
    return this.#children.get(folder) ?? new Map();
  }

  /** "file" or "folder" when the change removed it, else null. */
  removed(rel) {
    const isFolder = this.removedFrom(up(rel)).get(path.posix.basename(rel));
    return isFolder === undefined ? null : isFolder ? "folder" : "file";
  }

  isChanged(rel) {
    return this.#files.has(rel);
  }

  /** True when what is there now says nothing of a link that was there. */
  isLinkNew(rel) {
    return this.#files.get(rel)?.isNew ?? false;
  }

  /** Where a link led before the change, when the change removed it or made it lead elsewhere; else null. */
  linkTo(rel) {
    const file = this.#files.get(rel);
    if (!file?.isLink) return null;
    const target = file.hunks.flatMap((h) => h.lines).find((l) => l[0] === "-");
    if (!target) this.isDoubtful = true;
    return target?.slice(1) ?? null;
  }

  /** True when it was not there. A folder is new when all that it holds is; `names` lists what it holds now. */
  isNew(rel, names) {
    if (this.#files.get(rel)?.isNew) return true;
    if (!this.#newFolders.has(rel) || this.#children.has(rel)) return false;
    return names(rel).every((name) => this.isNew(`${rel}/${name}`, names));
  }

  /** The text of a file before the change. `bytes` is what it holds now, null when it is not there. */
  text(rel, bytes, now) {
    const file = this.#files.get(rel);
    let text = bytes && !isContent(asKept(bytes), file.id) ? null : textBefore(file, now);
    // Some options of git leave changes out, so what was rebuilt is compared too.
    if (text !== null && !isContent(asWritten(text), file.idBefore)) text = null;
    if (text === null) this.isDoubtful = true;
    return text ?? now;
  }
}
