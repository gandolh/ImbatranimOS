# Brief 218: Windows come back with what was open

**Depends on:** 198 and 200, which change the same editors. Useful without 217, and better with it.

**Builder:** Opus for the drafts, Sonnet could do the rest: one small contract, then app by app.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23, the third step of the persistence the owner asked for
([decisions-sessions-and-weight.md](../../wiki/decisions-sessions-and-weight.md)). Calls marked (planner) are
Claude's. Line numbers are from that day.

## Context

After a reload the windows return to their places, but empty. `PersistedWindow` (`windowStore.ts`) keeps a window's
app and position and no file. An app can keep up to 512 characters with `system.window.saveState`, added for the
Terminal in November, and the Terminal is still the only one that does. So Notepad comes back without its note and
Files at the home folder. Text that wasn't saved is gone.

## Decisions

All settled. None is open.

- **Each app keeps where it was,** in the 512 characters that exist:

  | App | Keeps |
  |---|---|
  | Notepad, Code Editor | The open file or files, the front one, the cursor's line |
  | Files | The folder and the view |
  | Image Viewer | The picture |
  | Media Player | The track and its second, paused |
  | Calendar | The view and its date |
  | The rest | Nothing |

- **A file that is gone or can't be read** opens the app empty with its ordinary message. Nothing is retried.
- **Unsaved text is kept as a draft on the server** (planner). A new `system.drafts` with `save`, `load` and `drop`,
  one draft per window and file, at most 1 MiB, written 2 s after the last key and when the page is hidden. Drafts
  live outside the home folder's visible files, and a backup doesn't hold them.
- **A draft comes back as unsaved text,** with the same mark the window has today, and never touches the file. If the
  file changed meanwhile, saving asks as it does for any file changed by someone else.
- **A file opened in another window finds its draft too** (the owner's answer, 2026-12-23: one unsaved draft for a
  file, offered when the file is opened again). A phone's browser can close a tab without a question, and the window
  that held the text is gone with it.
- **A draft goes** when the text is saved, when "Don't save" is chosen, and after 30 days.
- **198's question stays** when the page is left with unsaved text (planner). A draft may be 2 seconds behind.
- **Only Notepad and Code Editor write drafts** here. The marketplace's editors can, once the kit ships it. That is a
  brief in imbatranim-apps.

## Files you OWN

- `packages/ui/src/system.ts` and its notes, `apps/core/src/system/createSystemHandle.ts`, a small drafts module in
  `apps/backend/src/modules/`, and their tests
- The six apps named above under `apps/add-ons/`, with their tests
- `docs/adding-an-app.md`, `corpus/log.md`

## Files you must NOT touch

- `windowStore.ts` beyond a longer limit if one is truly needed, the Terminal, `useUnsavedGuard`

## What to do

1. The contract and its tests, then Notepad whole as the example, then the other five.
2. For each app, one test that closes it with a state and opens it again.

## Acceptance

- By hand in Chromium at 390x844 and 1280x800: each app of the table with something open, a reload, and it is there.
- "An hour of notes" in a new, never saved file: the tab is killed from the browser's task manager, and the text is
  back.
- A file changed in the Terminal while its draft waited: saving asks.
- A saved file with unsaved changes, its tab killed, then opened from Files in a new window: the changes are there, marked
  unsaved.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built. Windows come back with what was open, after a reload and in the next tab, and unsaved text of Notepad and Code Editor outlives its
tab. Ready for deploy (`server`).

- **The window's state** goes through `keepWindowState` and `readWindowState` in the kit. The limit stays at 512 characters and is checked where
  the state is written: an app hands over shorter states after the whole one, and the first that fits is kept. A place outside the home opens the
  app empty. Code Editor drops the files furthest from the front one first. After a reload its tab list in `sessionStorage` fills them in again;
  a new tab has only the ones that fitted.
- **Drafts** are files beside the database (`drafts/` next to `db.sqlite`, 0600 in a 0700 folder), one per app and file or new text, named by a
  hash. At most 1 MiB, 30 days from the last write. Files hides the folder like the database's, its search doesn't go there, and the backup
  leaves it out: `backup.service.ts` names it, one line more than the brief's list of files.
- **Per file and app, not per window.** "One draft per window and file" and "a file opened in another window finds its draft" don't go together,
  so a file has one draft per app, and the last window that typed wins.
- **A new text has an id** that its window keeps, and the desktop with it. The next tab continues the desktop, with the text in its window.
  An empty Notepad or Code Editor window takes over the newest text only when its window is gone and no kept desktop names it: after that
  desktop ended without asking, or a day after its tab closed. Until then a phone's empty Notepad can't take what a laptop is typing.
- **Log off** waits for the deletes of what was answered "Don't Save", since signing out ends the session they need.
- **The file comes back, its folder doesn't.** Image Viewer and Media Player show the picture and the track. Next and previous, the date grid and
  the playlist have no folder to show until the file is opened from Files again. An app gets a folder only from the user, and giving it again after a reload
  is a security call the brief doesn't make. **Open, the owner's:** may the desktop give an app the folder again that it had before the reload?
- **Recent files hold one app per file,** so a note that was opened in Code Editor later can't come back in Notepad's window: it says "Could not
  open this file."
- **The walk found two faults, both mended with a test.** Code Editor put a line near the end of a file just below the window's edge. Media Player
  came back at 0:00 now and then, when the browser knew the track before the window listened.

| Acceptance | Evidence |
|---|---|
| Each app with something open, a reload, and it is there | Walked at 1280x800 and 390x844, in light and dark, by a reload and by a new tab after the old one closed: the note at line 40, the code at line 80, Files in Documents as icons, the second picture, the track at 42 s and paused, the earlier week. On a touch phone Code Editor gives a file to Notepad, as before, and that one comes back. |
| "An hour of notes", the tab killed | The renderer was crashed over the DevTools protocol, so nothing ran at the end. The next tab has the text, once, marked unsaved. So do two new texts in Code Editor. |
| A file changed in the Terminal while its draft waited | Written from a shell in the container and not from the Terminal app: saving asks, and the file keeps the shell's text until Overwrite. |
| A saved file with unsaved changes, opened from Files in a new window | The changes are there, marked unsaved, in a second tab whose desktop is its own. The file is as it was. |
| `npm run check` | Not run in this round: the check of the merged briefs is one run of its own. The specs of every changed module pass. |
