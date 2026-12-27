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

## Outcome (2026-12-27)

Built. A new tab, on any device, goes on with the desktop that was left last. Ready for deploy (`server`).

- **The rules** are on [the decisions page](../../wiki/decisions-sessions-and-weight.md#how-the-next-tab-finds-it), and for the owner in
  `docs/architecture.md`, "After the tab is closed".
- **Added: one page writes a desktop.** Each page names an id of its own on the windows socket (`&tab=`) and on each write. Without it a laptop that
  slept while a phone went on with its desktop would have written its old arrangement over the phone's before its socket was refused.
- **"Open" means two things.** For the next tab it is the windows socket alone, as the brief says. For 216's keeping, freezing and making room it is
  any socket. Nothing is ended by the first meaning.
- **An emptied desktop has no row**: closing every window leaves nothing to go on with, so the next tab starts fresh.
- **Three files outside the list:** the windows gateway and `connection.ts` for the page's id, and the Terminal, whose window now keeps its folder
  beside its token.
- **The kit, under 1.11.0:** `renewDesktopSessionId` takes an optional id, for a tab that goes on with another desktop.
- **A backup's copy of the database has the rows deleted**, since a desktop is in no backup.
- **Rollback:** an older image opens the migrated database and ignores the table. That is held by a test of this build's `migrate()`; no older image was
  run.
- **Not kept:** a scroll position, a selection, an app's zoom, and the size a maximised window goes back to, as after a reload today.

**Acceptance**, walked on the merged build with the built shell, mouse and keyboard, on a fresh home:

| Line | What was seen |
|---|---|
| Four windows on two workspaces, another browser | Files and Notepad snapped with the shared edge at 69 %, a Terminal with `top`, Firefox with text typed into a page. In a second browser the four rectangles, the edge and the workspace were equal, `top` had the same process id, and the page's counter had run on. The same after a reload |
| A phone, then the first size | At 390x844 all four fill the screen, in light and in dark. Back at 1280x800 every rectangle and the edge are the first ones, and `top` is still the same |
| Two tabs | Moving a window in one left the other as it was, also after both reloaded. Of two tabs opened together one took the left desktop |
| First load of an empty desktop | 115 requests to 116. By the browser's `transferSize`, as in the performance sweep, 854 to 858 bytes more (three loads of each build). Counted raw over HTTP/1.1 it is about 1,375 bytes: 554 of content, and 820 of the new answer's headers |
| `npm run check` | Not run by the builder. It runs on the merged main |

- **How long a new tab takes no press.** The desktop is drawn while the server is asked. Milliseconds from that drawing to the first press it takes,
  ten new tabs each:

  | Link | Nothing was left | A desktop was left |
  |---|---|---|
  | Loopback | median 31, at most 44 | median 101, at most 210 |
  | 100 ms added | median 221, at most 226 | median 245, at most 276 |

  An earlier run of the same script had one of 376. The "Starting up" card comes before the desktop and isn't counted.
- **A Terminal in a taken desktop** showed its old screen once, on one connection whose first bytes are `ESC c`. With 100 ms added, a command typed at
  its prompt was right on the line and in its answer, and once more after a reload.
- **A laptop that slept** got 409 for its first write when it woke and went on as a desktop of its own. The other browser's arrangement stood, and the
  next tab had it.
- **A restart of the server:** Files and the Terminal came back in their places, the Terminal with a new shell in the old folder and a line that says
  so. Firefox's window was left out.
- **Without the Wayland host** the tab wrote every 30 seconds, its desktop wasn't given away, and it was free when the tab closed.
- **A backup** taken while a desktop was left had no row of it; the running database had one.
- **Not walked:** an app installed from the Store in a left desktop.
- **Known limits.** A laptop that wakes after the other device has closed takes the desktop back with its own older arrangement, which belongs to 219.
  A connection that died without closing counts as open until the server notices. Reloading a new tab before its first answer leaves that desktop with
  it for up to 90 seconds.
