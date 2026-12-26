# Brief 288: Saving over a file in another folder asks first

**Depends on:** nothing. Not beside another brief that changes `FilePicker.tsx`.

**Builder:** Sonnet: one handler in one component, with its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-26 from a note of brief 226's builder. Line numbers are from that day.

## Context

The desktop's Save dialog asks "Replace file?" only for a name that is in the folder it shows
(`apps/core/src/shared/components/files/FilePicker.tsx:251`). The dialog has no New Folder button, so a person types
`folder/name` to save into another folder, and a file with that name there is replaced without a question.

Since [brief 226](../done/226-linux-apps-use-the-desktops-file-dialog.md) Firefox and GTK 4 apps save through this
dialog. Such an app takes the dialog's answer as the person's yes and writes over the file.

## Decisions

All settled. None is open.

- **The same question, for every file the name points at.** The dialog that is there today asks. When the file is in
  another folder than the one shown, its text names the path as typed.
- **The picker looks once, at Save,** with the call that loads a folder today, for the folder the typed name points
  into. A folder that isn't there has no file to replace, and the save goes on.
- **When the look fails for another reason, nothing is saved.** The dialog stays open and shows the line it shows when
  a folder can't be read. A save that may replace a file never goes on unseen.
- **A typed name that is a folder opens that folder,** as GTK's and Windows' dialogs do, and the name field is emptied.
  Today the app gets a folder's address as its file.
- **The typed name is read as `resolveStart` reads a path:** empty parts and `.` fall out. A name with `..` is left to
  the server, which refuses it today.
- **Nothing else in the dialog changes:** no New Folder button, no new control.

## Files you OWN

- `apps/core/src/shared/components/files/FilePicker.tsx` and `FilePicker.test.tsx`
- `corpus/wiki/decisions-linux-apps-input-files-look.md`, `corpus/log.md`

## Files you must NOT touch

- `apps/backend/`, `apps/core/src/system/filePortal.tsx`

## What to do

1. Tests first, red on today's code: a typed `folder/name` that is there asks, and No keeps the dialog open with
   nothing picked. One that isn't there, and one in a folder that isn't there, pick without a question. A look that
   fails picks nothing. A typed folder opens.
2. The handler.
3. Walk it in the dev container at 1280x800 and 390x844, light and dark: the desktop's own text editor and Text Editor
   from the pane, each saving `folder/name` over a file. Capture the question.

## Acceptance

- In both apps and at both sizes, the question comes, No leaves the file's bytes as they were, and Replace writes the
  new ones.
- A name in the folder shown asks as before, with the same words.
- The new tests fail on today's code and pass on yours.
- `npm run check` exits 0. Deploy step: `core`.
