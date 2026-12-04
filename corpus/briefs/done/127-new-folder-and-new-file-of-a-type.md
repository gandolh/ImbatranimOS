# Brief 127: New folder and New file of a type, on the desktop and in Files, and desktop items rename and go to the Trash

**Depends on:** brief 126.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: one menu shared by the desktop and Files, a submenu in the kit's menu, and blank files checked in
the apps that open them.

Filed 2026-12-02.

## Context

The owner, 2026-12-02: "The right click -> new file and choosing file types might be usefull too." The same message
asks to "create directories on desktop".

What the code does today:

- **Files' background menu has four creation rows** ([buildMenuItems.tsx](../../../apps/add-ons/file-manager/src/lib/buildMenuItems.tsx)):
  - "New File…" asks for a whole name, extension included, and makes an empty file, which it then opens;
  - "New Folder" opens a dialog titled "New Folder", with a "Folder Name" field and the placeholder "e.g. new-folder";
  - "New Spreadsheet" and "New Document" appear only when some app opens `.xlsx` or `.docx`. They write the blank files
    in [newFileTemplates.ts](../../../apps/add-ons/file-manager/src/lib/newFileTemplates.ts) and open them.
- **The desktop's menus have nothing for files.** The background menu
  ([DesktopContextMenu.tsx](../../../apps/core/src/shared/components/desktop/DesktopContextMenu.tsx)) has the widgets and
  "Change wallpaper". The icon menu has "Open" and "Auto-arrange icons".
- **The kit's menu has no submenu.** [ContextMenu.tsx](../../../packages/ui/src/components/ContextMenu.tsx) takes items,
  separators and custom rows, and it is built on Base UI's `Menu`. Its props are a contract that imbatranim-apps
  vendors.
- **Apps say which files they open.** Built-ins declare `opens` in their manifests (Notepad: `txt`, `log`, `md`,
  `markdown`). imbatranim-apps' descriptors declare it for the catalog's apps: Docs `docx`, Sheets `xlsx`, `xls`,
  `csv`, Slides `pptx`, CAD `dxf`, `dwg`, PDF `pdf`.
- **Add-ons import only types from core.** Core's barrel is type-only for them
  ([index.ts](../../../apps/core/src/index.ts)), while the kit's values are shared by core and the add-ons alike.

## Decisions

All settled. None of them is open.

- **One "New" item with a submenu,** copying Windows' New and GNOME's New Document. Both the desktop's background menu
  and Files' background menu get it. Its rows, in order:
  - Folder…
  - one row for each file type an installed app opens;
  - one row for each of the owner's templates in `~/Templates`;
  - Empty file…
- **The built-in types,** each shown only when an installed app opens its extension. That is when `resolveOpener`
  answers `declared` or `override`, the test `newFileOpener` uses today.

  | Row | Extension | Blank file |
  |---|---|---|
  | Text document | `.txt` | empty |
  | Markdown document | `.md` | empty |
  | Document | `.docx` | the blank Files ships today |
  | Spreadsheet | `.xlsx` | the blank Files ships today |
  | Presentation | `.pptx` | a minimal 16:9 package with one slide, written by the builder |
  | CAD drawing | `.dxf` | a minimal empty ASCII DXF: a header and an empty `ENTITIES` section |

  The builder opens the `.pptx` in Slides and the `.dxf` in CAD, both from the catalog in the dev container. If either
  app refuses its blank, that row is left out and the outcome says why.
- **The owner's templates come from `~/Templates`,** XDG's templates directory, which GNOME's New Document reads. Each
  file directly in it is a row, labelled with its name minus the extension, and choosing it copies the file into place
  (`POST /files/copy`). With no folder or an empty one there are no rows. The OS neither creates nor fills it.
- **The type list lives in the kit:** `packages/ui/src/lib/newFileTypes.ts`, moved from Files'
  `newFileTemplates.ts`. It is a pure function of an opener test and the templates listing, so core and Files both call
  it, and the `SystemHandle` doesn't change. The exports are additive, so `SHARED_KIT_VERSION` stays 1.
- **The kit's menu items take an optional `submenu: ContextMenuItem[]`,** drawn with Base UI's `Menu.SubmenuRoot` and
  `Menu.SubmenuTrigger`. The prop is additive. On a phone the submenu opens on a tap, its rows are 44 px under 600 px
  (brief 96's rule), and it scrolls within the space it has.
- **A row asks for the name, then creates.** A small dialog (the kit's `usePrompt`) opens with the default name filled
  in and the part before the extension selected: "New folder", "New text document.txt", "New document.docx". If the
  kit's prompt can't select a part, it gains an optional prop for that, also additive. A taken name gets " 2", " 3",
  as `uniqueNewFileName` does today.
  - A folder is created and stays closed.
  - A new file, or a template's copy, then opens in its app, as Files opens a new spreadsheet today.
  - "Empty file…" asks for a whole name and makes an empty file, which is today's "New File…".
- **The desktop's background menu, in GNOME's order:** New, a separator, the widgets (when there are any), a
  separator, "Open in Files" (which opens `~/Desktop`), "Change wallpaper".
- **The desktop's item menu gains two rows:**
  - "Rename…" (F2) uses `POST /files/move`.
  - "Move to Trash" (Delete) uses the delete Files uses, which moves to the Trash on the home root.

  Renaming a launcher changes its `Name=` and keeps its file name, as GNOME's desktop does, so its position stays.
- **Labels are in sentence case,** the desktop menu's style today. The unslop todo's call 3, on title case in menus,
  is the owner's to make; if the owner keeps title case, that pass changes these labels with the rest.
- **Files' own New Folder dialog goes.** The shared prompt replaces it, and that takes the unslop row for
  `Folder Name` with it.

## Files you OWN

- [ContextMenu.tsx](../../../packages/ui/src/components/ContextMenu.tsx) (the `submenu` prop) and its tests;
  [PromptDialog.tsx](../../../packages/ui/src/components/PromptDialog.tsx) (only if it needs the selection prop)
- `packages/ui/src/lib/newFileTypes.ts` (new) and its export, with tests; the blank `.pptx` and `.dxf` bytes
- [DesktopContextMenu.tsx](../../../apps/core/src/shared/components/desktop/DesktopContextMenu.tsx),
  [Desktop.tsx](../../../apps/core/src/shared/components/desktop/Desktop.tsx) (F2, Delete and the menu handlers)
- File Manager: [buildMenuItems.tsx](../../../apps/add-ons/file-manager/src/lib/buildMenuItems.tsx), its New
  handlers in `FileManager.tsx`, and `newFileTemplates.ts`, which goes, with their tests
- Corpus: [todos/unslop-the-ui.md](../../todos/unslop-the-ui.md) (mark the `Folder Name` row as taken by this brief),
  [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md), [status.md](../../wiki/status.md), [log.md](../../log.md)

## Files you must NOT touch

- `apps/backend/`, other repos (imbatranim-apps syncs the kit later; nothing there has to change).

## Steps

1. Before shots of the desktop menu and of Files' background menu: 1280x800 Apricot light and 390x844 Apricot dark.
2. The kit's `submenu`, with tests that open it by pointer, by keyboard (ArrowRight) and by tap.
3. `newFileTypes.ts`, with tests:
   - each row appears only when an opener exists;
   - the templates are listed;
   - unique names;
   - the blanks are valid (the `.docx`, `.xlsx` and `.pptx` unzip, and the `.dxf` holds its sections).
4. The desktop's menus: New, Open in Files, Rename… and Move to Trash, with F2 and Delete on a selected icon.
5. Files' background menu takes the shared New item.
6. Walk in the dev container with Docs, Sheets, Slides and CAD installed from the catalog, and one file in
   `~/Templates`. On the desktop and in Files, make one of each row, and check that each new file opens in its app.
   Rename a folder and a launcher, and move one to the Trash and restore it. At 390x844, open the submenu by a long
   press and then a tap.
7. After shots, the same two menus.

## Acceptance

- [ ] The desktop and Files offer the same New submenu; each built-in row shows only with its app installed; a
      `~/Templates` file is offered and copied.
- [ ] Every new file opens in its app, including the `.pptx` and `.dxf` blanks, or the outcome names the one left out
      and why.
- [ ] Rename and Move to Trash work on desktop items; a launcher's rename keeps its file name and position.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.
- [ ] The outcome names the kit commit imbatranim-apps should sync to; `SHARED_KIT_VERSION` stays 1.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy; then `kit:sync` in imbatranim-apps when convenient.

## Owner decisions

- Asked 2026-12-02 (owner): "The right click -> new file and choosing file types might be usefull too." Which types
  appear, where the list comes from, and the menu's order and wording are the controller's calls, from Windows' New
  menu and GNOME's Templates.

## Outcome (2026-12-04)

Built in `be789654` (1.506.0) to `89954d4f` (1.514.0), corpus pages in the closeout commit. Ready for deploy.
imbatranim-apps' `kit:sync` should take `c671ba07`, the last commit that touches `packages/ui`. `SHARED_KIT_VERSION`
stays 1: every kit change is additive (`ContextMenuItem.submenu`, `PromptOptions.select`, the `newFileTypes` exports;
`blankFile` also takes `null`).

- **Kit:** a `ContextMenu` row takes `submenu` (Base UI's `Menu.SubmenuRoot`: hover, ArrowRight or a tap; 44 px rows
  under 600 px; it scrolls in the space it has). `PromptDialog` takes `select`. `lib/newFileTypes.ts` holds the rows,
  `uniqueName`, `nameProblem`, `askNewItem` and `blankFile`; `lib/newFileBlanks.ts` holds the blanks (the `.docx` and
  `.xlsx` Files shipped, a 16:9 one-slide `.pptx`, an R12 ASCII `.dxf`) and loads on first use. Files'
  `newFileTemplates.ts` is gone.
- **Desktop:** the background menu is New, the widgets, Open in Files, Change wallpaper; the item menu is Open,
  Rename…, Move to Trash, Auto-arrange icons. F2 and Delete act only when the desktop had the last press or an icon has
  the focus, so Delete in a window never trashes an icon. A launcher's rename rewrites `Name=` (`withLauncherName`).
- **Files:** one New row replaces New File…, New Folder, New Spreadsheet and New Document; the toolbar's New Folder
  uses the shared prompt, and Files' own New Folder dialog went.
- **The owner's to overrule (controller's calls):** the desktop's Move to Trash doesn't ask first (a notification names
  what moved, and the Trash restores it); template rows show in Files only on the home root, where `~/Templates` is,
  since `/files/copy` works within one root.

Walk (dev container, Playwright; Docs, Sheets, Slides, CAD and PDF installed from the catalog; `~/Templates/Meeting
notes.md` made for the walk). On the desktop and in Files (Home > Desktop > Games) each of the nine rows made its item,
and each prompt opened focused with the stem selected ("New folder" 0-10, "New text document.txt" 0-17, "Meeting
notes.md" 0-13). Folders stayed closed. `.txt`, `.md`, `.log` and the template's copy opened in Notepad, `.docx` in
Docs, `.xlsx` in Sheets, the `.pptx` in Slides ("Slide 1 of 1") and the `.dxf` in CAD (an empty drawing, the command
line ready); no row was left out. F2 renamed a folder. The Calculator launcher, renamed through its menu row to "Calc
127", kept `calculator.desktop` and its place (moved 0, 0) with `Name=Calc 127` in the file, then was renamed back.
Delete after a press in Notepad's window left the selected icon alone; Delete on a text file sent it to the Trash, and
restoring brought it back. At 390x844 touch a long press opened the desktop menu, a tap on New its submenu (nine rows,
44 px each), and a tap on Folder… the prompt, focused. Then the walk's files, the template and its folder and the
walk's Trash entries were deleted. The phone grid at 390x844, which this brief did not change: the clean desktop has
40 icons in five columns, the fifth from x 328, so its furthest right edge is 408 px and XTerm, Games and notes.txt
pass the screen's edge (the page stays 390 wide and clips them); with the walk's 9 items (49 icons) the grid was laid
out in four columns and its furthest right edge was 390 px. The item count decides whether the fifth column appears.

Shots (scratch, not committed), read: before and after, the desktop menu and Files' background menu at 1280x800
Apricot light and 390x844 Apricot dark (the account's mode was set to Dark for them and put back to Light). Files has
no long-press handler and relies on the browser's `contextmenu`, which Android sends on a long press and headless
Chromium does not, so at 390 the shots send that event at the press point.

Findings the brief did not name:

- **`PUT /files/content` refuses empty content** (`@IsNotEmpty` on `WriteContentDto.content`), so Text document,
  Markdown document and Empty file… failed; Files' old New File… failed the same way. Every new file is now uploaded
  (`cf55f578`). Notepad saves through that route too, so saving a file emptied in Notepad may fail as well: not
  checked here, and the backend was not touched.
- **A prompt opened in a menu row's own click lost focus** (fixed in `c671ba07`): the context menu works out where to
  return focus before the row's dialog exists, then takes focus back a few ms after the dialog's field got it, so the
  typing went to the icon or the Files listing. `askNewItem` and the desktop's rename wait one task first. Any other
  menu row that opens a kit dialog straight away has the same trap; the kit menu's focus return was not changed.
- **The dev container had Base UI 1.6.0** (the repo pins 1.9.0 since 1.293.0). On 1.6.0 a menu with no trigger takes
  its submenu's opening for a sibling's and closes. The walk swapped `@base-ui/react` 1.9.0, `@base-ui/utils` 0.5.0,
  `reselect` 5.3.0 and `use-sync-external-store` 1.7.0 into the container only; `ed9c7ad3` adds tests that the menu
  stays open on 1.9.0. The image's lockfile is still stale.
- Core's `sharedKit.ts`, outside this brief's files, lists the new kit values, as its type requires. Files'
  write-content mutation and API call went with their last user.

Checks, after `89954d4f`, one by one in place of `npm run check` (whose lint uses every core): `npx eslint .
--concurrency=2` exit 0 (0 errors, 419 warnings; two workers because `--concurrency=auto` peaked at 9.7 GB),
`npm run typecheck` 0, `npm run format:check` 0, `npm run check:conventions` 0, `npm run test` 0; `bash corpus/lint.sh`
OK. An earlier `npm run check` failed in format:check on `Desktop.tsx`'s import (fixed in `89954d4f`) and in lint on an
internal worker timeout. Not checked: Classic dark, a real phone.
