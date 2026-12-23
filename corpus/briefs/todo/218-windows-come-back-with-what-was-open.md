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
