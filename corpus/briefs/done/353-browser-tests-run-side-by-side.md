# Brief 353: The browser tests run side by side, and a reinstall is replayed to its end

**Depends on:** none. Not beside 346, which changes the replay spec too.

**Builder:** Sonnet: a folder for each run, a loop that closes the front window, and a file for a stand-in.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

Two runs of the browser tests on one machine overwrite each other's sign-in, and a helper that closes all windows
hangs on a phone. A test of the Marketplace can't replay a reinstall, because its stand-in leaves out a file. All
three are mended in the tests, and no app changes.

From the todo `what-the-briefs-of-2026-12-28-left`, three items.

- **One folder for every run.** `apps/core/playwright.config.ts:5` names a fixed folder in the system's temp folder.
  It holds the session, the look to put back at the end, and the results.
- **`closeWindows`** takes the list of Close buttons once and presses them in that order
  (`apps/core/e2e/desktop.ts:59-63`). On a phone the windows cover each other, so it waits for a button that lies
  under another window. The list also shifts with each window that goes.
- **The replay spec's `writeApp`** writes no `imbatranim.json`
  (`apps/backend/src/modules/marketplace/marketplace.replay.spec.ts:49`). A reinstall of an app from a URL reads that
  file from the fetched source (`apps/backend/src/modules/marketplace/marketplace.service.ts:896`), so it fails before
  it comes to the server's stop.

## Decisions

All settled. None is open.

- **Each run makes a folder of its own** with `mkdtemp`, which only its user can read, since the session is in it. The
  config runs again in each worker, so the first one puts the path into `OS_E2E_DIR`, and the workers and the teardown
  read it from there.
- **`OS_E2E_DIR` set by hand is used as it is and stays.** Playwright's `--last-failed` reads the results of the run
  before, so it needs a folder that lasts.
- **The teardown deletes the session and the kept look from a folder that the run made.** The results stay for whoever
  looks at a failure, as today.
- **Two runs against one server still share its settings,** the theme among them. The folder is for runs against two
  servers, or for specs that change no setting. `docs/getting-started.md` says so in one sentence.
- **`closeWindows` closes the front window until none can be seen.** The front one is the one whose Close button is on
  top at its own middle. A window that doesn't go ends the loop with an error that names it, so a question about
  unsaved text can't hang a run.
- **A minimised window stays,** as today.
- **`writeApp` writes the version 2 manifest that `checked` already has,** made in one place for both.

## Files you OWN

- `apps/core/playwright.config.ts`, `apps/core/e2e/globalSetup.ts`, `apps/core/e2e/globalTeardown.ts`
- `apps/core/e2e/desktop.ts` (`closeWindows`), `apps/core/e2e/windowsSheet.spec.ts`
- `apps/backend/src/modules/marketplace/marketplace.replay.spec.ts`
- `docs/getting-started.md`: the paragraph on the browser checks

## Files you must NOT touch

- `apps/backend/src/modules/marketplace/marketplace.service.ts`, `apps/core/src/`, the other specs in `apps/core/e2e/`

## What to do

1. A test in `apps/core/e2e/windowsSheet.spec.ts` that opens three windows on a phone and calls `closeWindows`. See it
   hang on today's helper, with a short time limit.
2. The loop. Then the folder: first see that a worker and the teardown get the path.
3. In the replay spec: an app from a URL is installed, then installed again by its id. It reaches the server's stop
   (`waiting(1)`) and ends as the app. A second test where the restart cuts it off there: the app is still installed,
   with the failure beside it. See both fail before `writeApp` changes.

## Acceptance

- Two runs of `calculator.spec.ts`, started at the same moment against the dev container, both pass, and neither
  leaves a session file behind.
- A run with `OS_E2E_DIR` set by hand uses that folder and leaves it.
- `calculator.spec.ts`, `touchTablet.spec.ts`, `theme.spec.ts` and `windowsSheet.spec.ts` pass at the sizes they ran
  at before.
- The other tests of the replay spec pass unchanged, and `verify-app-installs` needs nothing: no file it watches
  changed.
- `npm run check` exits 0. Deploy step: none.

## Outcome (2026-12-30)

Built as written, in the tests alone. No app file changed, so there is nothing to deploy.

- **The folder.** The config makes one with `mkdtemp` (mode 700) when `OS_E2E_DIR` is empty, and the teardown deletes
  the session and the kept look from it, also when putting the look back fails. A folder set by hand is used as it is.
  When that folder doesn't exist yet, the setup makes it with the usual mode, and the session in it stays: the
  sentence in `docs/getting-started.md` says so.
- **`closeWindows`** finds the front window by what lies on top at the middle of its Close button. A window that stays
  fails the run and is named. Seen once by a spec that was not kept: Notepad with unsaved words is named, and a
  minimised Clock stays.
- **Red first.** The new phone test hung on the old helper at its 20 s limit, with the Calendar window over the first
  Close button. Both new replay tests failed before `writeApp` wrote the manifest.
- **The walks** were native, not in the dev container, which can't be built here (Docker Hub is refused): the built
  desktop and backend as an ordinary user, Chrome 1280x800 to 360x800 as the four projects set them. `calculator`,
  `touchTablet`, `theme` and `windowsSheet` passed (17 run, 47 skipped by their projects). Two runs of `calculator`
  started together against one server both passed, each with a folder of its own and no session file left. A run with
  `OS_E2E_DIR` set used it and left it.

Checks: `check:fast`, `format:check`, `check:conventions`, `bash corpus/lint.sh`, the replay spec (35 passed, three
more times after that) and the four browser specs. The full gate was the controller's. `verify-app-installs` needed
nothing.

Not checked here: the dev container. Owner step: `OS_E2E_PASSWORD=<the dev owner's password> npm run e2e -w
@imbatranim/core -- calculator.spec.ts`, started twice at the same moment.
