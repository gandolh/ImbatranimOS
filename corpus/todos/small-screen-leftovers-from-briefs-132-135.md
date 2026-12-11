---
title: Small-screen leftovers the builders of briefs 132 to 135 saw and left alone
created: 2026-12-09
status: promoted
tags: [phone, touch, ui]
---

# Small-screen leftovers the builders of briefs 132 to 135 saw and left alone

Each was outside its brief's scope, so each was noted and left alone. None blocks the briefs still in `todo/`. Sort
them into briefs, or fold them into a later brief that already touches the same file.

- **A selected folder's icon vanishes** at every width, in the File Manager's list and its tree: the icon is
  `text-primary-container` on a `bg-primary-container` row (`apps/add-ons/file-manager/src/lib/entryPresentation.tsx`,
  `FolderTree.tsx`). This is a real contrast bug, not only a phone one. **Promoted to [brief 156](../briefs/done/156-a-selected-folder-keeps-its-icon.md).**
- **The shortcuts overlay's first row squeezes on a phone.** At 390 px, "Open the power menu" wraps to one word per
  line beside its three key badges, which run past the box (`ShortcutsOverlay.tsx`, `ShortcutList`). A row whose keys
  don't fit could put them under the description. **Promoted to [brief 158](../briefs/done/158-the-shortcuts-overlay-row-and-the-touch-tablet-file-dialog.md).**
- **Files on a phone:** the breadcrumb and the search field are still under 44 px, and at 360 px the crumbs truncate to
  "H…" (`Breadcrumb.tsx`, `SearchBox.tsx`). In the Places sheet the open folder can sit below the fold without being
  scrolled into view. **Promoted to [brief 159](../briefs/done/159-files-on-a-phone-keeps-crumbs-whole-and-touch-sized.md).**
- **Files on the desktop:** the icons view can still run a few px sideways at window widths just over a multiple of
  96 px, because the both-ways scroller lets the listing grow (`lib/fileSort.ts` with `FileManager.tsx`). **Promoted to [brief 161](../briefs/done/161-the-icons-view-never-scrolls-sideways.md).**
- **The file dialog on a touch tablet:** at 768x1024 its 340 px box shows about four 44 px rows and scrolls. A taller
  box on touch tablets would show more. **Promoted to [brief 158](../briefs/done/158-the-shortcuts-overlay-row-and-the-touch-tablet-file-dialog.md).**
- **The phone's notification sheet** has an empty row between its title and the Do Not Disturb row. **Promoted to [brief 157](../briefs/done/157-three-small-screen-bugs-the-sheet-row-the-armed-key-and-the-pinned-icon.md).**
- **For the owner's call on phone toasts** (stacked or one at a time, [research-phone-and-small-screens.md](../wiki/research-phone-and-small-screens.md)):
  since brief 134 a phone toast with two actions is 158 px tall, so four of them reach high up the screen. **Built as [brief 166](../briefs/done/166-the-touch-shell-one-toast-one-workspace-button-windows-maximised.md)** (the owner, 2026-12-11: one at a time; built 2026-12-11).
- **After a drag pins an icon, the layout doesn't rerun** (`Desktop.tsx` `place()` runs only on an icon-list or size
  change), so auto-placed icons can sit under the pinned one until a reload or resize (seen by brief 136's builder:
  Browser at y=96 over a pinned Terminal at y=100). **Promoted to [brief 157](../briefs/done/157-three-small-screen-bugs-the-sheet-row-the-armed-key-and-the-pinned-icon.md).**
- **If reading the clipboard fails, the Terminal's Paste key leaves an armed Ctrl or Alt armed**
  (`apps/add-ons/repl-interpreter/src/Terminal.tsx`, `paste()`), seen by brief 138's builder. **Promoted to [brief 157](../briefs/done/157-three-small-screen-bugs-the-sheet-row-the-armed-key-and-the-pinned-icon.md).**
- **Three copies of the touch-only media query** (`apps/core/src/shared/lib/touchOnly.ts` + `useMedia.ts`,
  `apps/add-ons/file-manager/src/hooks/useMedia.ts`, `apps/add-ons/repl-interpreter/src/hooks/useTouchOnly.ts`); the
  add-on boundary bans importing core's. One kit export could replace them. Seen by brief 138's builder. **Promoted to [brief 162](../briefs/done/162-one-touch-only-query-in-the-kit.md).**
- **The kit's form controls stay under 44 px on touch** (brief 142 covered Button, Toggle and Tab): `Input` 23-29 px,
  `Select` triggers 32 px, `Checkbox` 13 px, Settings' radio cards 40 px. The controller ruled on 2026-12-09 that they
  take the same touch floor, through the same inline query in `packages/ui`.
  Built as [brief 160](../briefs/done/160-the-kits-form-controls-take-the-touch-floor.md).
- **Hand-rolled controls still small on touch** (promoted to [brief 163](../briefs/done/163-five-hand-rolled-controls-take-the-touch-floor.md): Calendar, Notepad, Snipping Tool, System Log, Settings' find field, and [brief 164](../briefs/done/164-four-more-hand-rolled-controls-take-the-touch-floor.md): System Monitor, Code Editor, Terminal keys; seen by brief 142's builder): Calendar's Month, Week and Agenda
  (`Calendar.tsx`, 23 px), System Monitor's tabs (25 px) and its filter (`ProcessTable.tsx`, 16 px), the Code Editor's
  File, Edit and View (`MenuButton.tsx`, 25 px), Notepad's "start a new file" link (18 px), Snipping Tool's rows
  (35 px) and System Log's rows (39 px). Terminal's keys stay 41 px wide because `min-w-0 flex-1` skips the icon
  Button's width floor.
- **A fourth copy of the touch-only query**, in the kit's `Tooltip.tsx`, joins the three above. **Promoted to [brief 162](../briefs/done/162-one-touch-only-query-in-the-kit.md).**
- **Unselected folder icons are faint** (seen by brief 156's builder): `text-primary-container` on the plain
  surface measures 1.68:1 at 390x844 in Apricot dark, under the 3:1 a graphic needs. It is the theme's folder colour
  everywhere in Files, so the fix is a look call for the owner, not a bug fix. **Built as [brief 167](../briefs/done/167-the-apps-on-a-phone-code-editor-hands-over-calendar-opens-on-agenda-folder-icons-and-system-log.md)** (the owner, 2026-12-11: a darker shade that reaches 3:1; built 2026-12-11).
