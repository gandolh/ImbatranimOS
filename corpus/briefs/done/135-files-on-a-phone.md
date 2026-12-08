# Brief 135: Files on a phone: one pane, rows that fit, and a tap that opens

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: a second layout for the File Manager under 600 px, with touch gestures, keeping every desktop path.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix A1 (rank 4 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

The File Manager (`apps/add-ons/file-manager/src/`) is the worst app on a phone. At 390 the places pane
(`FolderTree.tsx`) takes 170 of 390 px; the list (`FileList.tsx`) is a table that scrolls sideways, 219 px shown of 344
at 390 and 189 at 360, and cuts Modified; at 360 the toolbar scrolls too (358 px of 387); its icon buttons are 14 px
and New Folder wraps onto two lines. Opening a row is a double-click (`onDoubleClick`); a row's Rename, Copy, Cut and
Delete show only on hover (`opacity-0 group-hover:opacity-100`); the row menu is a right-click, which Android's long
press sends and an iPhone's does not. On a touch tablet the layout fits and only the sizes are small.

Shots: `shots/phone-390-dark/app-file-manager.png`, `shots/phone-360-dark/app-file-manager.png`.

## Decisions

None of them is open.

- **One pane under 600 px:** the places become a sheet behind a Places button in the toolbar (the kit's
  `BottomSheet`), as Android's Files does; the list takes the window's width.
- **Rows that fit:** under 600 px a row shows the icon and name, with size and date on a second line in
  `on-surface-variant`; no column scrolls sideways. The icons view keeps its grid.
- **The toolbar:** under 600 px it keeps Places, Home, New Folder and Upload, and folds Trash, Refresh, Show hidden,
  the view switch and the preview pane into a More menu.
- **Touch:** on a touch-only screen a tap opens a row (a folder in place, a file in its app); a long press, through
  the kit's `useLongPress`, selects the row and opens its menu, which carries Rename, Copy, Cut and Delete. With a
  mouse, click selects and double-click opens, as today.

## Files you OWN

- `apps/add-ons/file-manager/src/` (`FileManager.tsx`, `components/FileList.tsx`, `FileGrid.tsx`, `FolderTree.tsx`,
  `SearchResults.tsx`) and their tests.
- Corpus: [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The kit (use `BottomSheet`, `ContextMenu` and `useLongPress` as they are), the file dialog (brief 133).
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. Tests that fail today: under 600 px the tree is not in the layout and a row renders its second line; on a
   touch-only screen a tap calls open.
2. Build the phone layout, the More menu and the touch gestures.
3. Walk at 390x844 and 360x640 by touch: open Documents, open notes.txt in Notepad, rename it, delete it, reach
   Pictures from Places. At 768x1024 by touch and 1280x800 by mouse: nothing changed but the tap.

## Acceptance

- [ ] At 390 and 360 nothing in the File Manager scrolls sideways, and every action above is done by touch alone.
- [ ] At 1280x800 the File Manager looks and works as it did.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of the File Manager in Home, read,
      in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.

## Outcome (2026-12-08, 1.534.0 and 1.535.0, commits `ee8166a1` and `bb891d1f`)

**Premise, confirmed before building** (`os-briefs-2026-12-08/135/before/`): at 390x844 the places pane took 170 px and
the list scrolled sideways (362 px in 219), at 360x640 the list (362 in 189) and the toolbar (387 in 358) both did, and
30 controls were under 44 px.

**What shipped** (all in `apps/add-ons/file-manager/src/`):
- Under 600 px (`(max-width: 599px)`, the desktop's `PHONE`) the places pane is gone. A Places button in the toolbar
  opens the kit `BottomSheet` inside the window, with Home and Notes as two buttons above the folder tree; its rows are
  44 px (`FolderTree`'s new `roomy` prop). Choosing a folder or a root navigates and closes the sheet.
- Under 600 px a row is the icon, then the name over its size and date in `on-surface-variant` (a folder shows the
  date only), in a fixed-layout table with one header row of Name, Size and Modified sort buttons. Long names truncate.
  The icons view keeps its grid. The listing scrolls up and down only: scrolling both ways let the listing grow to
  the grid's width, so at 390 four tiles and the grid's padding came to 390.5 px in 388 (found by the icons walk,
  fixed in `bb891d1f`).
- Under 600 px the toolbar keeps Places, Home, New Folder and Upload (44 px icon buttons with names), and Paste while
  the clipboard holds something. More holds Clear clipboard and Delete N when they apply, Trash, Refresh, Show hidden
  files and Icons view. Home on a phone goes to the top of Home and keeps the clipboard when already in Home.
- On a touch-only screen (`(hover: none) and (pointer: coarse)`) a tap opens a row, a tile or a search hit. The second
  tap of a double tap (`detail` 2) and `dblclick` open nothing, since the first tap may already have changed the
  folder. A long press, through one kit `useLongPress` on the listing, selects the row and opens its menu (Rename,
  Copy, Cut, Delete and the rest), or the folder's menu from the space between rows. The row's hover-only buttons are
  `invisible` there, so a tap can't land on them. With a mouse, click selects, double-click opens and right-click
  opens the same menus, as before.

**Tests:** `FileManager.test.tsx` gained six. Five failed on the old code, for the reasons named: the tree still in the
window under 600 px, the size and date in their own cells, no Places or More, a tap that did not open, a long press
that opened nothing. The sixth (with a mouse a click selects and does not open) passed before and after. All 20 pass;
`npm run check` exits 0 (the File Manager's 134 tests).

**Walk** (run folder `os-briefs-2026-12-08/135/`, script `walk135.mjs`): `walk2/` (final for the phones) did all of
step 3 by touch at 390x844 and 360x640 in Apricot dark (open Documents, open notes.txt in Notepad, close it, rename it,
move it to the Trash, copy a long-named file and see Paste, More and Clear clipboard, Places to Pictures, a search hit
opened by a tap). `walk/` holds 768x1024 by touch (the tree pane stays, a tap opens Documents, a long press opens a
row's menu) and 1280x800 by mouse (a click selects, a double-click opens, right-click on a row and on the gap).
`walk4/` holds the icons view at 390, 360 and 1280 and a selected row at 390 in Apricot light and Classic dark. No
probe in any of them found anything scrolling sideways or a page wider than the screen. Shots read: `before/` and
`after2/` (final; `after/` predates `bb891d1f`) hold the File Manager in Home at 1280x800 in Apricot light and
dark, and at 390x844 and 360x640 in Apricot dark. At 1280x800 it looks as it did.

**Deviations:**
- The preview pane is not in More: `usePaneResize.ts` hides the pane under 640 px of window, so under 600 px the
  toggle would do nothing.
- Notes, which the toolbar's four buttons leave out, is in the Places sheet beside Home.
- A right-click in the rename field now gives the browser's own menu (the long press ignores inputs, so a long press
  can place the caret); before, it opened the row's menu.
- The File Manager has its own `useMedia` (`hooks/useMedia.ts`): an add-on can't import the desktop's.
- Steps 1 and 2 are one commit: the tests fail without the build.

**Left for later:** the breadcrumb and the search field are still under 44 px on a phone, and at 360 the crumbs
truncate to "H…"; a selected folder's icon (`text-primary-container`) vanishes into the selection fill
(`bg-primary-container`) in the list and the tree, at every width; scrolling both ways, the desktop's icons view can
still run a few px sideways at a window width just over a multiple of 96 px.
