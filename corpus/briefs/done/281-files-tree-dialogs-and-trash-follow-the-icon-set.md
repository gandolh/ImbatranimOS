# Brief 281: The folder tree, the file dialogs and the Trash follow the chosen icon set

**Drawing:** design/281-files-tree-dialogs-and-trash-follow-the-icon-set/, approved 2026-12-25. Of the two ways for an
open folder the owner chose B: each folder keeps its own picture. Where a number here and the drawing differ, the
drawing wins.

**Depends on:** none. Not beside 226, which edits the same file dialog.

**Builder:** Sonnet: three lists use a component that exists, in one approved look.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Under Fluent or WhiteSur the lists in Files and the icons on the desktop come from the theme. The folder tree at the
left of Files, the Open and Save as dialogs and the Trash still draw line icons. After this those three follow the
choice too.

The tree draws a line folder and an open one at 14 px
(`apps/add-ons/file-manager/src/components/FolderTree.tsx:138-142`), the Trash at 12 px
(`apps/add-ons/file-manager/src/components/TrashDialog.tsx:101-105`), and the file dialogs at 12 px with one drawing
for every kind of file (`apps/core/src/shared/components/files/FilePicker.tsx:267` and `:306-310`). An empty folder
shows a large line folder (`apps/add-ons/file-manager/src/components/FileList.tsx:90`,
`apps/add-ons/file-manager/src/components/FileGrid.tsx:47`). Left by brief 193, which had only the lists and the
desktop.

## To draw first

Files with its tree open on a folder with subfolders, the Open dialog, the Save as dialog, the Trash with three
entries, and an empty folder. Today and after, under our own set, Fluent and WhiteSur, in light and dark; the tree
once at phone width. Under our own set nothing changes, and the drawing shows that too. For the open folder in the
tree it shows both ways: the theme's own open folder, and the same closed folder for all with only the arrow to tell.

## Decisions

All settled. None is open.

- **The three lists use the picture the list in Files uses,** at 16 px. A row that is 12 or 14 px today keeps its
  height.
- **An open folder in the tree keeps its own closed picture.** Documents, Downloads and the others keep their own
  sign, and the arrow tells what is open.
- **No white square behind the picture on the selected row,** and 2 px more room between the pictures and the names in
  the tree. The drawing still shows both faults.
- **The folders under "Recent" in the dialogs, and the dialog that chooses a folder, follow too.** There the files are
  dimmed, their pictures as well.
- **The names may move by 2 to 4 px** where a picture is wider than the line icon was.
- **With our own set every line icon stays exactly as it is,** its size and its colour.
- **The empty folder keeps its line drawing under every set.** It is a picture beside a sentence, not an entry, and
  the Trash and the dialogs have the same kind of drawing for "nothing here".
- **The drive at the top of the tree stays a line icon,** because it is a place of ours and has no name in the themes'
  table.
- **A small drawing that is hard to see stays as the theme drew it,** as brief 193 settled for the list.

## Files you OWN

- `apps/add-ons/file-manager/src/components/FolderTree.tsx`,
  `apps/add-ons/file-manager/src/components/TrashDialog.tsx`, `apps/add-ons/file-manager/src/components/EntryIcon.tsx`
- `apps/core/src/shared/components/files/FilePicker.tsx`
- `corpus/wiki/decisions-linux-apps-icons.md` (it has room)

## Files you must NOT touch

- `packages/ui/src/components/ThemeIcon.tsx`, `apps/backend/`, the list and the grid of Files

## What to do

1. Build it as drawn.
2. The dialog lives in the shell and can't import from Files: it draws through the kit's `ThemeIcon` and
   `fileIconNames`, as Files does.
3. A folder of 2,000 entries in the Open dialog: scroll it and look at how many pictures are asked for.

## Acceptance

- The built page is captured beside the pictures in `design/281-files-tree-dialogs-and-trash-follow-the-icon-set/`,
  and the outcome names every difference.
- The built screens match the approved drawing in the captures.
- With our own set chosen, the captures of all five screens are the same before and after.
- `apps/core/e2e/filePicker.spec.ts` and `apps/core/e2e/filesIcons.spec.ts` pass unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-26)

Built as drawn, way B, 1.818.0. Under Fluent and WhiteSur the folder tree of Files, the Trash and the file dialogs draw the pictures that
the list in Files has. Ready for deploy (`server`).

- **Where things are.** `FolderTree.tsx` and `TrashDialog.tsx` draw through `EntryIcon`, with their own line icons as its children, so
  with our own set nothing changes. `EntryIcon` has one new prop, `pictureClassName`, for the theme's picture alone: the tree's 2 px.
  `RowIcon` in `FilePicker.tsx` is the dialogs' own, through the kit's `ThemeIcon` and `fileIconNames`.
- **The drawing's two faults are mended:** no white square behind the picture on the selected row, and 2 px more room between the
  pictures and the names in the tree.
- **The Trash goes by the name an item had,** so a deleted Documents folder keeps its sign.
- **Tests first,** each red on the old code: `entryPictures.test.tsx` (the tree with an open Documents, the Trash) and
  `FilePicker.test.tsx` (Open, Save as, Recent, and the dialog that chooses a folder). Each has a case for our own set, which passes on the
  old code too.
- **Each rule broken once, and seen by a test** (5): the list's ground under the selected row's picture, the Trash by another name, files
  that aren't dimmed where a folder is chosen, Recent left out, and a theme asked for under our own set.
- **Beside the drawing,** under the three sets, light and dark: the Open dialog, the Save as dialog and the Trash are the drawing's to the
  pixel. The tree, at 1280 and at 390 px, differs in what the brief asked for and nothing else: the names 2 px further right, and no
  square. The dialog that chooses a folder and Recent weren't drawn, and were looked at.
- **With our own set, before and after:** 18 pictures of the seven screens. 16 are the same to the pixel. In the other two, Files in the
  first look of the run, one line of the taskbar's workspace buttons differs by 1 of 255 levels, and nothing in the window.
- **Every row keeps its height.** Under a theme a name stands 4 px further right: 2 for the wider picture and 2 for the room in the
  tree, 4 for the wider picture in the dialogs and the Trash.
- **2,000 files in the Open dialog under Fluent,** of five kinds: five pictures asked for, and none more while scrolling to the end.
- **"The folders under Recent":** Recent in the dialogs lists files alone, so there is no folder to draw.
- `filePicker.spec.ts` and `filesIcons.spec.ts` pass unchanged, with one worker. With the two that the configuration has, `filesIcons`
  failed: its two desktop sizes make and delete the same folder in one home at the same time.

**The full `npm run check`** ran after the last change of code of the briefs 278 to 281 and exits 0, on the first run: 2,658 backend tests,
257 end-to-end ones, 1,261 of the shell, 174 of Files. The touched specs ran after each brief.
