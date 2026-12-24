// Follows the folder through the commands of a code span or a block, as a
// shell would, without running anything. What it cannot follow is unknown.
import { posix } from "node:path";

const PROMPT = /^\s*[$>%]\s+/;
const KEYWORDS = /^(?:(?:do|then|else|sudo|time|!|\{)\s+)+/;
const PLAIN_FOLDER = /^(?!-)[\w.@+-]+(\/[\w.@+-]+)*\/?$/;
const MAKES_FOLDERS = /^mkdir\s|\b(create|init|new|startproject|worktree)\b/;
const OTHER_SHELL = /^(docker|docker-compose|podman|kubectl)\s.*\b(exec|run)\s.*\b(sh|bash|zsh|ash)$/;
const MAX_FOLDER = 300; // characters
const MAX_WAYS = 6;
const MAX_MADE = 50;
const MAX_OPEN = 100;

/**
 * The commands of a line: at `&&`, `||`, `;`, `&` and parentheses, and never
 * inside quotes or `$(…)`. A comment ends the line.
 * @returns {{text: string, opens: number, closes: number}[]}
 */
export function splitLine(line) {
  const s = line.replace(PROMPT, "");
  const parts = [];
  const noEnd = new Set(); // quotes that nothing closes
  let part = { text: "", opens: 0, closes: 0 };
  let inner = 0; // open parentheses that are not a group
  let open = 0;
  const end = () => {
    part.text = part.text.trim();
    if (part.text || part.opens || part.closes) parts.push(part);
    part = { text: "", opens: 0, closes: 0 };
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const before = s[i - 1] ?? " ";
    const add = (text) => {
      if (part.closes === 0) part.text += text; // after `(…)` there may be a redirection
    };
    if ((c === '"' || c === "'") && /[\s=(]/.test(before) && !noEnd.has(c)) {
      const to = s.indexOf(c, i + 1);
      if (to < 0) noEnd.add(c);
      add(to < 0 ? c : s.slice(i, to + 1));
      if (to >= 0) i = to;
    } else if (c === "#" && /\s/.test(before)) break;
    else if (c === "(") {
      if (part.text.trim() || part.closes) {
        inner++;
        add(c);
      } else {
        part.opens++;
        open++;
      }
    } else if (c === ")") {
      if (inner > 0) {
        inner--;
        add(c);
      } else if (open > 0 || !part.text.trim()) {
        part.closes++;
        open = Math.max(0, open - 1);
      } else add(c);
    } else if (inner === 0 && (c === ";" || (c === "|" && s[i + 1] === "|"))) end();
    else if (inner === 0 && c === "&" && before !== ">" && s[i + 1] !== ">") end();
    else add(c);
  }
  end();
  return parts;
}

/** Where a command runs: `to` has the folders it may be, or null when that is not known. */
export class Shell {
  #to; // undefined before any change of folder
  #mayRestart = false; // the next line may start again from the first folder
  #open = [];
  #pushed = [];
  #made = [];
  #isCloned = false;

  /** True when a later block of the same section may start in another folder. */
  get hasMoved() {
    return this.#to !== undefined && !this.#isCloned;
  }

  /**
   * Reads one line.
   * @returns {{text: string, folder: string | null, cd: null | {to: string[] | null, mayRestart: boolean}}[]}
   *          `folder` is the one that a `cd` goes to, when it should be there
   */
  read(line) {
    const parts = splitLine(line);
    // An empty line or a comment often starts another example.
    if (parts.length === 0) this.#mayRestart = true;
    let isHere = false;
    const read = parts.map(({ text, opens, closes }) => {
      for (let n = 0; n < opens && this.#open.length < MAX_OPEN; n++) this.#open.push(this.#to);
      const cd = this.#where(isHere);
      const [, verb, target] = text.replace(KEYWORDS, "").match(/^(cd|pushd|popd)(?:\s+(.*))?$/) ?? [];
      let folder = null;
      if (verb) {
        folder = this.#move(verb, target ?? "", isHere);
        isHere = true;
      } else this.#learn(text);
      for (let n = 0; n < Math.min(closes, MAX_OPEN) && this.#open.length > 0; n++) this.#to = this.#open.pop();
      return { text, folder, cd };
    });
    if (isHere) this.#mayRestart = parts.length > 1;
    return read;
  }

  #where(isHere) {
    return this.#to === undefined ? null : { to: this.#to, mayRestart: this.#mayRestart && !isHere };
  }

  #learn(text) {
    if (/^git\s(.*\s)?clone\s/.test(text)) this.#isCloned = true;
    if (OTHER_SHELL.test(text) || (/^ssh\s/.test(text) && text.split(/\s+/).length <= 4)) this.#to = null;
    if (MAKES_FOLDERS.test(text) || /\bcreate-/.test(text)) {
      const names = text.split(/\s+/, MAX_MADE).map((word) => word.replace(/^\.\/|\/$/g, ""));
      this.#made = [...names, ...this.#made].slice(0, MAX_MADE);
    }
  }

  #move(verb, target, isHere) {
    if (verb === "popd") {
      this.#to = this.#pushed.length > 0 ? this.#pushed.pop() : null;
      return null;
    }
    if (verb === "pushd" && this.#pushed.length < MAX_OPEN) this.#pushed.push(this.#to);
    const said = target.replace(/^(["'])(.*)\1$/, "$2").replace(/^\.\/(?=.)|\/$/g, "");
    const isMade = this.#made.some((name) => name === said || name.startsWith(`${said}/`) || said.startsWith(`${name}/`));
    if (this.#to === null || this.#isCloned || isMade || said.length > MAX_FOLDER || !PLAIN_FOLDER.test(said) || /\.{3}/.test(said)) {
      this.#to = null;
      return null;
    }
    const from = this.#to ?? [];
    const on = from.map((to) => posix.join(to, said));
    // Each line may start again, unless one went to another project.
    const again = from.length === 0 || (!isHere && !from.some((to) => to.startsWith("..")));
    const ways = [...new Set([...on, ...(again ? [posix.normalize(said)] : [])])].filter((to) => to.length <= MAX_FOLDER);
    this.#to = ways.length > 0 ? ways.slice(-MAX_WAYS) : null;
    return said;
  }
}
