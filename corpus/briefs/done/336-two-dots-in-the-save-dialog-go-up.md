# Brief 336: Two dots typed in the save dialog open the folder above

**Depends on:** none

**Builder:** Sonnet: one rule in one function, with its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

Someone who types `..` in the save dialog wants the folder above. Today the dialog says that no such folder is there,
or hands the two dots to the app as a file name. It will open the folder above, and at the top of a place it stays at
the top.

From the todo `what-the-briefs-of-2026-12-28-left`. `handleSave`
(`apps/core/src/shared/components/files/FilePicker.tsx:284`) takes the last part of the typed path and looks for an
entry of that name in the folder's listing. A listing has no entry called `..`. So with a slash after it the dialog
says 'There is no folder ".." here.' (`:310`, `:484`), also inside a subfolder, where the sentence is false. Without
the slash `..` goes to the app as a file name. Seen at the top of a place, read in the code for the other cases.

## Decisions

All settled. None is open.

- **A typed path whose last part is `..` names a folder,** with or without a slash after it. That is the rule of a
  shell and of POSIX.
- **It is worked out by the names,** as the Up button does (`:381`) and as a shell's `cd` does: the folder shown and
  the typed parts are joined, and each `..` takes one part away.
- **At the top it stays at the top,** without a message, as `./` does today.
- **What is left is opened as any typed folder is:** the same one look at its parent, and the same two sentences when
  it isn't there or can't be read. So `Nowhere/x/..` says that there is no such folder, with the path as it was typed.
- **`..` before the last part stays as it is.** It goes to the server, in the look and in the save
  (`corpus/wiki/decisions-linux-apps-input-files-look.md:109`).
- **No new words,** and nothing changes in the dialogs that open a file or choose a folder, which have no name field.

## Files you OWN

- `apps/core/src/shared/components/files/FilePicker.tsx`, `apps/core/src/shared/components/files/FilePicker.test.tsx`
- `corpus/wiki/decisions-linux-apps-input-files-look.md`: one clause at the line about `..` in a typed name. The page
  has 196 of its 200 lines.

## Files you must NOT touch

- `apps/backend/`, `packages/ui/`, `apps/core/src/system/filePortal.tsx`

## What to do

1. Tests beside "opens a folder that is typed, and empties the name", seen to fail: `..`, the same with a slash, and
   `Garden 2027/..`, each at the top and inside `Garden 2027/photos` or `Work`. Then `..` twice from one level down,
   and `Nowhere/x/..`.
2. The rule in `handleSave`, before the look.

## Acceptance

- Each typed `..` opens the folder above, empties the name field, picks nothing and asks nothing. At the top the top
  is shown.
- `Nowhere/x/..` shows the sentence about a folder that isn't there, and the name stays in the field.
- The tests that are there pass unchanged, the ones with `..` in the middle of a path among them.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

Built as decided. `handleSave` in `apps/core/src/shared/components/files/FilePicker.tsx` works out a typed path that
ends in `..` with `byNames`, before the look. Deploy step: `server`, the owner's.

- **The tests** are eight typed paths that open a folder and three that get the sentence. All eleven failed before the
  change and pass now; the tests that were there pass unchanged.
- **The walk** was native, not in the dev container, which can't be built here (Docker Hub is refused): the built
  desktop and backend as an ordinary user, Notepad's Save as in Chrome at 1280x800 and 390x844 (touch, emulated).
  `..`, `../`, `../..` and `Garden 2027/..` opened the folder the tests name, at the top and below it, with an empty
  field and no question. `Nowhere/x/..` showed the sentence and kept the name. No file came or went in the home, and
  the page had no error.
- **By the names** also means that `Work/Garden 2027/..` opens `Work` where `Work` has no `Garden 2027`, as the
  decisions say.

Checks: `check:fast`, `check:conventions`, Prettier on the two source files, `bash corpus/lint.sh`, and Vitest on
`FilePicker.test.tsx`, `filePortal.test.tsx`, `fileDialogs.test.tsx` and `OldDataNotice.test.tsx` (84 tests). The full
gate was the controller's.

Not checked here: a real phone. Owner step: after the deploy, type `..` in a Save as dialog on the phone.
