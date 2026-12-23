# Brief 200: The editors don't damage text they can't read

**Depends on:** none.

**Builder:** Sonnet: a check when a file is read, and one state in three editors.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

A text file that isn't UTF-8, such as an old Romanian subtitle file, is destroyed when Notepad saves it. Every ș, ț,
ă, â and î turns into the same three bytes, and nothing warns first.

`readFile` in `apps/backend/src/modules/files/files.service.ts:712` decodes every file as UTF-8 and puts a replacement
character where that fails. Notepad then saves its whole text. Code Editor and Diff decode the same way in the browser
(`apps/add-ons/code-editor/src/CodeEditor.tsx:46,243`, `DiffTool.tsx:39`).

Run on 2026-12-22 in a browser: a windows-1250 file starting with the bytes `52 65 fe 65 74 e3` was opened in Notepad,
one letter was typed and Ctrl+S pressed. On disk each of those letters had become `ef bf bd`. The original can't be
worked out from that. Code Editor did the same to such a `.py` file.

Notepad also changes line endings. A `run.bat` with Windows line breaks came back with Unix ones, because a text box
holds only those.

## Decisions

All settled. None is open.

- **A file that isn't valid UTF-8 opens read-only.** The editor shows it with a line above the text: "This file isn't
  UTF-8 text. You can read it here, but saving would damage it." Save, Replace and typing are off. Closing asks
  nothing.
- **The backend says it.** The answer of `GET /api/files/content` gains `utf8: boolean`, from `buffer.isUtf8` on the
  bytes. Notepad reads that. Code Editor and Diff have the bytes and decode with `fatal: true`.
- **Notepad keeps the line endings.** If most line breaks in the file are Windows ones, saving writes all of them that
  way. A new file gets Unix ones.
- **A byte order mark at the start stays.** Code Editor decodes with `ignoreBOM: true` and asks Monaco for the text
  with it.
- **No conversion and no guess at the old encoding here.**

## Files you OWN

- `readFile` in `apps/backend/src/modules/files/files.service.ts` and its spec
- `apps/add-ons/notepad/src/`, `apps/add-ons/code-editor/src/` and their tests

## Files you must NOT touch

- `writeFile` and the upload, the terminal, the kit

## What to do

1. Write tests with the bytes above, with a file of Windows line breaks, with a mixed one, with a byte order mark and
   with plain UTF-8 Romanian text.
2. Add the flag, then the read-only state in each editor.
3. Put the line ending into Notepad's save. The "unsaved" mark compares what the text box holds, so opening a file
   doesn't mark it as changed.

## Acceptance

- The windows-1250 file has the same bytes after opening, trying to type and Ctrl+S, in all three editors.
- `run.bat` differs after a save only in the letter that was typed.
- `npm run check` exits 0. Deploy step: `all`, the owner's.

## Outcome (2026-12-23)

Built in the commit ending `(brief 200)`, ready for deploy.

- **The backend says it.** `GET /api/files/content` carries `utf8`, from the bytes. A backend without the field counts
  as true. `readFile` reads a whole file or refuses it, so no character is ever cut in two.
- **Read-only** in Notepad, Code Editor and Diff, under the brief's line. Save, "Save as", Replace, formatting, task
  ticks, pasted and dropped images are off, so there is never unsaved text and nothing asks on closing. Diff also turns
  read-only when the right side is such a file, since it can save that side.
- **A reload from disk** of a file that has stopped being UTF-8 turns the editor read-only.
- **Line endings.** Notepad's box holds Unix ones and saving writes the file's majority ending. Find and the status bar
  now count in the same text the box holds.
- **Byte order mark.** Code Editor asks Monaco for the text with it. Diff keeps it beside the text, because the diff
  view rewrites a side's content when its prop changes.

**Checked in Chromium** at 1280x800 against a second backend and Vite in the dev container, with a scratch account: the
windows-1250 file kept its bytes in all three editors after typing, paste, undo and Ctrl+S, and closing asked nothing.
`run.bat` differed in the typed letter only. A Python file kept its byte order mark. Drag and drop onto an editor and a
phone were not tried.

**Checks:** 1 new backend test, 7 in Notepad and 7 in Code Editor and Diff failed before the change.

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os all`.
