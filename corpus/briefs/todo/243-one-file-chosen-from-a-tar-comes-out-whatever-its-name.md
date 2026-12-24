# Brief 243: One file chosen from a tar comes out alone, whatever its name is

**Depends on:** none.

**Builder:** Opus: today a chosen name can bring other files along, over existing ones.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Choosing one file from a tar in Files fails when its name has a backslash or a bracket. With a star or a question mark
it is worse: other files come out too, and replace files of the same name in the folder.

The image's `tar` is busybox. It takes each chosen name as a pattern, and `stageTarExtraction` passes the names as
they are (`apps/backend/src/modules/archive/archive.service.ts:713-724`). Run with a local busybox 1.30 on invented
archives:

- `a\b.txt` and `n[1].txt` end with "not found in archive" and exit 1. For `n[1].txt` it unpacks `n1.txt` instead. The
  same holds for a file in a folder `d[1]`.
- **No spelling helps.** With the special letters escaped the right file comes out, but busybox still ends with exit
  1, because its last check compares the other way round.
- `p*.txt` exits 0 and also unpacks `photo.txt` and `plain.txt`. `mergeTree` (`:816-851`) then puts them over the
  files with those names in the folder. So a person can lose a newer `photo.txt` by choosing one other file.

GNU tar, which a developer's machine has, does all of these right. The first two were seen by the builder of brief 235
in the running desktop.

## Decisions

All settled. None is open.

- **When a chosen name has one of `\`, `*`, `?` or `[`, the whole archive is unpacked into the staging folder and only
  the chosen entries are kept.** It is the one way that works with both programs. Every other choice goes on as today,
  so an ordinary file from a large archive costs what it did.
- **The chosen entries move into a second, empty staging folder, and the first one goes before the check of the
  tree.** So an entry that nobody chose can't refuse the unpacking or count for its size, and a file with a second
  name counts right.
- **A chosen folder brings what is below it,** as `tar` does and as Files sends it (`entryNamesFor` in
  `apps/add-ons/file-manager/src/lib/archiveView.ts`).
- **The size cap is checked before such an unpacking starts,** from the sizes in the listing, with the sentence of
  today ("Archive uncompresses past the size cap", `:756`). Without that, one small file could write a huge archive to
  the disk first.
- **The names are safe to use as paths,** because `refuseUnsafeEntries` ran over the whole listing before (`:699`).
- **Stored data stays as it is.** Only the chosen entries reach the folder. A file there that wasn't chosen is never
  touched.

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts` (`stageTarExtraction`)
- `apps/backend/src/modules/archive/archive.tar-names.spec.ts`

## Files you must NOT touch

- `apps/backend/src/modules/backup/`: a restore chooses no entries, and its way stays as it is
- `apps/backend/src/modules/archive/tar-listing.ts`, `apps/add-ons/file-manager/`

## What to do

1. Write the failing tests with both programs, as the spec's `PROGRAMS` does: `a\b.txt`, `n[1].txt` beside `n1.txt`, a
   folder `d[1]` with two files, `p*.txt` beside `photo.txt` and `plain.txt`, `q?.txt` beside `qa.txt`. The folder
   already has a `photo.txt` of its own with other words.
2. Run them in the dev container too: its busybox is newer than the one above. If a case behaves in another way there,
   write it in the outcome.
3. The second staging folder and the size check.

## Acceptance

- With each program, every case gives the chosen entry and nothing else, and the folder's own `photo.txt` is byte for
  byte as before.
- A choice of ordinary names still passes them to `tar`, and an archive over the cap still gives one ordinary small
  file.
- In the running desktop: a tar made with `tar -czf` in the Terminal with `n[1].txt` and `n1.txt`, opened in Files,
  gives `n[1].txt` alone.
- No staging folder is left in any case, a refused one included.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
