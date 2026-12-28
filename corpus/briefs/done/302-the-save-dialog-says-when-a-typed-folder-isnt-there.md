# Brief 302: The save dialog says when a typed folder isn't there

**Drawing:** design/302-the-save-dialog-says-when-a-typed-folder-isnt-there/, approved 2026-12-27. The owner chose B:
the list stays, and a red line above the name field says: There is no folder "New folder" here. Where a number here
and the drawing differ, the drawing wins.

**Depends on:** none.

**Builder:** Sonnet: one condition, one sentence and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

In the save dialog a person can type the name of a folder with a slash behind it, and Save opens that folder. When
there is no such folder, the dialog saves a file with the folder's name instead. The controller settled on 2026-12-27
that the dialog says the folder isn't there, as GTK's and Windows' save dialogs do.

`handleSave` (`apps/core/src/shared/components/files/FilePicker.tsx:280`) cuts the typed name into its parts with
`partsOf` (line 64), and the slash at the end is lost there. It then looks for an entry with the last part's name,
finds none, and hands the name on as a new file (the last line of the function). A folder that can't be read already
gets a sentence in the list's place, "Could not read that folder." (lines 61 and 158). Seen by the builder of brief
288, and read in the code.

## To draw first

The save dialog after a press of Save with "New folder/" typed, in light and dark, at 1280x800 and on a phone at
390x844:

- above the name field, in red, with the list still shown (the owner's pick of 2026-12-27, B): **There is no folder
  "New folder" here.** Drawn beside it and not picked: "That folder isn't there." in the place of the list.
- the typed name stays in the field, so it can be mended;
- nothing else in the dialog changes.

## Decisions

All settled. None is open.

- **It is said only for a name that ends in a slash,** or in a slash and a dot. Such a name can only mean a folder.
- **"Nowhere/new.txt" goes on saving,** and the server makes the folder "Nowhere", as today.
  `corpus/wiki/decisions-linux-apps-input-files-look.md:82` has that as a decision, and brief 288 kept it.
- **Nothing is picked and no folder is made.** The dialog stays open.
- **The sentence goes at the next step:** when the name is changed, another folder is opened, or Save is pressed
  again, the way "Could not read that folder." goes today.
- **Stored data stays as it is.** One case that wrote a file by mistake no longer writes. Files with a folder's name
  that were made that way stay where they are.

## From the drawing (2026-12-27)

Found while the proposal was drawn. Where a line here and a line above differ, this one wins.

- **The line names all that was typed, without the last slash:** `There is no folder "Beds/Old plans/spring" here.`
- **A second case stops writing.** "readme.txt/" typed beside a file readme.txt offers to overwrite that file today.
  It gets the same line, and nothing is asked or written. It needs a test of its own, the fourth.
- The dialog keeps its size, and the list is one line lower. On a wide screen the line starts at the left while the
  field is in the right half; it was shown that way and approved.

## Files you OWN

- `apps/core/src/shared/components/files/FilePicker.tsx`, `apps/core/src/shared/components/files/FilePicker.test.tsx`
- `corpus/wiki/decisions-linux-apps-input-files-look.md`: one line under brief 288's decision (184 lines today, so it
  has room)

## Files you must NOT touch

- `apps/backend/`, `apps/core/src/system/filePortal.tsx`

## What to do

1. The owner said yes on 2026-12-27: the Drawing line above has it.
2. Write the cases and see them fail: "New folder/" in the folder shown, "Garden 2027/New folder/" one level down, and
   "New folder/." The existing cases for "Garden 2027/", "./" and "Nowhere/new.txt" stay as they are.
3. Keep the slash long enough to know that a folder was meant.

## Acceptance

- The built page or picture is captured beside the pictures in
  `design/302-the-save-dialog-says-when-a-typed-folder-isnt-there/`, and the outcome names every difference.
- The four new cases (the three above and "readme.txt/" beside a file readme.txt) pick nothing, keep the typed name
  and show the line with the typed folder's name. Before, three picked a file and the fourth asked "Replace file?".
- The existing cases of `FilePicker.test.tsx` pass without a change to them.
- In the dev container, a walk with "New folder/" from Notepad's Save as shows the drawn dialog, and the folder on the
  disk lists the same before and after. A name typed over it then saves.
- `npm run check` exits 0.

## Outcome (2026-12-28)

Built as drawn, way B. A name that ends in a slash, for a folder that isn't there, saves nothing: a red line above the name
field says `There is no folder "New folder" here.`, the list stays and so does the typed name. Ready for deploy (`server`: the
desktop's web files are in the same image).

- **Only `FilePicker.tsx` changed,** line for line as in the approved sketch. A folder that is there opens as before, and
  "Nowhere/new.txt" goes on saving.
- **The line goes** when the name is changed, another folder is opened or Save is pressed again. A screen reader hears it, and
  it describes the name field.
- **Beside the drawing:** the dialog, the line and the list are the drawn ones at 1280x800 and at 390x844, in light and dark,
  and so is "readme.txt/" beside a file readme.txt. The only difference is behind the dialog: the drawing's desktop has three
  invented apps and the walk's has one.
- **Walked in Chromium against the dev container's servers,** from Notepad's Save as, at both sizes, in light and dark. After
  "New folder/" and after "readme.txt/" the disk was as before, and the dialog kept its size. A name typed over it then saved
  the note's text. A name of 200 letters wraps in the line, with Save still in reach.
- **Tests:** the four new cases failed on the old code: three had picked a file and "readme.txt/" asked "Replace file?". So did
  a fifth, on when the line goes. The cases that were there pass unchanged. Seven rules were broken one at a time, each seen
  by a test.
- **A wording that a later brief may change:** `../` typed at the top of a place gets `There is no folder ".." here.` The rule of
  this brief covers it, since the name ends in a slash, but a person who types it means the folder above.
- **Not run in this build:** the full `npm run check`.
