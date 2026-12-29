# Brief 350: A row in Settings says what is installing, what failed and what stopped

**Blocked by:** the owner's yes to its drawing on the design board

**Depends on:** 349, which changes the same pane and the same service. Not beside 346 and 353, which change the replay
spec too.

**Builder:** Sonnet: two lines in one row, one more line in a list, and one word in place of a button.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

Three rows in Settings keep something back: a stopped server hides that an update failed, a failed install of an app
that left the catalog is shown nowhere, and a Linux app that is being installed only goes grey. Each row will say what
is going on. The first two are in the Marketplace, the third is under Linux apps.

From the todo `what-the-briefs-of-2026-12-28-left`, three items.

**A stopped server hides the rest.** The row's one line is chosen in
`apps/core/src/modules/settings/MarketplaceSettings.tsx:311-321`, and `:322` writes "Server stopped: …" over whatever
it was. So Dismiss can stand beside a line that names no failure, and a row whose update is being built doesn't say
so. The pictures of brief 326 don't show this case.

**A failed install that left the catalog.** The first install of a catalog app fails, and a later version of the
desktop no longer has that app. `list` shows only what the catalog has, what is installed and what came from a URL
(`apps/backend/src/modules/marketplace/marketplace.service.ts:435-475`), and `damagedInstalls` takes only apps from a
URL (`:327`). The kept row stays in the database, and nobody can clear it. Read in the code.

**A Linux app that is being installed.** While one installs, every Install button is off
(`apps/core/src/modules/settings/LinuxAppsSettings.tsx:231`). "Installing …" stands under the results (`:252-256`),
which can be below the edge of the page. Seen in the walk of the built image.

## The drawing

Today beside the proposal for each, light and dark, at 1280x800 and 390x844, with Settings open at the pane.

1. **Marketplace, an installed app with a server, "Harbor", whose update failed and whose server stopped.** Two lines
   under the name: "Install failed: Fetching the source from … took too long. Try again later." and under it "Server
   stopped: It crashed 5 times in 2 minutes (last: exited with 1); not restarting it". Both in today's words, colour
   and size. Beside it the buttons it has today.
2. **The same app while its update is being built.** "Building…" and under it the server's line.
3. **"Apps that could not be read" with three lines:** an installed app that is no longer in the catalog, with
   Uninstall, a failed install from a URL with a damaged record, with Clear, and the new one: "`tidepool.json`: did
   not finish installing, and is no longer in the catalog. Clear it", with Clear.
4. **Linux apps, a search with five results while the second one is being installed.** That row says "Installing…"
   where its button was, in the look that "Installed" has there. The other rows keep their grey Install buttons.

Use made-up apps and descriptions. A row where nothing is wrong is in each picture, to show that it stays the same.

## Decisions

All settled. None is open.

- **The line about the install comes first, the server's second.** The install is what the buttons beside it are
  about.
- **With no install running or failed, the server's line stands alone,** as today.
- **Both lines wrap on a failed row,** as brief 326 decided for the reason. On any other row each is cut to one line,
  with the rest in its tooltip.
- **"Checking…" and "Up to date." take the place of the first line only.**
- **The new line has the words of the ones beside it:** no capital, no full stop, and it ends "Clear it". The file's
  name comes first, as for an installed app that left the catalog (`marketplace.service.ts:466`).
- **It carries `neverInstalled`,** so the pane shows Clear and asks nothing. The row goes only by that press. No
  stored row is dropped by itself, since the app can come back to the catalog.
- **An install that is still running isn't listed there.**
- **For the Linux app the job says which row it is:** an `install` that runs, whose `target` is the row's `attr`. A
  removal and an update change no row. The line and the log under the results stay.
- **"Installing…" is text and not a button,** as "Installed" is there. The line under the results keeps being what a
  screen reader hears.
- **The model:** by `verify-app-installs` a change to the listing needs only its step 4.

## Files you OWN

- `apps/core/src/modules/settings/MarketplaceSettings.tsx`,
  `apps/core/src/modules/settings/MarketplaceSettings.test.tsx`
- `apps/core/src/modules/settings/LinuxAppsSettings.tsx`, `apps/core/src/modules/settings/LinuxAppsSettings.test.tsx`
- `apps/backend/src/modules/marketplace/marketplace.service.ts` (`damagedInstalls`, `list` and the comment on
  `neverInstalled`), `apps/backend/src/modules/marketplace/marketplace.replay.spec.ts`
- `apps/core/src/shared/registry/marketplace.tsx`: the comment on `neverInstalled`
- `.claude/skills/verify-app-installs/model.json`

## Files you must NOT touch

- `apps/backend/src/modules/linux-apps/`, `apps/backend/src/db/`, `packages/ui/`

## What to do

1. Read `verify-app-installs` and run its model as it is.
2. Tests in `apps/backend/src/modules/marketplace/marketplace.replay.spec.ts`, seen to fail: a first install fails,
   its file leaves the catalog, and the list has the line, before and after a restart. Clear takes it away for good.
   An installed app that left the catalog keeps its own line and gets no second one.
3. Tests of both panes, seen to fail: failed and stopped, building and stopped, stopped alone, the new line with
   Clear, and the row of the Linux app during an install, a removal and an update.
4. The three changes as drawn, then step 4 of the skill.

## Acceptance

- The built pages are captured beside the approved drawing, at both sizes and in both modes, and the outcome names
  every difference.
- A failed row of an app whose server stopped shows both reasons whole at 390x844, with no button cut off.
- When the app is back in the catalog, its failed install is a row with Install and Clear again, and the line is gone.
- No row of the database changes until Clear is pressed.
- `npm run check` exits 0. Deploy step: `all`, the owner's.
