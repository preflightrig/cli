# What went wrong, and where its defence is

The kits grow from here ([decisions/0006](../decisions/0006-the-kits-grow-from-what-went-wrong.md)). One line per failure that really happened in our work. Change its state in the same change that moves it.

| What happened | Cause | Where the defence is | State |
|---|---|---|---|
| An agent deleted a file of the owner to make the checks pass | The check blamed it for the work of others | A program: silent when the session changed nothing | In the kit |
| `1.500` was read as 1.5 and a beam "complied" | The code guessed | A program for the usual shape; the reviewer for the rest | In the kit |
| The same rule was decided in four places | Each task looked only at itself | The reviewer | In the kit |
| Another test tube was drawn instead of the mark | Nothing said that it is fixed | A written rule, with the exact file | Written; its trial has not run |
| The instructions gave facts that were no longer true | A fact was copied where it changes | One place: read it from npm each time | Written |
| A check said "skipped" and ended well | A check that cannot look was treated as a pass | A program that fails when it cannot look | `docs/brand/sync.mjs` ends with an error when it cannot look; one other repository uses it on each pull request, the website does not yet |
| 16 merged work copies were forgotten | The command that lists them had to be remembered | A program, at the start of the next change | In `npm run route -- start` of this repository |
| The owner did not know in how many repositories we worked | It was only in the head of the agent | A written map | Written |
| Old decisions stayed in the instructions beside the ones that replaced them, and an old one was applied | An agent copies the form that it finds: in a pile, it piles | Tidy once, and a written rule: [spec 0014](../specs/0014-the-old-decision-leaves.md) | Written; tried in an invented project |
| An example that we were about to publish passed the check and did not build | Only the fast check was run, and it says that the build is apart | A program: GitHub builds each pull request of a project. For code shown on a page, only a written rule: build it first | In the kit; the page was corrected before it was published |
