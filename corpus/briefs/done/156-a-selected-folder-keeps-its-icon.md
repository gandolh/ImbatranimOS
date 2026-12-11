# Brief 156: A selected folder keeps its icon

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one class swapped in five places, judged on computed colours.

Filed 2026-12-11 from the first item of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md).

## Context

A folder's icon is `text-primary-container` (`apps/add-ons/file-manager/src/lib/entryPresentation.tsx` `getFileIcon`;
`FolderTree.tsx` for the tree's Folder and FolderOpen). A selected row, in the list, the grid, the search results and the
tree, is `bg-primary-container`. The icon is then the row's own colour and vanishes, at every width and in the Places
sheet (the same tree). Measured on 1.575.0 at 1280x800, icon against row: 1.0:1 in Apricot light, Apricot dark and
Classic dark, in the list and in the tree.

## Decisions

All settled, none open. The controller's calls (2026-12-11):

- On a selected or active row the folder icon takes the row's own foreground, `text-on-primary-container`. Unselected
  rows keep `text-primary-container`.
- Every place the icon sits on a selected row: list (details and list modes), grid, search results, tree, Places sheet.
- Contrast of icon against row at least 3:1, by computed colours, in Apricot light, Apricot dark and Classic dark.
- Add-on boundary: no import from core.

## Steps

1. A vitest test (`entryPresentation.test.tsx`): a folder icon on a selected row does not carry `text-primary-container`.
   See it fail on today's code.
2. `folderIconClass(onSelectedRow)` in `entryPresentation.tsx`; `getFileIcon(entry, size, onSelectedRow)`; pass the
   selected flag from `FileList` (both modes), `FileGrid`, `SearchResults`; `FolderTree` uses the helper with `isActive`.
3. Walk File Manager with a folder selected in the list and active in the tree, before and after, 1280x800 in the three
   looks, plus 390x844 Apricot dark (Places sheet).

## Files you OWN

- `apps/add-ons/file-manager/src/lib/entryPresentation.tsx` and its test, `components/FolderTree.tsx`, `FileList.tsx`,
  `FileGrid.tsx`, `SearchResults.tsx`.
- Corpus: the todo above, [log.md](../../log.md).

## Acceptance

- [ ] The selected folder's icon measures at least 3:1 against its row in the three looks, in the list and in the tree.
- [ ] The new test fails before the change and passes after.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- imbatranim-apps must be pushed to afd1bcc first (ccdf0aae pins it), then `node cli.ts imbatranim-os server` from
  vps-deploy.

## Outcome (2026-12-11, 1.578.0, ready for deploy)

`folderIconClass(onSelectedRow)` in `entryPresentation.tsx` gives `text-on-primary-container` on a selected row and
`text-primary-container` otherwise; `getFileIcon` takes the flag, and `FileList` (both modes), `FileGrid`,
`SearchResults` and `FolderTree` (`isActive`) pass it. Measured in the dev container at 1280x800, icon against row,
list and tree alike: 1.0:1 before in all three looks; after 7.63 (Apricot light), 7.96 (Apricot dark), 5.37 (Classic
dark). At 390x844 Apricot dark the Places sheet's active row measures 7.96; the phone list opens a folder on tap, so it
has no selected row. The new `entryPresentation.test.tsx` failed on the old code and passes now. Shots and numbers:
`os-briefs-2026-12-08/folder-icon/before/`, `.../after/`, `before.json`, `after.json`. Owner steps: push
imbatranim-apps to afd1bcc, then `node cli.ts imbatranim-os server` from vps-deploy.
