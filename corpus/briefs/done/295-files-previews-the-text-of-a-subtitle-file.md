# Brief 295: Files previews the text of a subtitle file

**Depends on:** none.

**Builder:** Sonnet: two words in a list and a test.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

In Files, the preview pane shows the text of a text file. A subtitle file is plain text too, but the pane shows only a
card with its name, size and date. The owner said on 2026-12-27 that it should show the text.

The list of text files (`apps/add-ons/file-manager/src/lib/fileKind.ts:3`) has no `srt` and no `vtt`, so
`getPreviewKind` answers "other". That function is used by the preview pane alone
(`apps/add-ons/file-manager/src/components/PreviewPane.tsx`). An old file in another encoding is read right since
brief 250, because the pane reads every text file the same way. Read in the code, not run.

## Decisions

All settled. None is open.

- **`srt` and `vtt` join the list of text files.** No other type does: these two are what the owner was asked about.
- **The pane stays as it is:** the same look, the same limit of 1 MB with its "Too large to preview", the same reading
  of old encodings.
- **What opens on a double click doesn't change,** and neither does the file's icon.
- **Stored data isn't touched.** The preview only reads.

## Files you OWN

- `apps/add-ons/file-manager/src/lib/fileKind.ts`, `apps/add-ons/file-manager/src/FileManager.test.tsx`

## Files you must NOT touch

- `apps/add-ons/file-manager/src/components/PreviewPane.tsx`, `apps/add-ons/media-player/`

## What to do

1. Add a case to "File Manager previewing a text file" in `FileManager.test.tsx` for an `.srt`, a `.vtt` and an
   upper-case `.SRT`, and see it fail.
2. Add the two types.

## Acceptance

- The three cases pass, and failed before.
- In the dev container, an invented `.srt` in windows-1250 with "Şedinţă" in it shows that word in the pane, and an
  invented `.vtt` shows its text. Look at a capture of each, light and dark.
- A file of a type the pane doesn't know still shows its card.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`). `srt` and `vtt` are in the list of text files in `apps/add-ons/file-manager/src/lib/fileKind.ts`, which only the
preview pane reads. The three cases (`.srt`, `.vtt` and `.SRT`) failed before. The list has one type a line now, because Prettier breaks it at that
length.

A subtitle file over 1 MB shows the same card as before with "Too large to preview" on it, as every text file does.

The windows-1250 file and the captures in light and dark are in [the log](../../log.md), in the entry about the walk of briefs 295 to 333. The full
`npm run check` runs once, on the merged main.
