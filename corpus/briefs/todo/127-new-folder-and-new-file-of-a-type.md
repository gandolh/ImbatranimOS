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
