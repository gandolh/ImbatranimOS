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
