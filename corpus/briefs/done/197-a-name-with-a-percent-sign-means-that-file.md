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

## Outcome (2026-12-23)

Built in the commit ending `(brief 197)`, ready for deploy.

**Every way a path gets to `resolveSafe` or `resolveSafeNoFollow`.** Each was decoded once more in there, when that
uncovered a separator, a `..` or a NUL that the path didn't have. Now none is. "Decoded" counts what is left.

| Way in | How the path travels | Decoded |
| --- | --- | --- |
| Files: list, stat, size, search in a folder, content, download, delete, to the Trash | Query, encoded once | Once, by Express |
| Files: save, new folder, move, copy | JSON, as it is | Never |
| Upload, a drop from the computer included | The `path` field of the form, as it is; the part's file name only when there is no `path` | Never |
| Trash: the record's `Path=` | Encoded once in the file | Once, by the restore |
| Archives: list | Query, encoded once | Once, by Express |
| Archives: make, extract, and the names inside an archive | JSON, or the archive's own bytes | Never |
| Git: the repository's folder | Query or JSON | Once in a query, by Express |
| Terminal: the folder it starts in | WebSocket query, encoded once | Once, by `URLSearchParams` |
| Recent files, and Git GUI's folders | JSON; the database keeps the path as it was sent | Never |
| What a window was given | JSON; kept in memory | Never |
| Backup, set-aside data, the Trash's own folder | Fixed names, none from a caller | Never |

An app from the Marketplace makes the same calls. Pictures and previews load the download. Three ways don't pass here and
have their own checks: a file for a Linux app, `system.data` and a Marketplace app's own files.

- **No caller encodes twice.** One place leaned on the second decode: a picture in a Markdown file in the home's top
  folder, linked as `assets%2Fa.png`. It now names a file with that name. A link with a slash works as before.
- **`100%.txt`** worked before: the second decode failed on it and the name was kept. It still does.
- **Links.** A rename acts on the link when its target is a folder, is outside the home or is gone. A rename onto a link
  whose target is gone is refused; it used to replace the link.
- **A backslash in a Trash id** is a letter now, or `\notes.md` could go to the Trash and not come back.
- **`STAGED_NAME`** also matches a name with a line break.
- **A download** of a name with a letter outside Latin-1 (`Rețetă.txt`) answered 500, because the header can't hold it.
  The plain name in the header is ASCII now, and `filename*` has the real one.
- **A refusal to an app** names the path as the app gave it, leading backslash included (`file-access.ts`).
- **The archive module** takes a name that starts with a backslash for an absolute path: such a file goes into an archive,
  and that archive can't be extracted here. It is outside this brief.

**Checks:** the names spec makes the desktop's calls through the real routes, for six names and two folders, each beside
its neighbour; 24 of its 46 cases failed before the change. The table of climbing paths runs against the two resolvers,
which every action goes through. It was not run once per action. The three names were tried in the running desktop.

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os all`.
