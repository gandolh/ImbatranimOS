# Brief 233: What you type while a file loads or saves stays

**Depends on:** none. Brief 229 comes after this one and changes the same two files.

**Builder:** Sonnet: two small checks after a wait.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the review of `da265bbe`. Both came from reading the code, and neither was reproduced. Line numbers
are from that day.

## Context

- **Diff.** Choosing another right file asks about unsaved text when you press the button
  (`apps/add-ons/code-editor/src/DiffTool.tsx:151-168`). Then the file is read, and what is typed during the read goes
  without a question (`loadSide`, 71-107). When two files are chosen quickly, the one whose read ends last is shown, and
  that may be the first one.
- **Notepad.** The first save of a new note asks for a place and then writes. If you leave the note meanwhile with "Don't
  Save" and open another file in that window, the end of the save brings the new note back
  (`apps/add-ons/notepad/src/components/NoteEditor.tsx:158`), and what you typed in the other file is gone.

## Decisions

All settled. None is open.

- **Diff numbers a read before it begins, for each side by itself.** A read that ends when a later one has begun is
  dropped without a word. Its failure too. "Loading files…" stays until the last one has ended.
- **If the right side has unsaved text when the read ends, it asks again,** with the same question and words as at the
  button. "Cancel" keeps the old file and its text. The answer is taken from the editor itself, because the state in the
  function is from before the read. After the answer the number is compared once more.
- **Notepad moves the window to the saved note only if the window still shows the document that was saved.** The document in
  the store is the same object until another one replaces it, so comparing the two is enough. The file stays written: it
  was on its way when you left.

## Files you OWN

- `apps/add-ons/code-editor/src/DiffTool.tsx`, `DiffTool.test.tsx`
- `apps/add-ons/notepad/src/components/NoteEditor.tsx` (`save`), `NoteEditor.test.tsx`

## Files you must NOT touch

- `CodeEditor.tsx`, `notepadStore.ts`, `packages/ui/`

## What to do

1. One failing test for each: text typed while the right file is read, two reads that end in the wrong order, a note that
   is left during its first save. One that can't be made to fail is dropped, and the outcome note says so.
2. The two repairs.

## Acceptance

- With a read that is held back: text typed meanwhile is still there after "Cancel", and the file on disk is unchanged.
  "Discard" shows the new file.
- Two files chosen one after the other, with the first read ending last: the second is shown.
- In the running desktop, with the network slowed in the browser's tools: save a new note, leave it with "Don't Save",
  open another file and type. The other file stays, with its text, and the new note is on the disk.
- All tests that are in the two files today pass unchanged.
- `npm run check` exits 0. Deploy step: `all`, the owner's.

## Outcome (2026-12-24)

Both faults were made to happen in a test first, then repaired.

- **Diff asks again** when the right side has unsaved text as a read ends, with the question from the button. "Cancel"
  keeps the old file and its text. A read that a later one has passed is dropped, and so is its failure.
- **Text already given up is not asked about twice.** Read literally, "unsaved text when the read ends" would ask a second
  time about the text "Discard" was just answered for, so the question comes only when the text differs from that.
- **A file with mixed line breaks** reads as changed to the editor as soon as it is in it. The text the editor starts with
  is now what counts as saved, so no question comes for breaks nobody typed.
- **Notepad moves the window to the saved note only when it still shows that note.** The file is written either way.
- The second comparison of the read's number, after the answer, is reached when a file is chosen in a dialog that was
  open while the question came up. A test does that.

**Tried in the running desktop**, with the save's request held back: a new note was saved, left with "Don't Save", another
file was opened and typed into. After the save ended the window still showed that file with its text, and the new note was
on the disk. Diff was not walked there; its cases are in `DiffTool.test.tsx`.

The full check and the end-to-end tests run once, after brief 229. Deploy step: `all`, the owner's.
