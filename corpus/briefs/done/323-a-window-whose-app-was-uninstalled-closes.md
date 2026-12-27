# Brief 323: A window whose app was uninstalled closes after a reload

**Depends on:** none.

**Builder:** Sonnet: one pure function, the moment that calls it, and their tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A Marketplace app has a window open in one tab, and another tab uninstalls the app. After a reload the first tab has
the window back, with "Unknown app: slow-clock" where the app was. The window closes by itself after this brief, once
the list of installed apps is known.

`restoreLayout` (`apps/core/src/shared/store/windowStore.ts:1340`) puts back every kept window without a look at the
apps there are. It can't look: the list of Marketplace apps is asked for as the page starts
(`apps/core/src/App.tsx:49`) and comes later, before or after the windows. A window without an app shows "Unknown app"
(`apps/core/src/shared/components/window/WindowContainer.tsx:180`). A new tab that takes a left desktop goes through
the same function. Seen in the walk of brief 290.

For the same reason a window whose app **is** installed shows "Unknown app" for the moment until the list is there.
Read in the code, not run.

An uninstall in the same tab closes the app's windows already
(`apps/core/src/modules/settings/MarketplaceSettings.tsx:185`), and its dialog says "and its window closes".

## Decisions

All settled. None is open.

- **Once for each page load:** at the first list that was read, when the desktop's windows are back, whichever comes
  last. A list that can't be read closes nothing, and the next one that is read decides.
- **A pure function names the windows to close.** A window goes when its app isn't in the registry, it is no Linux
  window, and the list says that the app is gone: it is listed as not installed, or it isn't listed at all.
- **A line under `problems` keeps a window** when it could be about that app. For an app from a URL (its id starts
  with `x-`) that is a line with its `appId`. For any other id it is any line, because a catalog file that can't be
  read doesn't say which apps are in it.
- **An app that is installed keeps its window,** also when its build is missing, or while it is being installed or
  updated.
- **Until that first list was read, a window without an app shows "Loading…",** the text that the same file has for an
  app on its way (`apps/core/src/shared/components/window/WindowContainer.tsx:170`). "Unknown app" stays for what is
  left after.
- **It closes with `remember: false`,** so the window's place isn't written down for an app that is gone. Nothing
  asks: there is no app in it that could hold unsaved work.
- **Stored data stays as it is.** The app's data folders, its recents and its drafts aren't touched. The kept layout
  loses the window by its ordinary write, as with any closed window.

## Files you OWN

- `apps/core/src/shared/registry/marketplace.tsx`, `apps/core/src/shared/lib/leftDesktop.ts`, `apps/core/src/App.tsx`,
  `apps/core/src/shared/components/window/WindowContainer.tsx` (the last branch), with their tests

## Files you must NOT touch

- `apps/core/src/modules/settings/MarketplaceSettings.tsx`, `apps/backend/`,
  `apps/core/src/shared/store/windowStore.ts`

## What to do

1. The function with its test: gone and listed, gone and not listed, installed, build missing, being installed, a
   problem line with and without an id, a built-in app, a Linux window.
2. The call, with a test for each order: the list first, the windows first, a list that fails and a later one that
   works.
3. "Loading…" until the first list.

## Acceptance

- In the dev container, with two tabs in Chromium: a Marketplace app has a window in the first tab, the second one
  uninstalls it, the first reloads. The window is gone, and the other windows are where they were. The same with a new
  tab that takes the desktop. Captures.
- A second Marketplace app that stays installed keeps its window over the same reload.
- With the answer of `/api/marketplace` held back for 5 seconds, that window says "Loading…" and then shows its app.
- On a throwaway home the app's data folders are the same before and after.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built as written. A kept window whose app was uninstalled closes once the list of installed apps was read and the desktop's
windows are back, whichever comes last. Until then a window without an app says "Loading…". Ready for deploy (`server`).

- **Which windows go:** `windowsOfGoneApps` in `apps/core/src/shared/registry/marketplace.tsx`, a pure function of the
  windows, the listing and the ids in the registry. An app that is installed, being installed or waiting for its install
  keeps its window; one whose install failed and that isn't installed doesn't.
- **When:** `firstListing` in the same file is the first list that could be read, and `show()` in `leftDesktop.ts` closes the
  windows after it, once for each page. A tab that reloads and a new tab that takes the desktop both go through there, so
  `App.tsx` didn't change.
- **Any problem in the list keeps every catalog app's window,** as decided, also one that is about another app, such as a
  damaged `verified.json` or an app that left the catalog. While such a line is there, "Unknown app" stays as before. An app
  from a URL needs a line with its own id.
- **Without a list the window keeps "Loading…":** when the server can't answer, the next list is read when the Marketplace
  pane opens or the page reloads.
- **Tests first:** sixteen failed on the old code, twelve of them for the function that wasn't there. The others: the list
  after the windows, the windows after the list, a list that can't be read and then one that can, and the text of a window
  without an app. They also hold that the app's remembered place and the other windows stay as they were.
- **Not run by this build:** the walk with two tabs, the answer held back for five seconds, the app's data folders on a
  throwaway home and the full `npm run check`. They run once for the six briefs of this batch (315, 316, 318, 322, 314 and
  323), after their merge.
