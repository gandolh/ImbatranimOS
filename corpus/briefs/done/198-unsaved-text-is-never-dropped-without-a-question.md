# Brief 198: Unsaved text is never dropped without a question

**Depends on:** none. 200 changes Notepad's editor too, so don't build them at the same time.

**Builder:** Sonnet: one listener in a shared hook, one button, and their tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

Closing a window with unsaved text asks first. Notepad's own back arrow doesn't, and neither does leaving the page, so
the text is gone without a word.

- **The arrow at the top left of Notepad**, "Close this file", calls `onBack`
  (`apps/add-ons/notepad/src/components/NoteEditor.tsx:508-511`), which clears the file from the window
  (`Notepad.tsx:85`). Code Editor asks when a tab with changes is closed (`CodeEditor.tsx:528-539`).
- **A reload, a closed tab or Back.** `useUnsavedGuard` in `packages/ui/src/hooks/systemHooks.tsx:29-104` hooks only
  the window's close button. The page's own `beforeunload` listener (`apps/core/src/App.tsx:177-188`) only saves where
  the windows are.

Run on 2026-12-22 in Chromium at phone and desktop size: with "an hour of notes" typed into a new file, the window's
close button asked. The arrow and a reload didn't, and the text was in no storage afterwards.

Notepad, Code Editor, Diff, Paint and Image Viewer use the hook, and so do the editors installed from the marketplace,
which get it from the desktop.

## Decisions

All settled. None is open.

- **Notepad's arrow shows the same dialog as the window's close button:** Save, Don't Save, Cancel. Notepad renders
  the kit's `UnsavedChangesDialog` for it. What the hook takes and returns stays as it is, since installed editors
  call it too.
- **The hook covers the page.** While there are unsaved changes it holds a `beforeunload` listener that calls
  `preventDefault()`, and the browser asks in its own words. With nothing unsaved there is no listener, so the page
  can still go into the browser's back and forward cache.
- **Log off stays as it is.** It closes the windows before it reloads, so no listener is left then. Whether it should
  ask is an open question for the owner, not part of this.
- **A tab that Android ends in the background can't ask.** That isn't part of this either.

## Files you OWN

- `packages/ui/src/hooks/systemHooks.tsx`, `packages/ui/src/hooks/systemHooks.test.tsx`
- `apps/add-ons/notepad/src/Notepad.tsx`, `apps/add-ons/notepad/src/components/NoteEditor.tsx` and their tests

## Files you must NOT touch

- `apps/core/src/App.tsx`, the other editors, `apps/core/src/shared/components/power/sessionActions.ts`

## What to do

1. Write tests for the hook: a `beforeunload` event is cancelled while there are changes, and not before, after saving
   or after unmounting.
2. Write tests for the arrow: with changes it asks, Cancel keeps the text, Save saves and closes, and without changes
   it closes at once.
3. Add both.
4. Try the arrow, a reload and Back in Chromium at 390x844 and 1280x800.

## Acceptance

- With one unsaved letter in Notepad, the arrow and a reload both ask. After Ctrl+S neither does.
- Log off, and a reload with nothing unsaved, ask nothing.
- `npm run check` exits 0. Deploy step: `all`, the owner's.

## Outcome (2026-12-23)

Built in the commit ending `(brief 198)`, ready for deploy.

- **The page asks.** `useUnsavedGuard` holds a `beforeunload` listener only while there are changes, one per editor, so
  a window that closes takes its own away and no other. Installed editors get it from the desktop with no change.
- **The arrow asks.** Notepad shows the kit's `UnsavedChangesDialog`: Save, Don't Save, Cancel. Save leaves the file
  only when the text reached the disk; a failed save, a cancelled "Save as" and a cancelled conflict keep it open.
- **One thing more than the brief.** A read that failed after the file was open ("Reload from disk" with the server
  away) swapped the editor for "Could not open this file", whose Back button dropped the text. The error screen now
  shows only when there is nothing to show.

**Checked in Chromium** at 390x844, as Android, and at 1280x800, against a second backend and Vite in the dev container
with a scratch account: the arrow, a reload and Back ask about one letter; after Ctrl+S neither the arrow nor a reload
does; Log off with unsaved text asks nothing. A real phone was not used.

**Checks:** the new tests failed without the change (2 in the kit, 4 for the arrow, 1 for the failed read).
`npm run check:fast` and the Notepad and hook tests passed. The full gate ran once, after brief 196.

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os all`.
