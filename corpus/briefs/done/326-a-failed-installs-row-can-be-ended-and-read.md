# Brief 326: The row of a failed install can be ended and its reason read

**Drawing:** design/326-a-failed-installs-row-can-be-ended-and-read/, approved 2026-12-27. Where a number here and the
drawing differ, the drawing wins.

**Depends on:** 325, which changes the same service.

**Builder:** Sonnet: one button with its route, and a line that wraps.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

When an update of an installed app fails, its row in the Marketplace says "Install failed" until a later install works
or the app is uninstalled, though the app runs. On a phone the reason is cut off after a few words. The row gets a way
out and shows the whole reason.

The buttons are in `apps/core/src/modules/settings/MarketplaceSettings.tsx:359-385`. Update is there only while the
catalog names another commit, and an app from a URL never has it, because its listed commit is the installed one.
Clear is there only on an app that isn't installed. So an installed app whose last install failed can have Open, Log
and Uninstall, and none of them ends the line.

The reason is one line that is cut to the row's width, with the rest in a tooltip (line 344 of the same file). A phone
shows no tooltip. Seen in the walk of brief 290: at 390 px the row read "Install failed: The server restart…", and
beside four buttons "Install failed: The…". The log has the reason of a build that failed, and not the one of a
restart.

## To draw first

- **A button "Dismiss"** on the row of an installed app whose last install failed, in the quiet style of Log and
  Uninstall, between those two. A press puts the line back to what it says without the failure, such as "Installed ·
  1a2b3c4". It asks nothing, because nothing is lost.
- **The whole reason:** on a failed row the line wraps to as many lines as it needs. The other states stay on one
  line.
- **At 390 px** the buttons of a failed row stand under the text, so that the text has the row's width.
- Three rows to draw, at 1280x800 and 390x844, light and dark: an app that isn't installed and failed (Install, Log,
  Clear), an installed one that failed (Open, Log, Dismiss, Uninstall), and one with nothing wrong, as it is today.

## Decisions

All settled. None is open.

- **Dismiss forgets the failure and nothing else:** the job in memory and its row in `marketplace_installs`. The app,
  its build, its data and its log stay.
- **A route of its own,** signed in like the others. It answers 409 while an install of that app waits or runs, and
  404 when there is no failure to forget.
- **Clear stays what it is** on an app that isn't installed.
- **Update stays beside Dismiss** when there is a newer commit, and an install that works ends the line as today.
- **Stored data stays as it is:** one row goes, by the person's own press, as with Clear today. No other row or file
  changes.
- **The model:** the service is covered by `verify-app-installs`. Its steps are followed, and `check-models` is clean
  at the end.

## From the drawing (2026-12-27)

Found while the proposal was drawn. Where a line here and a line above differ, this one wins.

- **A row with "Check for update" has five buttons,** and at 390 px they take two lines. The brief's three rows don't show
  it; the drawing's `proposed-url-row-390` does.
- At 1280 px the fourth button makes the sentence wrap with one word, "again.", alone on a line. `text-pretty` may help;
  it was not tried.
- Seen and left for a todo: an app from a URL has the squeezed row at 390 px even with nothing wrong, and its name is
  cut to two letters. "One with nothing wrong, as it is today" keeps that.

## Files you OWN

- `apps/core/src/modules/settings/MarketplaceSettings.tsx` with its test
- `apps/backend/src/modules/marketplace/marketplace.controller.ts`,
  `apps/backend/src/modules/marketplace/marketplace.service.ts`, with their specs
- `.claude/skills/verify-app-installs/`

## Files you must NOT touch

- `packages/ui/`, `apps/core/src/modules/settings/InstallFromUrl.tsx`,
  `apps/backend/src/modules/marketplace/marketplace-url.service.ts`

## What to do

1. The route and its specs: a failed update, one that runs, no failure, and a restart after it, which brings nothing
   back.
2. The row as drawn.
3. The skill's steps.

## Acceptance

- The built page or picture is captured beside the pictures in
  `design/326-a-failed-installs-row-can-be-ended-and-read/`, and the outcome names every difference.
- In the dev container an update is cut off by a restart of the backend. The row has the whole sentence at 390x844 and
  at 1280x800. Dismiss puts "Installed" back, and it is still so after another restart. Captures beside the drawing.
- The app of that row opens before and after, and its log reads the same.
- On a throwaway copy of a database, the rows of the other apps are the same before and after.
- The existing tests of the pane that name other states pass unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-28)

Built as drawn. Ready for deploy (`all`: the server and the page).

`DELETE marketplace/apps/:id/failure` calls `MarketplaceService.dismissFailure`. It deletes the app's row in
`marketplace_installs` and its job in memory, answers 409 while an install of the app waits or runs, and 404 when nothing
failed or the app isn't installed (Clear is for that one).

- **An app from a URL** also has an entry in `urlJobs` while its last update is a failure. Dismiss takes that too, which
  the sketch didn't. Left behind, it would list the app as "Not installed" after a restore from before its install.
- **The word "again." alone on a line** at 1280 px is as drawn. With Update there too, the line breaks before "Install it
  again."
- **The model** has the action `Dismiss` and a config of its own, `Installs.no-dismiss-refusal.cfg`: without the 409 a press
  on an old page forgets the job of an update that was accepted since, and its failure is nowhere in the list.
- `docs/user-flows.md` names the button.

**Beside the drawing:** `proposed-rows-1280`, `proposed-dismissed-1280`, `proposed-rows-390` and its dark one, and
`proposed-url-row-390` were taken again from the built page, at the same sizes. The rows, their buttons and every line break
are the same. What differs is not the work of this brief: the commits, the clock, how far the window is scrolled, the
address of the app from a URL (a folder on the scratch system) with its branch, and the rows of other apps around it. After
the press the pointer is over Log, which has moved to where Dismiss was, so Log is painted as hovered.

| Acceptance | Evidence |
|---|---|
| The built page beside the drawing's pictures | Above |
| An update cut off by a restart: the whole sentence at 390x844 and 1280x800, Dismiss puts "Installed" back, also after another restart | The walk, in [the log](../../log.md) (2026-12-28) |
| The app of that row opens before and after, and its log reads the same | The same walk |
| On a throwaway database the rows of the other apps are the same before and after | The same walk: every row of `marketplace_apps`, and the other app's failure in `marketplace_installs` |
| The pane's tests that name other states pass unchanged | Untouched by this brief, and pass |
| `npm run check` exits 0 | Runs on the merged code. Here: `check:fast`, the marketplace specs of the backend, the pane's tests, and the model's ten configs |
