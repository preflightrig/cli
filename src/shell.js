// Follows the folder through the commands of a code span or a block, as a
// shell would, without running anything. What it cannot follow is unknown.
import { posix } from "node:path";

const PROMPT = /^\s*[$>%]\s+/;
const KEYWORDS = /^(?:(?:do|then|else|sudo|time|!|\{)\s+)+/;
const PLAIN_FOLDER = /^(?!-)[\w.@+-]+(\/[\w.@+-]+)*\/?$/;
const MAKES_FOLDERS = /^(mkdir|cp|mv|rsync|tar|unzip)\s|\b(create|init|new|startproject|worktree|scaffold|generate|gen)\b|\bcreate-/;
// `docker exec -it app bash`, `ssh host`: the next lines run there. A command in quotes is only that.
const CONTAINER = /^(docker|docker-compose|podman|kubectl)\s(.*\s)?(exec|run)\s/;
const SHELL_OR_TERMINAL = /\s(sh|bash|zsh|ash)$|\s-(it|ti|t)\s/;
const REMOTE = /(^|\s)ssh(\s[^"']*)?$/;
const HEREDOC = /(?<!<)<<-?\s*["'\\]?(\w+)/;
// Made by a build, or a name to fill in: not a folder that should be there.
const NOT_EXPECTED = /(^|\/)(dist|build|out|target|public|_site|coverage|foo|bar|baz|x{3,}|[A-Z][A-Z_-]+)(\/|$)/;
const AFTER_FOLDER = /^(\d?>|\/\/|\\$|→|←|—|-$)/;
const MAX_FOLDER = 300; // characters
const MAX_WAYS = 6;
const MAX_MADE = 50;
const MAX_OPEN = 100;

/**
 * The commands of a line: at `&&`, `||`, `;`, `&` and parentheses, and never
 * inside quotes or `$(…)`. A comment ends the line.
 * @param {boolean} hasInner - false to read on after a parenthesis that nothing closes, as in ":("
 * @returns {{text: string, opens: number, closes: number, end: string}[]} `end` is what separates it from the next one
 */
export function splitLine(line, hasInner = true) {
  const s = line.replace(PROMPT, "");
  const parts = [];
  const noEnd = new Set(); // quotes that nothing closes
  const empty = () => ({ text: "", opens: 0, closes: 0, end: "" });
  let part = empty();
  let inner = 0; // open parentheses that are not a group
  let open = 0;
  const finish = (end) => {
    part.text = part.text.trim();
    part.end = end;
    if (part.text || part.opens || part.closes) parts.push(part);
    part = empty();
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const before = s[i - 1] ?? " ";
    const add = (text) => {
      if (part.closes === 0) part.text += text; // after `(…)` there may be a redirection
    };
    const isDouble = s[i + 1] === c;
    if ((c === '"' || c === "'") && /[\s=(]/.test(before) && !noEnd.has(c)) {
      const to = s.indexOf(c, i + 1);
      if (to < 0) noEnd.add(c);
      add(to < 0 ? c : s.slice(i, to + 1));
      if (to >= 0) i = to;
    } else if (c === "#" && /\s/.test(before)) break;
    else if (c === "(") {
      if (part.text.trim() || part.closes) {
        if (hasInner) inner++;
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
    } else if (inner > 0) add(c);
    else if (c === ";" || c === "；") finish(";");
    else if (isDouble && (c === "|" || c === "&")) {
      finish(c + c);
      i++;
    } else if (c === "&" && before !== ">" && s[i + 1] !== ">") finish("&");
    else add(c);
  }
  if (inner > 0 && hasInner) return splitLine(line, false);
  finish("");
  return parts;
}

/** Where a command runs: `to` has the folders it may be, or null when that is not known. */
export class Shell {
  #to; // undefined before any change of folder
  #mayRestart = false; // the next line may start again from the first folder
  #start; // where the list of commands starts: `&` runs all of it apart
  #open = [];
  #pushed = [];
  #made = [];
  #isCloned = false;
  #heredoc = null; // the word that ends the text of a file

  /** @param {string[]} made - folders that something else in the instructions makes */
  constructor(made = []) {
    this.#made = made;
  }

  /** True when a later block of the same section may start in another folder. */
  get hasMoved() {
    return this.#to !== undefined && !this.#isCloned;
  }

  /**
   * Reads one line.
   * @returns {{text: string, folder: null | {ref: string, cd: object | null}, cd: null | {to: string[] | null, mayRestart: boolean}}[]}
   *          `folder` is where a `cd` goes, when it should be there
   */
  read(line) {
    if (this.#heredoc) {
      if (line.trim() === this.#heredoc) this.#heredoc = null;
      return [];
    }
    const parts = splitLine(line);
    // An empty line or a comment often starts another example.
    if (parts.length === 0) this.#mayRestart = true;
    let isHere = false;
    let after = "";
    this.#start = this.#to;
    const read = parts.map(({ text, opens, closes, end }) => {
      for (let n = 0; n < opens && this.#open.length < MAX_OPEN; n++) {
        this.#open.push({ to: this.#to, start: this.#start, pushed: [...this.#pushed] });
        this.#start = this.#to;
      }
      const cd = this.#where(isHere);
      const [, verb, target] = text.replace(KEYWORDS, "").match(/^(cd|pushd|popd)(?:\s+(.*))?$/) ?? [];
      let folder = null;
      if (verb) {
        // `cd a || cd b`: only one of them.
        if (after === "||") this.#to = null;
        folder = this.#move(verb, target ?? "", isHere);
        isHere = true;
      } else this.#learn(text);
      for (let n = 0; n < Math.min(closes, MAX_OPEN) && this.#open.length > 0; n++) {
        const outside = this.#open.pop();
        this.#to = outside.to;
        this.#start = outside.start;
        this.#pushed = outside.pushed;
      }
      if (end === "&") this.#to = this.#start;
      if (end === "&" || end === ";") this.#start = this.#to;
      after = end;
      return { text, folder, cd };
    });
    if (isHere) this.#mayRestart = parts.length > 1;
    this.#heredoc = line.match(HEREDOC)?.[1] ?? null;
    return read;
  }

  #where(isHere) {
    return this.#to === undefined ? null : { to: this.#to, mayRestart: this.#mayRestart && !isHere };
  }

  #learn(text) {
    if (/\bclone\s/.test(text)) this.#isCloned = true;
    if ((CONTAINER.test(text) && SHELL_OR_TERMINAL.test(text)) || REMOTE.test(text) || /\s["']$/.test(text)) this.#to = null;
    if (MAKES_FOLDERS.test(text)) {
      const names = text.split(/\s+/, MAX_MADE).map((word) => word.replace(/\{.*$/, "").replace(/^\.\/|\/$/g, ""));
      this.#made = [...names.filter(Boolean), ...this.#made].slice(0, MAX_MADE);
    }
  }

  #move(verb, target, isHere) {
    if (verb === "popd") {
      this.#to = this.#pushed.length > 0 ? this.#pushed.pop() : null;
      return null;
    }
    if (verb === "pushd" && this.#pushed.length < MAX_OPEN) this.#pushed.push(this.#to);
    const [first, next] = target.split(/\s+/, 2);
    const said = (next && AFTER_FOLDER.test(next) ? first : target).replace(/^(["'])(.*)\1$/, "$2").replace(/^\.\/(?=.)|\/$/g, "");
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
    const cd = this.#where(isHere);
    const isSure = isHere || !this.#mayRestart;
    this.#to = ways.length > 0 ? ways.slice(-MAX_WAYS) : null;
    if (NOT_EXPECTED.test(said)) return null;
    // Blocks go from one folder to the next without a `cd ..`.
    if (!said.startsWith("..")) return { ref: said, cd: cd && { ...cd, mayRestart: true } };
    // `cd web`, and then `cd ../api`, which is api/.
    return isSure && ways[0] && !ways[0].startsWith(".") ? { ref: ways[0], cd: null } : null;
  }
}
