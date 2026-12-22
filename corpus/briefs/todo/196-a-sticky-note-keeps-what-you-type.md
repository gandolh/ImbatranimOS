# Brief 196: A sticky note keeps what you type

**Depends on:** none.

**Builder:** Sonnet: one hook that two components share, with its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

A sticky note can lose text you just typed, in three everyday ways.

All three were run on 2026-12-22 in a browser against a running copy:

- **The note is on the desktop and open in the Sticky Notes window**, which is where "To desktop" leaves it. ", bread,
  eggs" typed on the desktop note was saved. The window still showed "milk", and typing ", tea" there saved "milk,
  tea". The first addition was gone.
- **One save fails**, for example while the server restarts. The note jumps back to its old text and the typed
  paragraph is gone. Only a notice says "The change was not saved."
- **The tab is closed or reloaded within 0.8 seconds of the last letter.** That last piece is never sent.

`apps/add-ons/sticky-notes/src/StickyNotes.tsx:34-38` takes the note's text only when another note opens.
`queries/stickyNotesQueries.ts:42-45` puts the old list back when a save fails, and `DesktopNote.tsx:29-33` copies
that into the text box. Both components wait 800 ms with a timer and send only when they close, not when the page
does.

## Decisions

All settled. None is open.

- **One hook, `useNoteText`, for both components.** It holds the text, the timer and what isn't saved yet.
- **Text that isn't saved is never replaced** by an answer, a refresh or a failed save.
- **Without unsaved text, the box shows what the list holds.** So the window follows the desktop note, and the other
  way round.
- **A failed save of the text is tried again** after 2, 4, 8 and then every 15 seconds, and at the next letter. Until
  it works, the note shows "Not saved yet" in place of "Saved". The notice appears once, not at every try.
- **When the page hides or closes, unsaved text goes at once** with `fetch` and `keepalive: true`, as
  `flushPrefsKeepalive` in `apps/core/src/lib/prefs.ts:225-239` does for the settings.
- **A place, a size, a colour or a delete that fails goes back**, as today.
- Two devices typing in one note at the same time stay last write wins.

## Files you OWN

- `apps/add-ons/sticky-notes/src/`

## Files you must NOT touch

- The backend's sticky notes module, the kit, `apps/core/`

## What to do

1. Write tests for the three cases with a fake `system.http`: two editors of one note, a save that answers 502 once, a
   hidden page with text waiting.
2. Write the hook and use it in `DesktopNote` and `NoteEditor`.

## Acceptance

- After the first case the note is "milk, bread, eggs, tea" in both places and on the server.
- After a save that fails once, the paragraph is still in the box and reaches the server by itself.
- A tab closed 0.3 seconds after the last letter has saved it.
- `npm run check` exits 0. Deploy step: `all`, the owner's.
