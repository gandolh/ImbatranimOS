# Brief 235: An archive keeps a backslash in a name

**Depends on:** 234, which changes `archive.service.ts` too.

**Builder:** Opus: it changes which names an archive may bring, and that check must hold.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the review of `da265bbe`. It came from reading the code, and nothing was reproduced. Line numbers are
from that day. Paths are under `apps/backend/src/modules/archive/`.

## Context

Since brief 197 a backslash in a file's name is a letter, as Linux has it. Archives still take it for a slash:

- `a\b.txt.gz` unpacks into a new folder `a`, because the folder is found after every backslash was turned into a slash
  (`archive.service.ts:873`).
- A zip with a file `docs\plan.txt` puts it at `docs/plan.txt` (`entrySegments`, `tar-listing.ts:105-121`).
- A file named `\notes.md` goes into an archive, and that archive can't be unpacked here: a name that starts with a
  backslash counts as an absolute one (113). So does one like `C:notes.txt`.

There is a reason for the second one. Some programs on Windows write zips with backslashes between the folders, against
the format's rules, and such a zip has to come out with its folders.

## Decisions

All settled. None is open.

- **In a tar only `/` separates.** A backslash or `C:` in a name is part of it, also at the start. A name is refused when it
  starts with `/`, has a part `..`, or holds a NUL, as today.
- **In a zip the entry says where it was made** (the upper byte of "version made by"). When that is DOS or Windows (0, 10,
  11 or 14) and the name has no `/` at all, its backslashes are slashes. That is the rule Info-ZIP's `unzip` has had for
  decades. In every other zip a backslash is a letter. The zips made here say Unix (`zip-writer.ts:89`), so they come out
  as they went in.
- **The check runs on the name after that change.** From a zip made on Windows, `C:\x`, `\x` and `..\x` are refused, as
  today.
- **The list and the unpacking use one function,** so a folder in a zip from Windows shows as a folder in Files, and
  choosing one of its files unpacks that file.
- **A single compressed file lands beside itself.** Its folder is the part before the last `/`.

## Files you OWN

- `archive.service.ts` (`listZip`, `extractZip`, `extractLone`, `resolveEntry`), `tar-listing.ts` (`entrySegments`),
  `zip-reader.ts` (where an entry was made)
- `archive.service.spec.ts`, `archive.compressed-file.spec.ts`, `archive.tar-names.spec.ts`, `zip-reader.spec.ts`
- `corpus/log.md`

## Files you must NOT touch

- `zip-writer.ts`, `refuseUnsafeEntries`, `files/`, the caps on size and number

## What to do

1. One failing spec for each of the three points, and one that passes today and has to go on passing: a zip from Windows
   with `docs\plan.txt`, written by hand with 0 in that byte.
2. The two rules, then the single compressed file.
3. Run the whole table of names that climb out against both kinds of zip and against both tar programs.

## Acceptance

- In the running desktop: a folder with `a\b.txt`, `\notes.md`, `C:x.txt` and `docs/plan.txt` is packed as a zip in Files
  and with `tar -czf` in the Terminal. Each unpacks here, and `diff -r` finds no difference.
- `unzip -l` lists the names of that zip as they are.
- `a\b.txt.gz` unpacks to `a\b.txt` in its own folder, and no folder is made.
- A zip from Windows with backslashes shows its folders in Files and unpacks with them. One file chosen from it comes out
  alone.
- Every name that is refused today for climbing out of the folder is refused, apart from the tar names above.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-24)

A backslash in a name goes into an archive and comes out of it. Only in a zip made on Windows does it part the folders,
and only in a name that has no `/`.

"Refused" means the whole archive, before one of its files is written.

| Name | Before | Now, zip from Windows | Now, any other zip and a tar |
|---|---|---|---|
| `docs\plan.txt` | In a zip a file in `docs`, in a tar one file | A file in `docs` | One file |
| `..\x`, `a\..\..\x`, `\x`, `\\server\share\x` | Refused | Refused | One file, inside |
| `C:\x`, `C:x`, `C:/x` | Refused | Refused | Inside; `C:/x` is `x` in a folder `C:` |
| `a/..\..\x`, `..\a/b`, `\a/b`, `a\../b` | Refused | Inside, the backslashes are letters | The same |
| `../x`, `a/../../x`, `/x`, `..`, `a/..` | Refused | Refused | Refused |

- **The fourth row is let through in a zip from Windows too.** The Acceptance frees only the names in a tar, but this
  follows from the decision: in a name with a `/` a backslash is a letter, so no part of it is `..`. Info-ZIP's rule is
  the same.
- **busybox's tar takes `../` and a leading `/` off by itself**, before our check sees the name. So in the image `../x`
  from a tar lands inside as `x`, as it did before. GNU tar shows the name as it is, and there it is refused.
- **Where a zip was made.** The format's note (4.4.2) gives 0 to DOS, 10 to NTFS and 14 to VFAT. There 11 is a
  mainframe, but Info-ZIP writes 11 for NTFS, so it counts as Windows. Every other number reads as Unix. A directory
  that ends inside that field is refused as a corrupt zip.
- **A name of backslashes alone**, from Windows, is still refused. Turned into slashes it would be `/`, which stands for
  the folder itself and is let through.
- **A restore of a backup** follows the tar rule too. Before, a home with a file named `..\up.txt` could be backed up and
  not restored. Now it comes back, tried once with each tar program.

**Tried in the running desktop.** A folder with `a\b.txt`, `\notes.md`, `C:x.txt` and `docs/plan.txt` was packed as a zip
in Files and with `tar -czf` in the Terminal, and both were unpacked in Files: `diff -r` found nothing. `unzip -l` has the
four names as they are, in busybox's and in Info-ZIP's. `a\b.txt.gz` became `a\b.txt` beside itself. A zip with 0 in that
byte showed its folders, gave one chosen file alone, and then all of them. One with `..\climbed.txt`, `C:\drive.txt` and
`\root.txt` was refused, and none of its files landed. That zip was made by a script, not by a program on Windows.

**A test changed on purpose:** `backup.links.spec.ts` had `./a/..\..\climbed.txt` in a tar as a name to refuse. Now it is
one file in `a`, and the spec checks that nothing climbs.

**Checks:** 39 specs were seen to fail first. Each new rule was then broken once, and a spec failed each time; two gaps
found that way have a spec now. `npm run check` and the backend's whole `test:e2e` exit 0.

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os server`.
