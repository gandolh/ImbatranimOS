# Brief 302: The save dialog says when a typed folder isn't there

**Blocked by:** the owner's yes to its drawing on the design board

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

- in the place of the list, in the look of "Could not read that folder.": **That folder isn't there.**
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

## Files you OWN

- `apps/core/src/shared/components/files/FilePicker.tsx`, `apps/core/src/shared/components/files/FilePicker.test.tsx`
- `corpus/wiki/decisions-linux-apps-input-files-look.md`: one line under brief 288's decision (184 lines today, so it
  has room)

## Files you must NOT touch

- `apps/backend/`, `apps/core/src/system/filePortal.tsx`

## What to do

1. Wait for the owner's yes to the words.
2. Write the cases and see them fail: "New folder/" in the folder shown, "Garden 2027/New folder/" one level down, and
   "New folder/." The existing cases for "Garden 2027/", "./" and "Nowhere/new.txt" stay as they are.
3. Keep the slash long enough to know that a folder was meant.

## Acceptance

- The three new cases pick nothing, keep the typed name and show the sentence. Before, each picked a file.
- The existing cases of `FilePicker.test.tsx` pass without a change to them.
- In the dev container, a walk with "New folder/" from Notepad's Save as shows the drawn dialog, and the folder on the
  disk lists the same before and after. A name typed over it then saves.
- `npm run check` exits 0.
