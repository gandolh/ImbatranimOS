# Brief 284: The Trash deletes and gives back a read-only folder

**Depends on:** 274. Not beside another brief that changes the restore or the archive module: they share the
functions this one moves.

**Builder:** Opus: what lies in the Trash may be a person's only copy, and a delete there can't be taken back.

**Before you start:** run `brief-board guide`.

Filed 2026-12-26 from the todo
[The Trash keeps a read-only folder for good](../../todos/the-trash-keeps-a-read-only-folder-for-good.md), which the
builder of brief 274 wrote after a trial over HTTP. Stored data stays as it is, and nothing a person sees changes but
that these actions work. Line numbers are from that day.

## Context

A folder at mode 0555 with a file in it, lying in the Trash, can't leave it. Empty Trash answers 500 and stops there,
so everything after that folder in the list stays too. Deleting that one item answers 500. Restoring it answers 500 as
well.

`remove` and `empty` in `apps/backend/src/modules/files/trash.service.ts` delete with `fs.rm` (`:323`, `:349`), which
stops at a folder that its owner can't write into. `restore` moves with `rename` in `place` (`:308`), and Linux moves
no read-only folder into another folder for a user who isn't root.

Such a folder gets into the Trash in two ways. Since brief 274 a restore puts it there when the backup has a file in
its place. And a folder that a person deletes in Files may have a read-only one inside it, as a project with Go's
module cache has. The second way is read in the code and not tried. Nothing is lost either way, and a person who knows
the Terminal can make the folder writable.

The archive module has what is needed. `removeUnpacked` opens such folders and deletes again, `openFolder` returns the
mode a folder had, and `giveMode` gives it back without following a link
(`apps/backend/src/modules/archive/archive.service.ts`). `takeOut` in
`apps/backend/src/modules/backup/backup.service.ts` moves one thing that way.

## Decisions

All settled. None is open.

- **The four functions move to a file of plain functions,** which imports no service: `openFolder`, `openTree`,
  `removeUnpacked` and `giveMode`. The archive module imports the Files service, so the Trash can't import from it
  without a circle. Put the file where `npm run check:conventions` and the dependency check allow both modules to read
  it. The archive and backup modules import from there, and their behaviour and tests stay as they are.
- **`remove` and `empty` delete with `removeUnpacked`.** A folder is opened only after `fs.rm` refused it.
- **`empty` goes on after an item that can't be deleted.** It deletes the rest, and then fails with the first error
  as it does today. The item and its record stay, so the Trash still lists it.
- **`restore` moves as `takeOut` does.** Only after the move was refused, the folder is opened, moved, and given its
  mode back at its new place. So a folder that was read-only is read-only again where it came from, with everything
  in it.
- **Deleting a folder in Files that is read-only itself comes first as a question.** `moveIn` moves with `rename`
  (`:186`). Show over HTTP what Files answers today for a folder at 0555 with a file in it. If it fails, `moveIn`
  moves the same way and the folder keeps its mode in the Trash. If it works today, write down why and leave it.
- **No link is followed,** in a delete or a move. A link in the Trash that points at a read-only folder outside it
  goes as a link, and that folder stays untouched. Hold it with a test.
- **A record is deleted only after its file is gone,** as today. A delete that fails half way leaves the item listed.
- **Stored data stays as it is:** no file of a Trash record changes, and a folder that leaves the Trash has the mode
  it came with.
- **Nothing on the screen changes.** The words of the errors stay. No drawing is needed.

## Files you OWN

- `apps/backend/src/modules/files/trash.service.ts`, `apps/backend/src/modules/files/trash.service.spec.ts` and a
  new spec beside them for read-only folders
- The new file of plain functions and its spec
- `apps/backend/src/modules/archive/archive.service.ts` and `apps/backend/src/modules/backup/backup.service.ts`, only
  for where they import these functions from, and `takeOut` if the Trash and the restore can share it
- `corpus/todos/the-trash-keeps-a-read-only-folder-for-good.md`, `corpus/wiki/status.md`, `docs/` where it speaks of
  the Trash

## Files you must NOT touch

- `apps/frontend/`, `apps/backend/src/modules/files/trash.controller.ts`, the words of any error
- `.claude/skills/verify-restore/model.json` but through its script, if the check names a file of yours

## What to do

1. Show the faults over HTTP on a throwaway home: Empty Trash, delete for good and restore, each with a folder at
   0555 that has a file. Then the delete in Files of such a folder. Save the answers.
2. Failing tests, as an ordinary user: the three actions with a folder at 0555, one at 0000, a read-only folder
   inside a writable one, a link to a read-only folder outside the Trash, and Empty Trash with a second item after
   the one that fails. Each test gives the write bit back in its own clean-up.
3. Move the functions, with the archive's and the restore's specs unchanged and passing.
4. The code, then break each new rule once and see a test fail.
5. The same walk as in step 1, with a listing of names, modes, sizes and checksums before the delete in Files and
   after the restore from the Trash.

## Acceptance

- Over HTTP in the dev container, on a throwaway home: Empty Trash and delete for good answer as they do for any
  folder, and the folder is gone with its record.
- Restore from the Trash puts the folder at its old place at mode 0555, and the listing is the same as before it was
  deleted.
- A home restored from a backup that sent a read-only folder to the Trash, as in brief 274, can empty its Trash.
- With an item that still can't be deleted, the items after it are gone and that one is still listed.
- The specs of the archive and backup folders pass unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- None. A rare fault, repaired so that stored data stays and nothing on the screen changes (the owner's rule of
  2026-12-24 for such faults).

## Outcome (2026-12-26)

Built as written, 1.809.0. A read-only folder can be deleted in Files, taken out of the Trash and deleted for good, and Empty Trash goes
on after an item that can't be deleted. Ready for deploy (`server`).

- **Files' delete was refused too.** A folder at 0555 with a file in it answered 500, "Internal server error", and stayed where it
  was. So `moveIn` moves the same way as a restore from the Trash now, and the folder is at 0555 in the Trash.
- **Where things are.** `openFolder`, `openTree`, `removeUnpacked` and `giveMode` are in `apps/backend/src/modules/files/closed-folder.ts`,
  which imports no service. `move` in `trash.service.ts` serves a delete in Files and a restore. After the move of the functions
  alone, the 646 tests of the archive and backup folders passed unchanged.
- **`takeOut` stays in the restore.** It also opens the folder around, which the Trash never needs.
- **One change in a moved function.** `openTree` stops at a link, and a test holds it. The archive and the restore only give
  it folders that they made.
- **A mode that can't be given back** goes to the server's log. The folder has moved by then, so the restore counts as done.
- **Tests first.** `trash.read-only-folders.spec.ts` (17 cases, 11 red before) and `closed-folder.spec.ts` (4 cases, 1 red). The others
  hold what was right already: links go as links, and what can't be moved or deleted stays with its mode and its record.
- **Each rule broken once, and seen by a test** (18): either delete stopping at a closed folder, emptying that ends at a refusal,
  hides it or tells the last one, the record gone before the file or of a refused item, a restore or a delete in Files moving
  the old way, a folder left open at its new or its old place, the mode given at the old place, a refused mode that fails the
  restore, a link followed in four ways, and the fourth digit lost.
- **Over HTTP in the dev container,** a real backend on throwaway homes:

  | What | Before | After |
  | --- | --- | --- |
  | Files deletes a folder at 0555 | 500 | 204, at 0555 in the Trash |
  | It comes back from the Trash | 500 | 201, the same list of names, modes, sizes and checksums |
  | A project with a read-only folder in it, deleted for good | 500 | 204, gone with its record |
  | Empty Trash with such a folder between others, and a link to one outside | 500, the rest stayed | 200, all gone, the folder outside as it was |
  | Empty Trash after a restore that sent such a folder there | 500 | 200 |
  | Empty Trash with another user's folder in an item | not run | 500, the others gone, that one listed |

- **`model.json`** has the new contents of `backup.service.ts`, where only the imports changed. The model gives its recorded results.

**The full `npm run check`** ran after the last change of code of [275](275-a-read-only-folder-at-the-top-of-the-home-restores.md),
[276](276-a-restore-goes-on-when-its-request-is-cut.md) and this brief, and exits 0. No test came from the cache: 2,617 backend tests
and 257 end-to-end ones are among them. The touched specs ran after each brief.

**Correction (2026-12-26, 1.811.0).** The full check above is that of 1.809.0.

- **A delete that is refused leaves the modes as they were.** `openTree` opens only a folder that its owner can't read, write or
  search. When the tree can't go with those open either, because another user's folder is in it, `removeUnpacked` gives every
  folder that is still there its mode back, the inner ones first, and the delete's error is the answer. What was deleted until
  then is gone: the item stays listed with the rest, and Restore brings that back. A stop of the server in the middle of a delete
  leaves the folders open.
- **An emptying that is refused in part is in the log.** `files.trash.emptied` has `items`, how many went, and `stayed`, how many
  didn't, when there are any. It is written before the error is the answer.
- **Over HTTP, with a real folder of another user** at 0755, 0700 and 0555 in an item with folders at 0755, 2775 and 0555: "delete
  for good" and Empty Trash answer 500, each folder that is left has its mode, and so it has after Restore.
- The specs of the archive and backup folders pass unchanged by this.
