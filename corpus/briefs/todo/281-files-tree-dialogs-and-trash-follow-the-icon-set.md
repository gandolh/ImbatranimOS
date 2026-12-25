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
