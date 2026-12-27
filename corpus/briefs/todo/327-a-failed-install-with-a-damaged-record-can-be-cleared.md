# Brief 327: A failed install whose record is damaged is named and can be cleared

**Drawing:** design/327-a-failed-install-with-a-damaged-record-can-be-cleared/, approved 2026-12-27. The owner chose
the wording of the line beside it: no capital, no full stop, and it ends "Clear it". Where a number here and the
drawing differ, the drawing wins.

**Depends on:** 326, which draws and changes the same pane.

**Builder:** Sonnet: one line in the listing, one warning, one button's word.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

When the stored record of a failed install from a URL is damaged, the Marketplace says nothing of that app, and the
record stays for ever. It takes a hand edit, a damaged backup or a later version with stricter rules. The person gets
a line about it and a button that clears it.

At a start, `failCutOffInstalls` (`apps/backend/src/modules/marketplace/marketplace.service.ts:272`) makes a failed
job of each accepted install that did not end. For an app from a URL it also needs the stored manifest and source.
When `readAcceptedUrlInstall` can't read them, the app isn't put into `urlJobs`, so `list` (line 378) never comes to
it. Found by the builder of brief 290, which has a test for it
(`apps/backend/src/modules/marketplace/marketplace.replay.spec.ts:404`).

An **installed** app with a damaged record has a line of its own today, under "Installed apps that could not be read",
with Uninstall (`apps/core/src/modules/settings/MarketplaceSettings.tsx:484`).

## To draw first

- **A line for it in the same list,** worded like the line beside it (the owner's pick of 2026-12-27): "from a URL, did
  not finish installing, and its stored record is damaged. Clear it", with a button "Clear". The pictures show the
  first wording, with a capital and a full stop.
- **The list's heading** is "Installed apps that could not be read" today, and this app isn't installed. The drawing
  shows the heading as "Apps that could not be read".
- Clear asks nothing: there is no app, no data and no window.
- At 1280x800 and 390x844, light and dark, with one line of each kind.

## Decisions

All settled. None is open.

- **It is named and not dropped at a start.** A start that deletes a row it can't read would remove stored data by
  itself, and a record that a later version refuses may read again after a step back.
- **The listing names it under `problems`,** with its `appId` and a mark that it was never installed. The pane picks
  the words and the button by that mark. An older page shows it with Uninstall, which works too.
- **Clear is today's `DELETE` of the app.** It works for such an app already, because the failed job exists. No new
  route.
- **A start writes one warning into the server's log** for each such record, with the app's id and which part didn't
  read, and never the content.
- **Install stays a 404 for it:** there is no source to build from.
- **Stored data stays as it is:** the row goes only by the person's press.
- **The model:** the listing needs only step 4 of `verify-app-installs`, and `check-models` is clean at the end.

## From the drawing (2026-12-27)

Found while the proposal was drawn. Where a line here and a line above differ, this one wins.

- **The row can name the repository.** "Nothing else can be read" is wrong when only the manifest is damaged, which is
  the Acceptance's own case: the source is a column of its own and still reads. The line names it where it reads, and
  the app's id where it doesn't.
- **The line is only for an id with no row in `marketplace_apps`.** A reinstall of an installed app from a URL stores
  no manifest on purpose, so "doesn't read" isn't "damaged" there.
- The sketch writes no warning into the log. The brief's warning stands.

## Files you OWN

- `apps/backend/src/modules/marketplace/marketplace.service.ts`,
  `apps/backend/src/modules/marketplace/marketplace.replay.spec.ts`
- `apps/core/src/modules/settings/MarketplaceSettings.tsx` with its test,
  `apps/core/src/shared/registry/marketplace.tsx` (the type of a problem line)
- `.claude/skills/verify-app-installs/model.json`

## Files you must NOT touch

- `apps/backend/src/modules/marketplace/url-app-record.ts`, `packages/ui/`, `apps/backend/src/db/`

## What to do

1. The test at line 404 of the replay spec now expects the line under `problems`. Its half about the rest of the list
   stays.
2. The listing, the warning, then the pane as drawn.
3. A test that a cleared one doesn't come back with the next restart.

## Acceptance

- The built page or picture is captured beside the pictures in
  `design/327-a-failed-install-with-a-damaged-record-can-be-cleared/`, and the outcome names every difference.
- In the dev container, on a throwaway database: an app from a URL is being built, the backend is stopped, the
  manifest in its row is cut in half, the backend starts. The line is there, the rest of the list is as before, and
  the log has the warning. Clear takes it away, and it stays away after a restart. Captures beside the drawing.
- An installed app with a damaged record has the same words and the same button as today.
- The rows of the other apps in that database are the same before and after.
- `npm run check` exits 0.
