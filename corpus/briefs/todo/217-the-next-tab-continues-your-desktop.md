# Brief 217: The next tab continues your desktop

**Depends on:** 216. Not beside 208 or 213, which change the window store.

**Builder:** Opus: two tabs once fought over one layout, and this must not bring that back.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23, the second step of the persistence the owner asked for
([decisions-sessions-and-weight.md](../../wiki/decisions-sessions-and-weight.md)). Calls marked (planner) are
Claude's. Line numbers are from that day.

## Context

The arrangement of windows lives in one tab's `sessionStorage` (`saveLayout`, `loadLayout`,
`apps/core/src/shared/store/windowStore.ts`), beside the desktop's id (`packages/ui/src/lib/desktopSession.ts`). A new
tab, the same browser tomorrow, or a phone starts empty. After 216 the programs are still running, and nothing can
find them.

It is per tab because a shared `localStorage` made two tabs overwrite each other. A copy on the server is safe if each
desktop has its own row and one tab at a time writes it.

## Decisions

All settled. None is open.

- **A new tab takes the desktop you left last.** If none was left, it starts a fresh one, as today. So two tabs open
  side by side are still two desktops, and someone who comes back in the morning has their windows.
- **Left means no tab holds its Linux windows socket** (`/api/wayland`), which every signed-in desktop keeps open.
  Without the Wayland host that socket closes, so the tab then renews a 90 second lease with its layout instead
  (planner).
- **What is kept:** the desktop's id, its windows as `PersistedWindow`, the workspace on screen, and when it was left.
  One row per desktop in the server's database, at most 256 KiB, for as long as 216 keeps the desktop.
- **The layout outlives a restart of the server.** Its programs don't. Our own apps open again, a Terminal opens as a
  new shell in the folder the old one was in, and a Linux app's window is left out.
- **`sessionStorage` stays first** (planner). A reload reads it and asks nobody, so a reload is as fast as today. The
  server's copy is written on today's 500 ms timer, only when something changed, and when the page is hidden.
- **Another screen, another size.** Places go through `clampToDesktop`, and on a phone `openingPlace` decides, as for
  any window. The big screen's places are kept under their own size, so going back to it finds them.
- **Startup apps don't run** when a desktop is continued.
- **No message and no question.** Whoever wants an empty desktop logs off, which exists. Choosing between several, and
  taking one that is open elsewhere, is 219.

## Files you OWN

- `apps/backend/src/modules/desktop-sessions/` with its specs and one migration
- `windowStore.ts`, `apps/core/src/App.tsx` (the restore), `desktopSession.ts`, their tests, a new
  `apps/core/src/shared/lib/leftDesktop.ts`
- `corpus/wiki/os-layering.md`, `corpus/wiki/glossary-desktop.md` ("left desktop"), `corpus/log.md`

## Files you must NOT touch

- `apps/wayland-host/`, the dotfiles in `prefs`, the backup's list (a desktop isn't part of a backup)

## What to do

1. Tests first: two tabs at once, a tab that crashed, a row from an older version, a row over the limit, a phone after
   a large screen and back.
2. The server's row and its three routes: the left desktops, write, end. All behind the sign-in.
3. The claim is atomic: of two tabs opened together one gets the desktop and the other a fresh one.

## Acceptance

- Four windows on two workspaces, one of them a Terminal with `top` and one Firefox. Close the browser, open another
  one, sign in: all four are back in place and `top` never stopped.
- The same from a phone-sized window, then again from the first size: the first places are back.
- Two tabs open: arranging one never changes the other, also after a reload of both.
- The first load's requests and bytes grow by at most one request and 1 KiB for an empty desktop.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
