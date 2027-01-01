// Every result `check` can give (specs/0004-check-for-agents.md).
//   problem      the instructions state something the files contradict
//   question     there are signs of a problem and the files cannot settle it
//   review       a line about something that changed; only with --changed
//   elsewhere    it is there, in another folder
//   not checked  the tool saw it and did not check it; `says` is the reason
// These sentences are the tool speaking. They are fixed, so text from the
// analysed repository, which could be an order aimed at an agent, never gets in.
const problem = (says, advice) => ({ kind: "problem", says, advice });
const question = (says, advice) => ({ kind: "question", says, advice });
const review = (says, advice) => ({ kind: "review", says, advice });
const elsewhere = (says) => ({ kind: "elsewhere", says, advice: "`evidence` says where. If that is not the one it means, correct the line." });
const notChecked = (says) => ({ kind: "not checked", says });

export const CODES = {
  "broken-link": problem(
    "The instructions link to a file that is not there.",
    "Correct the link or remove it.",
  ),
  "local-link": problem(
    "The instructions link to a folder of one computer.",
    "Write it relative to this file, so it works for everyone.",
  ),
  "removed-path": problem(
    "This change removed something the instructions still name.",
    "Update that line: say where it is now, or remove it.",
  ),
  "missing-script": problem(
    "The instructions give a command whose script is not in package.json.",
    "Correct the command, or restore the script if it was removed by mistake.",
  ),
  "placeholder-script": problem(
    "The instructions give a command whose script is empty or still npm's placeholder.",
    "Give the script something to run, or say that there is nothing yet.",
  ),

  "no-instructions": question(
    "No agent instructions with text could be read here, so there is nothing to check.",
    "Should there be? `npm create preflightrig` offers a short AGENTS.md.",
  ),
  "missing-spec-folder": question(
    "The instructions name a folder for specs that is not there.",
    "Is it created later, or was it moved?",
  ),
  "empty-spec-folder": question(
    "The instructions name a folder for specs and it holds none.",
    "Are they somewhere else, or not written yet?",
  ),
  "missing-path": question(
    "The instructions name a path that is not there.",
    "If it moved or is gone, correct it. If it is an example, a branch or a file created later, leave it.",
  ),
  "script-in-other-package": question(
    "The script in this command is not in the package.json where these instructions run it, and another package has it.",
    "If it runs in that folder, the instructions should say so.",
  ),
  "no-package-json": question(
    "The instructions give a package.json script, and there is no package.json for them.",
    "Does it run in another folder? If so, the instructions should say which.",
  ),
  "missing-target": question(
    "The instructions give a `make` target that is not in the Makefile.",
    "Correct the command, or restore the target if it was removed by mistake.",
  ),
  "no-makefile": question(
    "The instructions give a `make` command, and there is no Makefile for them.",
    "Does it run in another folder? If so, the instructions should say which.",
  ),

  "cites-changed-file": review("This line is about a file that changed.", "Is it still true? If not, correct it in the same change."),
  "names-removed-file": review(
    "This line names a file that the change removed.",
    "If it still says that the file is there, correct it in the same change.",
  ),
  "runs-changed-script": review(
    "Commands in the instructions run from this file, and it changed.",
    "If you changed or removed a script, do those lines still say what is true?",
  ),

  "found-elsewhere": elsewhere("The path is not where the instructions say, and only one place here ends like it."),

  "skill-command": notChecked("commands in a skill that are not here: it may speak of another project"),
  "path-with-spaces": notChecked("text with spaces that may be a path or a command"),
  "unclear-link": notChecked("links that may not be files, or are not written as links usually are"),
  "hidden-text": notChecked("text in HTML comments, example tags and indented code"),
  "partial-path": notChecked("paths cited in part that several folders have, or only an example or a folder that git ignores"),
  "submodule-path": notChecked("paths inside a git submodule"),
  "later-path": notChecked("paths and commands the line describes as examples or created later"),
  "optional-path": notChecked("paths and commands described as optional"),
  "ignored-by-git": notChecked("paths ignored by git"),
  "other-repository": notChecked("paths and commands described as belonging to something else"),
  "unreadable-path": notChecked("paths behind a link out of the repository or without permission"),
  "outside-path": notChecked("paths outside the repository"),
  "path-pattern": notChecked("paths written as patterns or templates"),
  "negated-line": notChecked("paths and commands in lines that may say they are not there, or not to use them"),
  "unknown-folder": notChecked("paths whose first folder is not here"),
  "other-folder": notChecked("paths and commands used after a change to a folder that is not here or not clear"),
  "runs-elsewhere": notChecked("commands that only another folder has: the text should say which"),
  "command-pattern": notChecked("commands written as patterns"),
  "code-block": notChecked("text with paths in code blocks, apart from commands"),
  "make-rule": notChecked("`make` targets that a pattern, a variable or a generated Makefile decides"),
  "tool-command": notChecked("commands that run a tool directly"),
  "other-command": notChecked("commands that are not package scripts, `make` targets, tests or linters"),
  "linked-doc": notChecked("paths and commands in linked documents"),
  "long-line": notChecked("the end of very long lines"),
  "large-file": notChecked("the end of files over 512 KB"),
  "unread-instructions": notChecked("instruction files it does not read: skills that were installed, or are in a subfolder or for another tool, subagents, personal ones, those of a template, a fixture or a copied project, or after the first 200"),
  "too-many-files": notChecked("linked documents after the first 50"),
  "unreadable-file": notChecked("files that cannot be read"),
  "invalid-json": notChecked("scripts, because package.json is not a valid JSON object"),
  "specs-not-declared": notChecked("specs"),
  "tests-not-declared": notChecked("tests"),
  "linter-not-declared": notChecked("linter"),
};

/** Reasons to leave out a path that are given before looking for it. */
export const PATHS_NOT_READ = new Set(["path-with-spaces", "unclear-link", "outside-path", "path-pattern"]);

/** Which of the three groups each result is about. `no-instructions` is about none. */
export const GROUP_OF = {
  "broken-link": "paths",
  "local-link": "paths",
  "removed-path": "paths",
  "missing-path": "paths",
  "found-elsewhere": "paths",
  "cites-changed-file": "paths",
  "names-removed-file": "paths",
  "missing-script": "scripts",
  "placeholder-script": "scripts",
  "script-in-other-package": "scripts",
  "no-package-json": "scripts",
  "missing-target": "scripts",
  "no-makefile": "scripts",
  "runs-changed-script": "scripts",
  "missing-spec-folder": "specs",
  "empty-spec-folder": "specs",
};
