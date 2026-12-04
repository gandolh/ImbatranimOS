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
