# Brief 185: A file named with a dash can be compressed

**Depends on:** none.

**Builder:** Sonnet: one argument.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

A file may be called `-notes.txt`, and the backend can put it into a `.tar.gz` like any other. No screen asks for one
today: Files always makes a zip (`apps/add-ons/file-manager/src/FileManager.tsx:643`), so this is about the route only.

`apps/backend/src/modules/archive/archive.service.ts:1218` gives the names to `tar` right after its options, so a name
that starts with a dash is read as one. Run on 2026-12-22 with GNU tar: exit 2 without `--` and a good archive with
it. Some option names make GNU tar run a command, so a downloaded file with such a name would be more than a failure.
Extracting already passes `--` (`:696`).

## Decisions

All settled. None is open.

- **`"--"` before the names.** Names inside the archive don't change.
- **Every other program that gets a file name from a person is checked** in this module for the same gap.

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts` and its spec

## Files you must NOT touch

- The extraction

## What to do

1. Test with `-notes.txt` and `--checkpoint=1`, on GNU tar and on the image's busybox tar.
2. Add the argument.

## Acceptance

- Both files are in the archive under their own names, and extracting gives them back.
- `npm run check` exits 0. Deploy step: the owner's.

## Outcome (2026-12-23)

Built in the commit ending `(brief 185)`, ready for deploy.

- **`--` before the names** when a `.tar.gz` is made. GNU tar also reads backslashes in a name as escapes, so a file
  called `a\nb` could not be found; it now gets `--no-unquote` through `TAR_OPTIONS`, which busybox does not read.

The programs the archive module runs, and what each does with a leading dash:

| Program | Names it gets | Leading dash |
| --- | --- | --- |
| `tar -czf` (create) | the chosen files, relative to the home | was read as an option; now after `--` |
| `tar -t`, `-tv` (two listings, and the count after create) | the archive's path only, absolute | cannot start with a dash |
| `tar -x` | the archive and staging paths, absolute; chosen members | members already after `--` |
| `xzcat`, `bzcat` | none: the file is the child's standard input | no name to read |

A name starting with `@` is an ordinary name to both tars. A name with a line break is archived and extracted by both,
but busybox's listing prints it on two lines, so the answer of a compression counts it twice. The extraction had no gap
to report.

**Checks:** the new spec failed before the change and passes with GNU tar 1.35 and busybox 1.37.0 as the `tar` in
`PATH`.

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os all`.
