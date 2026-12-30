# Brief 349: Clear asks nothing, and a failed catalog install says why in words

**Depends on:** none

**Builder:** Sonnet: one call instead of another in the pane, and sentences that are there already.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

When the first install of a Marketplace app fails, its button Clear asks whether to uninstall it, though nothing is
installed, and the reason of the failure is a git command with "exited with 128". Clear will ask nothing. The reason
will be the sentence that an install from a URL already gives.

From the todo `what-the-briefs-of-2026-12-28-left`, two items, both seen in the walk of the built image.

**Clear.** It asked "Uninstall Accessories?" and said that the apps go and their windows close. The button calls
`uninstall` whether the app is installed or not (`apps/core/src/modules/settings/MarketplaceSettings.tsx:405`). In the
same pane, Clear on a failed install with a damaged record calls `forget` (`:522`), which sends the same `DELETE` and
asks no question.

**The reason.** `step` in `build` ends a failed command as its label and the command
(`apps/backend/src/modules/marketplace/marketplace.service.ts:860`). The check of an app from a URL runs the same git
commands and makes a sentence of the answer with `fetchFailure`
(`apps/backend/src/modules/marketplace/marketplace-url.service.ts:407`).

## Decisions

All settled. None is open.

- **Clear on an app that isn't installed calls `forget`.** It sends the `DELETE` without `removeData`, asks nothing
  and closes that row's log. It takes a wrong question away and puts nothing in its place.
- **Data that an earlier install left stays,** as it does today when the box "Also remove its data" isn't ticked. A
  reinstall finds it.
- **Uninstall on an installed app asks what it asks today.**
- **The sentences of `fetchFailure` are used for every git command of an install,** for an app from the catalog and
  for one from a URL that is fetched again: "… took too long. Try again later.", "… was not found, or it is private.
  Only public repositories can be installed.", and "Fetching the source from … failed:" with git's own last line.
- **They move to a file of their own, `apps/backend/src/modules/marketplace/fetch-failure.ts` (new),** which gives the
  sentence. `marketplace-url.service.ts` makes its HTTP error from it and answers as before.
- **The log keeps the command and all that git said.** Its last line is the new sentence.
- **A build step that fails keeps its words** ("Building: … exited with 3"). There the command is the author's, and it
  is what a person would look up.
- **The model:** nothing changes in the order of an install or an uninstall. By `verify-app-installs` a change to how
  git is called needs only its step 4.

## Files you OWN

- `apps/core/src/modules/settings/MarketplaceSettings.tsx`,
  `apps/core/src/modules/settings/MarketplaceSettings.test.tsx`
- `apps/backend/src/modules/marketplace/marketplace.service.ts` (`build` and `fetchCommit`),
  `apps/backend/src/modules/marketplace/marketplace-url.service.ts` (`fetchFailure`)
- `apps/backend/src/modules/marketplace/fetch-failure.ts` (new),
  `apps/backend/src/modules/marketplace/fetch-failure.spec.ts` (new)
- `apps/backend/test/marketplace.e2e-spec.ts`
- `.claude/skills/verify-app-installs/model.json`

## Files you must NOT touch

- `apps/backend/src/modules/marketplace/run-step.ts`,
  `apps/backend/src/modules/marketplace/marketplace.controller.ts`, `packages/ui/`

## What to do

1. Read `verify-app-installs` and run its model as it is.
2. Tests of the pane, seen to fail: Clear on a failed suite and on a failed app from a URL, neither installed. No
   question, one `DELETE` without `removeData`, and an open log of that row goes. Uninstall on an installed one still
   asks.
3. Tests of the sentences in `fetch-failure.spec.ts`: a timeout, a private or missing repository, a server that
   doesn't answer, a commit that isn't there, and a command without any output.
4. In `apps/backend/test/marketplace.e2e-spec.ts`: a catalog app whose repository isn't there. The job's reason is the
   sentence, without "exited with" and without the command, and the log has the command. All of it from repositories
   on the disk.
5. The two changes, then step 4 of the skill.

## Acceptance

- In the dev container, with a catalog entry whose source can't be reached: the row reads "Install failed: Fetching
  the source from …" with git's last line, and no command. Log shows the command. Clear takes the failure away without
  a question, and it stays away after a restart of the backend.
- The answers of the URL check are the same as before, and its tests pass unchanged.
- An installed app whose update failed still has Uninstall with its question.
- `npm run check` exits 0. Deploy step: `all`, the owner's.

## Outcome (2026-12-30)

Built as decided. The sentences are in `fetch-failure.ts`, and `build` hands `fetchCommit` a step that uses them; the
build steps keep their own. Deploy step: `all`, the owner's.

- **Tests** were seen to fail without the change: the two about Clear (a question opened), and in the e2e spec the missing
  repository and the missing commit. The e2e spec's list of catalog ids gained the new entry, `nowhere`.
- **The model** was run before the change and synced after it, with every config as recorded.
- **The walk** was native, not in the dev container, which can't be built here: the built desktop and backend as an
  ordinary user, in Chrome at 1280x800. A catalog entry pointed at a closed port: the row read "Install failed: Fetching
  the source from …" with git's last line, and the log had the `git fetch` command. Clear sent one `DELETE`, asked
  nothing, closed the log, and the row was still "Not installed" after a restart. A failed update of an installed app had
  Dismiss and Uninstall, and Uninstall asked its question.
- **Across a restart** a failure that wasn't cleared reads "The server restarted before this was installed. Install it
  again.", not the reason of the fetch: the reason is held in memory, as before this brief.

Checks: `check:fast`, `format:check`, `check:conventions`, `bash corpus/lint.sh`, `check-models` for
`verify-app-installs`, the pane's test file, and the backend's Marketplace specs and e2e specs. The full gate was the
controller's.

Not checked here: the dev container and the built image. Owner step: after the deploy (`all`), install a catalog app while
its repository can't be reached (the machine offline), read the row and its log, and press Clear.
