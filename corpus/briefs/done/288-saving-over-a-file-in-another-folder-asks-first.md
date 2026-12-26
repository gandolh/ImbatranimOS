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

## Outcome (2026-12-26)

Built, 1.826.0. The Save dialog asks before it replaces any file the typed name points at. Ready for deploy (`server`: the desktop's web files
are in the same image, and the deploy has no `core` step).

- **How it works** is on [the decisions page](../../wiki/decisions-linux-apps-input-files-look.md#linux-apps-ask-for-files-in-the-desktops-own-dialog).
  The look runs for a name in the folder shown too, so a file that came after the list was read, or one in a list that hadn't loaded, asks as well.
- **The words in another folder:** "A file already exists at **Garden 2027/plan.txt**. Replace it?" In the folder shown they are today's.
- **`..` differs from the brief's words.** The server refuses `..` only where it leads out of the home, and follows it inside. Without a look
  `../draft.txt` would still replace a file unseen, so the picker sends such a path to the server for the look too and asks. A path out of the home
  shows the line "Could not read that folder." and the dialog stays open; before, the app got the path and its save failed.
- **A save can be taken back while it waits:** by another Save, name or place, and by the dialog's end. Without that, two presses on a slow line
  would have answered the next app's request with this one's file.
- **Walked in the dev container** at 1280x800 and 390x844, in the desktop's Notepad and in Text Editor 51.0 (GTK 4): the question came in light and
  in dark, Cancel left the file's checksum as it was, Replace wrote the new text. Also there: a look that fails, a typed folder,
  `../draft.txt`, a folder that isn't there with Save pressed twice, and a name of 91 letters.
- **A long path wraps.** At 390 px the question was 758 px wide for the long name, with both buttons off the screen. The typed path breaks now.
  A long name in the folder shown still does that, as before: the kit's confirm box has no greatest width.
- **Tests:** 20 of the 25 new ones fail on the old code; the other five hold what must stay as it was, or a rule only the new code has. 28 rules
  were broken one at a time, each seen by a test. One wasn't at first (a look taken back still said it had failed): the test's held answer lost
  the place it was for, and the test was mended.
- `npm run check` exits 0 (2,721 backend tests, 257 end-to-end ones, 1,306 of the shell).
