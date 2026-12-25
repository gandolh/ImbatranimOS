# Brief 250: Files' preview and the Media Player's subtitles read old text files

**Depends on:** none. Not beside brief 224, which works in the Media Player.

**Builder:** Sonnet: one known pattern in two readers, with tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Old Romanian subtitles play with a replacement sign in the place of every ș, ț and ă. The preview in Files shows such
a text file the same way. Notepad and the Code Editor read these files right since brief 229.

Both ask `/files/content`, where the server has already turned the bytes into UTF-8: `readContent` in
`apps/add-ons/file-manager/src/api/filesApi.ts:9-18`, and
`apps/add-ons/media-player/src/components/TrackStage.tsx:194-198`. The answer says `utf8: false` for such a file, and
neither looks at it. Read in the code, not run.

## Decisions

All settled. None is open.

- **Both do what Notepad does** (`apps/add-ons/notepad/src/api/notepadApi.ts:29-39`): ask as today, and only when
  `utf8` is false read the bytes with `system.fs.read` and decode them with the kit's `decodeFileText`. The server's
  limit of 5 MB for a text goes on holding, because its answer comes first.
- **No other encoding is guessed.** Brief 229 settled windows-1250 for a file that isn't UTF-8 and has no NUL byte.
  One with a NUL byte shows as today.
- **The few lines are written in both places.** A new function in the kit would raise the kit's version for two
  callers.
- **If the second read fails, the text of the first one is shown,** as today. A preview with a few wrong letters is
  better than none.
- **Stored data stays as it is:** both only read.

## Files you OWN

- `apps/add-ons/file-manager/src/api/filesApi.ts`, `apps/add-ons/file-manager/src/queries/filesQueries.ts`,
  `apps/add-ons/file-manager/src/FileManager.tsx` (the one call of `readContent`, `:431`), and
  `apps/add-ons/file-manager/src/FileManager.test.tsx`
- `apps/add-ons/media-player/src/components/TrackStage.tsx`, with the reading in a small file of its own under
  `apps/add-ons/media-player/src/lib/` and a test

## Files you must NOT touch

- `packages/ui/`, the backend, `apps/add-ons/media-player/src/lib/subtitles.ts`, the look of either app

## What to do

1. Failing tests: a windows-1250 text of one line with ş, ţ and ă, in the preview and as an `.srt` with one cue.
2. The two readers. Check that a UTF-8 file still costs one request.

## Acceptance

- In the running desktop, an invented `.srt` made with `iconv -t windows-1250` shows its Romanian letters under a
  video, and Files previews it with the same letters. Two captures are looked at.
- A UTF-8 `.srt` with the same words looks the same, and the network list shows one request for it.
- `cmp` finds both files unchanged after they were shown.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-25)

Built as written, 1.774.0. Old Romanian subtitles play with their letters, and Files previews an old text file with them.
Ready for deploy (`server`).

- **Where things are.** `readContent` in `filesApi.ts` takes the system's `http` and `fs`, asks as before, and reads the
  bytes only when the answer says `utf8: false`. `lib/readSubtitles.ts` in the Media Player does the same for
  `TrackStage.tsx`. An answer that says nothing about `utf8` is taken as UTF-8, as in Notepad.
- **Tests first:** the old text failed in both apps, in the preview and as an `.srt` with one cue. The UTF-8 file and the
  text shown when the second read fails passed already. Each rule was then broken once and seen by a test: the bytes
  never read, always read, read for a server that doesn't say, and a failed second read that ends the whole.
- **By hand in the running desktop,** on a throwaway home with an invented video: the `.srt` from `iconv -t WINDOWS-1250`
  showed replacement signs under the video before, and shows the same line as its UTF-8 twin now. The UTF-8 file costs one
  request, the old one two. All files kept their checksums.

**One line of the acceptance can't hold: Files has no text preview for an `.srt`.** It shows a card with the name and the
size, for a UTF-8 file too, because `fileKind.ts` doesn't list the ending. That is what a person sees, and the brief leaves
the look alone, so it stays and is [a todo](../../todos/files-previews-no-subtitles.md). The preview was tried with a `.txt`
of the same bytes.

The full `npm run check` ran once, after the last of briefs 245, 244, 250 and 251.
