# Brief 197: A name with a percent sign means that file

**Depends on:** none.

**Builder:** Opus: it changes how every file path is read, and the jail must hold.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

A file whose name holds `%2F` or starts with a backslash can't be reached. Worse, an action on it hits another file:
deleting it deletes a file that was never selected.

`apps/backend/src/modules/files/files.service.ts:215-245` decodes a path a second time, after Express already did, as
soon as that uncovers a separator. `:289` and `:320` then cut leading slashes and backslashes. Run on 2026-12-22, both
with the call File Manager makes:

- Moving a downloaded `docs%2Fplan.txt` to the Trash moved `docs/plan.txt` there. The download stayed.
- Deleting `\notes.md` for good deleted `notes.md`. The other stayed.

Browsers write `%2F` into a download's name when the link had it. The second decode protects nothing. After one decode
`%2e%2e` is a plain name, and the check on the resolved path (`:291-299`) stops every real climb.

Three smaller faults with names, all run the same day:

- A link whose target is gone can't be renamed (404).
- A name of 204 bytes is listed, but saving it answers 500, because the temporary name adds 54 bytes to it.
- An app that renames a folder with an emoji in its name loses the rights to the files inside. `remove` and `move` in
  `apps/backend/src/modules/app-identity/mode-store.service.ts:103-131` compare JavaScript's length of the path with
  SQLite's, and an emoji counts as two in one and as one in the other.

## Decisions

All settled. None is open.

- **`resolveSafe` and `resolveSafeNoFollow` decode nothing.** What Express hands over is the name.
- **Only leading slashes are cut.** A backslash is a letter on Linux.
- **The checks on `..`, on NUL and on links stay as they are.**
- **`restore` in the Trash still decodes the record's `Path=` once.** The Trash format encodes it.
- **`delete` refuses the root itself with 400**, for `/`, `.` and an empty path. The interface never sends it, and
  today the backend would try to remove the whole home (read in the code, not run).
- **Renaming a link acts on the link**, also when its target is gone.
- **The temporary name holds at most the first 40 characters of the file's name** (`:859` and `:892`). `STAGED_NAME`
  in `apps/backend/src/modules/app-data/app-data.paths.ts:105` still matches it.
- **The mode store measures prefixes in SQL**, with `length(?)`, never with a number from JavaScript.
- Specs that change on purpose: `files.service.spec.ts:108-111`, `trash.service.spec.ts:107-115` and the traversal
  case at `git.service.spec.ts:86`. The encoded path is then a plain name inside the home that doesn't exist.

## Files you OWN

- `apps/backend/src/modules/files/files.service.ts` and the specs named above
- `remove` and `move` in `apps/backend/src/modules/app-identity/mode-store.service.ts`, `mode-store.spec.ts`

## Files you must NOT touch

- `apps/backend/src/modules/archive/`, the clients, the marketplace's own path checks

## What to do

1. Search for callers that rely on the second decode. The clients send the path as a query parameter, encoded once.
   Name any other caller in the outcome note.
2. Write specs for list, read, save, rename, copy, trash, restore and delete on `docs%2Fplan.txt`, `100%.txt`,
   `a%20b.txt`, `\notes.md` and `a\b.txt`, each with its neighbour beside it.
3. Remove the decode and add the guard for the root.
4. Write a spec that renames and deletes `🎉 party` with a file in it in the mode store, and repair the two queries.

## Acceptance

- Each action touches the named file and never its neighbour.
- After an app renames `🎉 party`, the rows of the files inside have the new path. After it deletes the folder, none
  is left.
- `../`, an absolute path and a link that leaves the home are refused as today.
- `npm run check` and the backend's `test:e2e` exit 0. Deploy step: `all`, the owner's.
