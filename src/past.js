// The repository as it was before a change, from the diff of the change and the
// files of now. files.js asks here, so every check can be run on both.
import { createHash } from "node:crypto";
import path from "node:path";
import { textBefore } from "./diff.js";

const up = (rel) => path.posix.dirname(rel);

/** True when `bytes` are the contents that git calls `id`; also when there is no id to compare. */
function isContent(bytes, id) {
  if (!id || /^0+$/.test(id)) return true;
  const unix = Buffer.from(bytes.toString("latin1").replaceAll("\r\n", "\n"), "latin1");
  return [bytes, unix].some((b) =>
    ["sha1", "sha256"].some((kind) => createHash(kind).update(`blob ${b.length}\0`).update(b).digest("hex").startsWith(id)),
  );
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

  /** True when it was not there. A folder is new when all that it holds is; `names` lists what it holds now. */
  isNew(rel, names) {
    if (this.#files.get(rel)?.isNew) return true;
    if (!this.#newFolders.has(rel) || this.#children.has(rel)) return false;
    return names(rel).every((name) => this.isNew(`${rel}/${name}`, names));
  }

  /** The text of a file before the change. `bytes` is what it holds now, null when it is not there. */
  text(rel, bytes, now) {
    const file = this.#files.get(rel);
    if (!file) return now;
    const text = bytes && !isContent(bytes, file.id) ? null : textBefore(file, now);
    if (text === null) this.isDoubtful = true;
    return text ?? now;
  }
}
