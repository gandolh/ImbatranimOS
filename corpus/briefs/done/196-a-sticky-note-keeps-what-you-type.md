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

## Outcome (2026-12-23)

Built in the commit ending `(brief 196)`, ready for deploy.

- **One draft per note, shared.** `useNoteText` keeps the draft outside React, so the desktop note and the window show
  the same unsaved text and there is one writer. At most one save of a note is under way; what was typed meanwhile
  goes after the answer.
- **Retries** after 2, 4, 8 and then every 15 seconds, and 800 ms after the next letter. "Not saved yet" shows in the
  window's bar and under a desktop note's text. Saves go through the desktop layer's handle, because a closed window's
  stops working two seconds later.
- **Leaving the page** sends each unsaved note with `keepalive`, whose bodies are limited to 64 KiB in all. A note the
  server accepts (10,000 characters) fits on its own. When the browser refuses a request, the same text goes as an
  ordinary one, which arrives only if the page lives on. A longer note is refused by the server, as before: it stays in
  the box as "Not saved yet".
- **A delete** holds the note's saving until it is answered. A save that gets 404 is not tried again.
- **A colour, place or delete that fails** now takes back only itself. It used to put the whole list back, which would
  have undone text saved since.

**Checked in Chromium** at 390x844, as Android, and at 1280x800, against a second backend and Vite in the dev container:
the three cases of the brief (a 502 was injected in the browser). A real phone was not used.

The add-on's `package.json` now lists what its component tests need (`jsdom`, `react-dom`, `@types/react-dom`,
`vitest`), as Notepad's does.

**Checks:** of the 22 new tests, 15 failed on the old code. `npm run check:fast` and the Sticky Notes tests passed, and
so did the full gate, run after this brief (its second run: the first stopped on the two undeclared test packages).

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os all`.
