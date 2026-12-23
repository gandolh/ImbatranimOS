# Brief 199: Settings are read before the desktop opens

**Depends on:** none.

**Builder:** Sonnet: one function, one screen and their tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

When the first read of the settings fails after sign-in, the desktop opens with defaults and says nothing. The next
change then writes the defaults over the settings the machine had.

`hydratePrefs` in `apps/core/src/lib/prefs.ts:86-116` catches every error and resolves.
`apps/core/src/modules/auth/AuthGate.tsx:48-54` takes that as "read" and shows the desktop. Nothing reads again until
a reload.

Run on 2026-12-22 in a browser that had no local copy: the machine had Calendar, Clock and Paint pinned to Start, and
the first `GET /api/prefs` got 502, as during a deploy. The desktop opened with the default pins and read the settings
only once. Pinning Calculator saved the default pins plus Calculator, and the owner's three were gone. Each settings
key goes to the server whole, so the wallpaper, the appearance, the startup apps and the file types can be lost the
same way. Only the desktop's icons are guarded (`apps/core/src/shared/store/desktopStore.ts:69`).

A second gap in the same step: `rehydrateDotfileStores` in `apps/core/src/shared/store/dotfiles.ts:27-40` leaves out
the store for `imbatranimos:linux-apps`. In a new browser, Linux apps type in English (US) until the page is reloaded,
whatever Settings holds.

## Decisions

All settled. None is open.

- **The desktop waits for the settings.** `AuthGate` already shows "Starting up… Reading your settings." It stays
  there until a read has worked. Sign-in needs the same server and the same database, so nothing is lost by waiting.
- **It tries again** after 1, 2, 4 and then every 8 seconds, and at once when the browser says it is online again.
- **From the second failure on it says so:** "Your settings didn't load. Trying again…", with a "Try now" button.
- **A 401 goes back to sign-in**, as today.
- **`hydratePrefs` rejects when the read fails.** Nobody else may mistake a failure for a read.
- **The Linux apps store joins the list.** It moves to `apps/core/src/shared/store/`, where the others are.
- One value per key and the last write wins, as decided.

## Files you OWN

- `apps/core/src/lib/prefs.ts`, `apps/core/src/modules/auth/AuthGate.tsx`, `apps/core/src/shared/store/dotfiles.ts`,
  `apps/core/src/modules/linux-windows/keyboardLayout.ts` and its two importers, and their tests

## Files you must NOT touch

- The write queue in `prefs.ts`, the backend

## What to do

1. Write a test for `AuthGate`: 502, then 200. The desktop appears after the second answer, with the server's
   settings.
2. Write a test that every key in `DOTFILE_KEYS` with a store is read again. `imbatranimos:app-id-migrations` has
   none.
3. Make the read reject, and add the wait to `AuthGate`.

## Acceptance

- With the first two reads failing, no `PUT /api/prefs` leaves the browser before a read has worked, and the pins are
  the owner's.
- In a new browser the first Linux app gets the layout from Settings.
- `npm run check` exits 0. Deploy step: `all`, the owner's.

## Outcome (2026-12-23)

Built in the commit ending `(brief 199)`, ready for deploy.

- **The desktop waits.** `hydratePrefs` rejects when the read fails, and `AuthGate` tries again after 1, 2, 4 and then
  every 8 seconds, at once on "online", with one timer. From the second failure it shows the brief's words and "Try
  now". A 401 before the desktop has been there shows sign-in and stops the tries.
- **A time limit.** The app's requests had none. The read of the settings has one of 10 seconds.
- **Linux apps** read their keyboard layout again with the other stores; the store is in `shared/store/`.
- **One thing more than the brief.** The appearance and wallpaper stores migrate an older local copy as they load, and
  that queued a write to the server before any read. They now go through `readFirstStorage`, which keeps such a write in
  the browser until a read has worked.

**Checked in Chromium** at 390x844 and 1280x800, light and dark, against a second backend and Vite in the dev
container, with the reads answered 502 in the browser: the screen says so, no `PUT` left before a read worked, and Start
showed the pins the server held.

**Checks:** the 12 new or changed tests failed before the change. One test of `prefs.ts` expected a failed read to
resolve; it now expects a rejection, as the brief decides.

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os all`.
