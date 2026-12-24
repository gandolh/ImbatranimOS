# Brief 228: Log off asks about unsaved text

**Depends on:** none. Not beside 208, 210, 213, 214, 216 or 218, which change the same files. When 216 comes after this
one, the questions come before it ends the desktop.

**Builder:** Opus: the order of the questions, and one optional call in the kit's contract.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the owner's answer of that day: log off asks, with the dialog that closing a window has. Brief 198
had left it open. Line numbers are from that day.

## Context

Closing a window with unsaved text asks "Save", "Don't Save" or "Cancel". "Log off" closes every window at once and asks
nothing: it empties the list of windows, ends the session and reloads
(`apps/core/src/shared/components/power/sessionActions.ts:19-24`). Start and the power dialog share that function.

Each window's question is there already, as its close guard (`closeGuards`, `apps/core/src/shared/store/windowStore.ts:430`).
But running every guard would do more than ask: the Terminal's ends its shell when it says yes
(`apps/add-ons/repl-interpreter/src/Terminal.tsx:287-304`), and a Linux window's sends "close" to the app
(`apps/core/src/modules/linux-windows/connection.ts:487-490`).

## Decisions

All settled. None is open.

- **A window says when it has unsaved work.** `system.window` gets an optional `setUnsaved?(value: boolean)`, beside
  `setProgress?` (`packages/ui/src/system.ts:289-299`). `useUnsavedGuard` (`packages/ui/src/hooks/systemHooks.tsx:29`)
  calls it, so the five editors here and the installed ones that use the hook need no change.
- **Log off asks those windows only, one after another,** in the order of the window list. Each is shown and brought to
  the front, on its own workspace, and its guard opens the dialog that exists.
- **"Cancel", or a save that fails, stops the log off.** No window closes until every one has answered, so all of them
  are as they were.
- **Then today's steps run as they are.** With nothing unsaved, nothing is asked and nothing waits.
- **The Terminal and Linux windows aren't asked,** as today.
- **A second press of "Log off" while a question is open does nothing.**

## Files you OWN

- `packages/ui/src/system.ts`, `packages/ui/src/hooks/systemHooks.tsx`, `systemHooks.test.tsx`
- `apps/core/src/system/createSystemHandle.ts` (both handles) and its test
- `apps/core/src/shared/store/windowStore.ts` and its test: which windows are unsaved, not kept across a reload
- `apps/core/src/shared/components/power/sessionActions.ts` and a test
- `packages/ui/package.json` (a new minor version), `docs/adding-an-app.md`
- `corpus/wiki/ui-desktop-layer.md`, `browser-key-limits.md` and `glossary.md`, where they name Log off

## Files you must NOT touch

- `Terminal.tsx`, `apps/core/src/modules/linux-windows/`, the editors, `SessionScreens.tsx`

## What to do

1. The optional call, with the hook and both handles. The mark goes when the window closes.
2. A function in the window store that asks and answers yes or no, with its tests: none unsaved, two unsaved, Cancel at
   the second, a minimised window, one on another workspace.
3. `logOff` waits for it.

## Acceptance

- In the running desktop: two notes with unsaved text, one minimised and one on another workspace, a Terminal and Files.
  Log off asks twice and brings each note to the front. "Cancel" at the second leaves all four windows as they were, and
  the Terminal's shell still answers.
- "Save" in both, and the files have the text after the next sign-in.
- "Log off closes the windows, signs out and reloads, as Start's does" (`PowerDialog.test.tsx:84-95`) passes unchanged.
- `npm run check` exits 0. Deploy step: `all`, the owner's.

## Outcome (2026-12-24)

Log off asks each window with unsaved text, one after another in the order of the window list, and ends the session only
after the last yes. The questions are `askUnsaved` in the window store; `logOff` waits for it.

- **A window says that it has unsaved work** through `system.window.setUnsaved?`, new in the kit's 1.9.0.
  `useUnsavedGuard` calls it, so no editor changed. An app that never calls it isn't asked, as before.
- **"As they were" is meant whole.** After a "Cancel" or a failed save, a note that was minimised is minimised again, the
  windows stand in their old order, the workspace is the one Log off was pressed on, and the keyboard is in the window in
  front. So the window whose question was cancelled goes back too, even to another workspace.
- **The answer waits for its click to end.** The walk found this one: a click in a dialog goes on to the window the dialog
  belongs to and raises it. The next question had come up by then, over the wrong window and on the wrong workspace. The
  store now waits for one timer after each answer, and a test plays the click in that order.
- **While a window is being asked, a request to close it does nothing,** as with its own close button. Otherwise "Don't
  Save" would have closed it before the last answer.
- **A guard that breaks counts as a no,** as it does for the close button, so the text stays.

**Tried in the running desktop,** on a scratch home. A Terminal, Files, `shopping.txt` minimised on workspace 1 and
`letter.txt` on workspace 2, both notes with unsaved text. Log off asked about `shopping.txt`, then about `letter.txt` on
its workspace. "Cancel" there left the four windows with the same place, size, order and text, and the Terminal's shell
answered with the same process number and its variable. "Save" in both logged off, and both files had the text. Then the
Code Editor on workspace 1 and Notepad on workspace 3: a second call of Log off changed nothing, "Don't Save" twice logged
off, and both files were as before. With only a Terminal open nothing was asked. A failed save was not walked; a test has
it with the real dialog. The phone was not walked.

The full check and the end-to-end tests run once, after brief 232. Deploy step: `all`, the owner's.
