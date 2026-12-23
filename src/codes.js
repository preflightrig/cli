// Every result `check` can give (specs/0004-check-for-agents.md).
//   problem      the instructions state something the files contradict
//   question     there are signs of a problem and the files cannot settle it
//   not checked  the tool saw it and did not check it; `says` is the reason
// These sentences are the tool speaking. They are fixed, so text from the
// analysed repository, which could be an order aimed at an agent, never gets in.
const problem = (says, advice) => ({ kind: "problem", says, advice });
const question = (says, advice) => ({ kind: "question", says, advice });
const notChecked = (says) => ({ kind: "not checked", says });

export const CODES = {
  "missing-path": problem(
    "The instructions cite a path that does not exist.",
    "Correct it or remove it: an agent that follows it finds nothing.",
  ),
  "missing-script": problem(
    "The instructions give a command whose script is not in package.json.",
    "Correct the command, or restore the script if it was removed by mistake.",
  ),
  "placeholder-script": problem(
    "The instructions give a test command that is still npm's placeholder, which always fails.",
    "Say how to run the real tests, or that there are none yet.",
  ),

  "no-instructions": question(
    "There are no agent instructions, so there is nothing to check.",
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
  "specs-by-wording": question(
    "The wording suggests that specs live here, and the name does not say so.",
    "If they do, say it plainly; if not, ignore this.",
  ),
  "no-package-json": question(
    "The instructions give a package.json script, and there is no package.json at the root.",
    "Does it run in another folder? If so, the instructions should say which.",
  ),

  "optional-path": notChecked("paths described as optional or not committed"),
  "ignored-by-git": notChecked("paths ignored by git"),
  "other-repository": notChecked("paths in someone else's repository"),
  "unknown-folder": notChecked("paths whose first folder is not here"),
  "tool-command": notChecked("commands that run a tool directly"),
  "other-command": notChecked("commands that are not tests or linters"),
  "linked-doc": notChecked("paths and commands in linked documents"),
  "long-line": notChecked("the end of very long lines"),
  "unreadable-file": notChecked("files that cannot be read"),
  "invalid-json": notChecked("scripts, because package.json is not valid JSON"),
  "specs-not-declared": notChecked("specs"),
  "tests-not-declared": notChecked("tests"),
  "linter-not-declared": notChecked("linter"),
};
