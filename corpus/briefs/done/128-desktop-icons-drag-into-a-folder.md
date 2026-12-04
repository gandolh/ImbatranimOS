# Brief 128: Desktop icons drag into a desktop folder, and "Move to" does the same from the icon's menu

**Depends on:** briefs 126 and 127 (the submenu).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one screen, existing files routes.

Filed 2026-12-02. This is the third of the desktop briefs: it lets the owner group apps into folders.

## Context

The owner, 2026-12-02: "group the existing apps on desktop in directories."

After brief 126, a desktop app is a launcher file in `~/Desktop`, so putting an app in a folder means moving its
launcher there. Today a dragged icon only moves on the grid and pins its position
([DesktopIcon.tsx](../../../apps/core/src/shared/components/desktop/DesktopIcon.tsx), `onDragEnd`). Files has cut and
paste but no drag between folders, which was the 2026-08-07 backlog's item 133, never built. Its paste messages are in
`apps/add-ons/file-manager/src/lib/pasteBatch.ts`.

## Decisions

All settled. None of them is open.

- **Dropping icons on a folder's icon moves them into the folder** (`POST /files/move`), as on GNOME and Windows. When
  the dragged icon is selected, the whole selection moves. While a drag hovers a folder, its tile shows the accent edge.
  A drop anywhere else keeps today's behaviour: the icon moves on the grid and pins.
- **A name the folder already has stays out.** That item stays on the desktop, and one notice names it in Files'
  wording: "Could not move “x”." for one item, "Could not move N of M items." for several.
- **The item menu gains "Move to".** Its submenu (brief 127) lists the desktop's folders. It is how a phone moves an
  icon, since touch-only devices don't drag (brief 125), and how the keyboard does.
- **An item that leaves the desktop loses its position record.**
- **Getting an app back out of a folder goes through Files.** Open the folder, cut the launcher, go to Desktop and
  paste. Dragging from a Files window to the desktop needs a drag model Files doesn't have yet, so it is not part of
  this brief.

## Files you OWN

- [Desktop.tsx](../../../apps/core/src/shared/components/desktop/Desktop.tsx), [DesktopIcon.tsx](../../../apps/core/src/shared/components/desktop/DesktopIcon.tsx),
  [DesktopContextMenu.tsx](../../../apps/core/src/shared/components/desktop/DesktopContextMenu.tsx),
  `apps/core/src/shared/components/desktop/desktopFolder.ts` (from brief 126), and their tests
- [desktopStore.ts](../../../apps/core/src/shared/store/desktopStore.ts) (dropping a moved item's position)
- Corpus: [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md), [status.md](../../wiki/status.md), [log.md](../../log.md)

## Files you must NOT touch

- File Manager, `apps/backend/`, other repos.

## Steps

1. Before shot of the desktop with two folders: 1280x800 Apricot light.
2. The drop test (which folder sits under the pointer at drag end, with the selection) and the move, with unit tests:
   - one item;
   - a selection;
   - a name clash;
   - a drop off any folder.
3. "Move to" in the item menu, with a test.
4. Walk in the dev container:
   - drag Calculator onto a folder named Tools, then drag a selection of three icons onto it;
   - open Tools in Files, where the launchers open their apps;
   - at 390x844 with touch emulation, move an icon with "Move to";
   - put a file with a taken name in the folder and drag its twin, which shows the notice.
5. After shots: 1280x800 Apricot light and 390x844 Apricot dark.

## Acceptance

- [ ] Dropping icons on a folder moves their files into it; a clash leaves that item and shows one notice.
- [ ] "Move to" lists the desktop's folders and moves the item, with touch and with the keyboard.
- [ ] A drop off a folder still moves the icon on the grid.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "group the existing apps on desktop in directories." The drag rules, the clash rule and the
  "Move to" row are the controller's calls, from GNOME and Windows.

## Outcome (2026-12-04, 1.517.0, ready for deploy)

Built as briefed. `folderUnder` finds the folder tile under the pointer at drag end (the dragged set is the selection
when the icon is in it); `moveIntoFolder` posts one move per item, drops the movers' position records
(`forgetIcons`) and shows one notice for failures in Files' wording. The hovered tile takes an accent ring, and a
moved icon's tile remounts so a refused drop snaps back. "Move to" is a submenu row of the item menu, disabled with no
folders, and leaves a selected folder out; it waits one task before moving, like Rename. Walked in the dev container:
Calculator and three selected icons onto Tools, Tools opened in Files (Calculator opened its app), a clash notice, a
drop off a folder pinned the icon, Move to by keyboard and by touch at 390 px. The "before" shot was taken on 127's
code with the same desktop; the walk's files were removed afterwards.
