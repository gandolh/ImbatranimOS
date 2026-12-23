# Brief 229: Old text files can be edited

**Depends on:** 233, which changes `NoteEditor.tsx` and `DiffTool.tsx` too.

**Builder:** Sonnet: one table in the kit, used in three editors, and one repair in Notepad.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the owner's answer of that day: yes, after brief 200, which is built. The second point was found in
the same file. Line numbers are from that day.

## Context

**Subtitles and notes from old Windows programs open, and can't be changed.** Brief 200 made them read-only, because
saving their text as UTF-8 would have damaged them. Notepad, the Code Editor and the Diff tool show "This file isn't UTF-8
text. You can read it here, but saving would damage it." (`apps/add-ons/notepad/src/components/NoteEditor.tsx:695-701`,
`apps/add-ons/code-editor/src/components/NotUtf8Line.tsx`), and Romanian letters show as a replacement sign.

**A picture goes beside the place where the note was.** Notepad takes the note's folder when the picker opens
(`docDir`, `NoteEditor.tsx:284`, used in 331-448). If the first save of a new note ends meanwhile, the note stands
somewhere else, the picture goes to the old folder and the link is wrong.

## Decisions

All settled. None is open.

- **A file that isn't UTF-8 and has no NUL byte is read as windows-1250,** the old encoding of Romanian Windows. Measured
  on 2026-12-23: the browser's decoder gives 256 different characters for the 256 bytes, so every byte goes there and
  back unchanged, whatever encoding the file really has. No other encoding is guessed.
- **It is saved in windows-1250 again.** The player that needs the old file expects it.
- **ș and ț are written as ş and ţ,** the letters that windows-1250 has. The editor shows the same after the save.
- **A character that the encoding doesn't have turns the file into UTF-8 with that save.** The toast says: Saved as
  UTF-8: this file's old encoding has no “€”. It names the first such character.
- **"Save as" writes UTF-8.**
- **A file with a NUL byte stays read-only,** with today's line. It is a program's file or UTF-16.
- **One file in the kit has both directions,** `packages/ui/src/lib/textEncoding.ts`: bytes to text and encoding, and
  back. The table for writing is made from the decoder. The Code Editor's `lib/decodeText.ts` goes.
- **Notepad reads and saves such a file as bytes,** with `system.fs.readWithVersion` and `system.fs.upload` and its
  `expected` (`packages/ui/src/system.ts:89-109`). The backend doesn't change.
- **The note's place is read again after a picker has answered, and once more when the link is written.** If the note is
  under another root by then, today's message stands: "Save it in the same place as the document. A link can’t reach
  another root."

## Files you OWN

- `packages/ui/src/lib/textEncoding.ts` (new) with its test, `packages/ui/src/index.ts`, and
  `apps/core/src/modules/marketplace/sharedKit.ts`, whose test wants every export of the kit
- `apps/add-ons/notepad/src/api/notepadApi.ts`, `types.ts`, `queries/notepadQueries.ts`, `components/NoteEditor.tsx`
- `apps/add-ons/code-editor/src/CodeEditor.tsx`, `DiffTool.tsx`, `lib/decodeText.ts`
- Their tests, and one sentence in `corpus/wiki/status.md`

## Files you must NOT touch

- `apps/backend/`, `NotUtf8Line.tsx`

## What to do

1. The table and its test: all 256 bytes there and back, ș and ț, a character that is missing.
2. Notepad, then the Code Editor (`writeTab` and the reload in 344-369), then the right side of Diff.
3. The tests of a read-only file keep their words and get a file with a NUL byte.
4. The picture: a test that saves a new note while the picker is open.

## Acceptance

- `printf 'Ma\xba\xe2n\xe3 \xfei c\xe2ine\n' > old.srt` in the Terminal. Each of the three editors shows "Maşână ţi
  câine". Add a word, save, and `xxd old.srt` shows the old bytes unchanged and the new ones in the same encoding.
- Add "日" and save: the toast is there, and `iconv -f utf-8 old.srt` reads the file.
- A `.png` renamed to `.txt` is read-only under today's line.
- A picture that is chosen while the first save runs is in `assets/` beside the note, and the preview shows it.
- `npm run check` exits 0. Deploy step: `all`, the owner's.

## Outcome (2026-12-24)

A file that isn't UTF-8 and has no NUL byte is read as windows-1250 and saved as windows-1250, in the three editors. One
file in the kit holds both directions, `packages/ui/src/lib/textEncoding.ts`.

| The file | Opens | A save |
|---|---|---|
| UTF-8, with or without a byte order mark | as before | UTF-8, as before |
| Not UTF-8, no NUL byte (windows-1250, and whatever else it may really be) | editable, read as windows-1250 | windows-1250; ș and ț as ş and ţ |
| The same, with a character windows-1250 lacks typed in | | UTF-8 from then on, and the toast names the first such character |
| Not UTF-8, with a NUL byte | read-only, today's line | none |

- **An old file that nobody changed is not written.** In the Code Editor and in Diff, Ctrl+S on such a file does nothing:
  Monaco evens out mixed line breaks, and writing it back would change bytes.
- **A changed file with mixed line breaks** gets the break most of its lines have, as a UTF-8 file does already. That is
  the one case where a save changes a byte nobody touched.
- **Diff refuses a file with a NUL in its first 8 KB as binary**, as before, so its read-only line is for a NUL further in.
- **A picture's place is read again** after the picker answers and when the link is written. In the desktop this can't
  happen today: a new note is `untitled.txt`, which takes no picture until its first save. The test uses a new `.md` note.

**Tried in the running desktop**, on files made with `printf` in the container: Notepad, the Code Editor and Diff showed
"Maşână ţi câine", and after a word was added `xxd` showed the old bytes unchanged and the new ones in windows-1250. In
Notepad, adding "日" gave the toast and `iconv -f utf-8` read the file. A PNG named `.txt` was read-only in Notepad. The
"日" case was not walked in the other two, and the picture case not at all.

**Checks.** `npm run check` exits 0 with both briefs in. Two earlier runs failed on one known flaky test under load
(`WindowsButton.test.tsx`, which passes alone). The backend's end-to-end suite passes (231 tests). No image was built.

Deploy step: `all`, the owner's.
