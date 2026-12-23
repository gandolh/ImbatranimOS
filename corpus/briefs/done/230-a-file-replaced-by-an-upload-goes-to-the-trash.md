# Brief 230: A file replaced by an upload goes to the Trash

**Depends on:** 234 and 236, which change the same backend files. Brief 231 comes after this one.

**Builder:** Sonnet: one more field in a request, and the order of three steps.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the owner's answer of that day: yes, the replaced file goes to the Trash. Line numbers are from that
day.

## Context

Upload a file into a folder that has one of that name, and Files asks "Replace file?". After "Replace" the old file is
gone for good (`apps/add-ons/file-manager/src/FileManager.tsx:507-540`). Everything else that Files takes away can be
brought back from the Trash.

The upload is staged beside the old file and then takes its name (`writeAtomically`,
`apps/backend/src/modules/files/files.service.ts:822-843`). Editors save through the same route.

## Decisions

All settled. None is open.

- **Files asks for it with one more field in the form, `replaced=trash`.** An editor's save doesn't send it, or every save
  would fill the Trash.
- **Every upload from Files sends it,** also when Files saw no file of that name. One may have appeared since.
- **The order: the new file is staged, the old one goes to the Trash, the new one takes the name.** A full disk or a Trash
  that can't be used leaves the old file where it was, and the upload says that it failed. If only the last step fails,
  the old one comes back from the Trash.
- **The new file gets the old one's permissions,** as today, so they are read before it moves.
- **A link of that name goes to the Trash itself, and its target stays.** So here the new file is staged beside the link
  and doesn't go through it, as a save does since brief 234.
- **A folder of that name is never moved.** The upload fails, as today.
- **The Trash is the home folder's.** On the `notes` root, and for an app that calls, the field does nothing.
- **The words:** `"x" already exists here. The old one goes to the Trash.` For more: `3 files already exist here. The old
  ones go to the Trash: a, b, c.` On the `notes` root today's words stay. Title and button stay.

## Files you OWN

- `apps/backend/src/modules/files/files.controller.ts` (`upload`), `files.service.ts` (`uploadFile`, `writeAtomically`),
  their specs and `apps/backend/test/files.e2e-spec.ts`
- `apps/add-ons/file-manager/src/api/filesApi.ts`, `queries/filesQueries.ts`, `FileManager.tsx` (`handleUploadFiles`),
  `FileManager.test.tsx`

## Files you must NOT touch

- `trash.service.ts`: `trash` and `restore` do what is needed. `TrashService` depends on `FilesService`, so the controller
  hands the step in.
- `apps/core/src/lib/fileBytes.ts`, which the editors save through

## What to do

1. The specs first: replaced, a new name, a full Trash, a last step that fails, a link, a folder, the `notes` root.
2. The backend, then Files. After an upload the Trash is asked for again, as after a delete (`trashKey`).

## Acceptance

- In the running desktop: upload `a.txt` over another `a.txt`. The new one is in the folder, the old one is in the Trash,
  and Restore brings it back as `a (2).txt`.
- Save a file five times in Notepad and in the Code Editor: the Trash is as before.
- With `~/.local/share/Trash` as a link, the upload fails and the old file is unchanged.
- The existing specs for uploads pass unchanged.
- `npm run check` and the backend's `test:e2e` exit 0. Deploy step: `all`, the owner's.

## Outcome (2026-12-23)

An upload from Files over a file of that name sends the old one to the Trash. Restore brings it back as `a (2).txt`.
An editor's save sends nothing there.

**The order holds when a step fails.** The new file is staged, the old one goes to the Trash, the new one takes the name.

| What fails | The old file | The new file | The Trash | A temporary file |
|---|---|---|---|---|
| Staging: the disk is full | Where it was | Nowhere, the upload answers 503 | As before | None |
| The Trash is a link | Where it was | Nowhere, 409 | As before | None |
| The Trash can't write its record | Where it was | Nowhere, 503 | No file; an empty record may stay, which nobody sees and emptying the Trash removes | None in the folder |
| Taking the name | Back from the Trash, a link too | Nowhere, 500 | As before | None |
| Taking the name, and the way back | In the Trash | Nowhere, 500 that says so | The old file | None |

**The name is taken with a hard link, which fails when something has it.** A file that got there in between goes to the
Trash as well, so twenty uploads of one name at the same moment leave one file in the folder and the other twenty,
the old one included, in the Trash. A rename in that place lost some of them. A folder that got there stays, the upload
fails, and the old file comes back beside it with a number.

**A link of that name goes to the Trash itself,** also one to a folder, to nothing or out of the home, and what it points
to stays. The same link without the field is written through, as [brief 234](234-saving-through-a-link-writes-the-file-behind-it.md)
made it. The new file has the permissions of the file behind the link.

**The field does nothing** on the `notes` root and for an app that calls. Any value but `trash`, or the field twice, is
answered 400 and the file that was sent is deleted.

**Checks:** each test failed before the change, and each new rule was broken once and seen to fail. In the running
desktop: the replace, the Trash, Restore, five saves in Notepad and five in the Code Editor with the Trash empty after
them, and the Trash as a link. The full gate and the backend's whole `test:e2e` ran once, after brief 231; the result is
in that brief's outcome.

The first and the third row were also tried on a disk that was really full.

**Left as it is:** if the server is stopped between the second and the third step, the old file is in the Trash and the
new one waits in the folder as a hidden `.part` file.

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os all`.
