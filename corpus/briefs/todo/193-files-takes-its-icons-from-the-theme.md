# Brief 193: Files takes its folder and file icons from the theme

**Depends on:** 189 and 191.

**Builder:** Sonnet: one table of names, two additions to a route, and three places that draw.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22, after the owner answered its open questions the same day. Calls marked (planner) are Claude's. Line
numbers are from that day.

## Context

With Fluent or WhiteSur chosen, the apps change and the folders don't: Files and the desktop draw line icons for
folders and file types. This brief takes those from the theme too.

Three places choose them today: `apps/add-ons/file-manager/src/lib/entryPresentation.tsx:16-34`,
`apps/add-ons/file-manager/src/components/PreviewPane.tsx:19`, and
`apps/core/src/shared/components/desktop/entryGlyph.ts:22`. Fluent and WhiteSur hold all 21 of the folder and file
type names the research looked for ([section 5](../../wiki/research-linux-icon-themes.md)).

The route from brief 189, `GET /api/linux-apps/theme-icon`, needs two additions for this:

- It always asks for 128 px. Both themes have separate, simpler drawings for 16 to 24 px, and Files draws its list at
  about that size.
- `application-pdf` finds an app's icon in both themes, because their app folders come first in `index.theme`.

## Decisions

All settled. None is open.

- **Our own set keeps the line icons** (planner). Our pack gets no drawings for folders or file types.
- **A name the theme lacks shows today's line icon**, as an app's missing icon shows ours (owner's rule of
  2026-12-22).
- **The app asks its handle for the address** (planner). `system.appearance` gets one optional function that takes
  names in order and answers an address, or null under our own set. It is optional, so an app on an older desktop
  checks for it, as with `system.sound`. The kit's minor version goes up.
- **Names come from the file's extension**, first the exact type, then the general one (`application-pdf`, then
  `x-office-document`). One table in the kit serves Files and the desktop.
- **A listing asks for each icon once**, not once for each row.
- **The route takes `size`:** 16, 24, 32, 48 or 128, and 128 when it is left out. Any other value is a 400. The page
  asks for the size it draws at, and the drawings are SVG, so a sharper screen needs no other one.
- **The route takes `kind`:** `app`, which is what it does today, or `file`. With `file` the lookup tries the folders
  whose `Context` is `MimeTypes` or `Places` first, for every name, and the others after them.
- **Folder icons follow the mode only if the theme's variants differ there.** The app icons don't. Look at both first.

## Files you OWN

- `packages/ui/src/system.ts`, a new table in `packages/ui/src/lib/`, and the kit's version and notes
- `apps/backend/src/modules/linux-apps/`: `icon-themes.ts`, `themeIcon` in `linux-apps.service.ts`, the `theme-icon`
  route in `linux-apps.controller.ts`, and their specs
- `apps/core/src/system/createSystemHandle.ts`, `apps/core/src/shared/components/desktop/entryGlyph.ts`,
  `apps/core/src/shared/components/desktop/Desktop.tsx`
- `apps/add-ons/file-manager/src/`: `entryPresentation.tsx`, `PreviewPane.tsx`, the list, the grid and the search
  results
- `corpus/todos/`

## Files you must NOT touch

- The rest of `apps/backend/`, `packages/ui/src/appIcons/`
- imbatranim-apps. It takes the new kit when it next updates.

## What to do

1. Write the table, with the names of the 21 icons and the extensions the two lists above already know.
2. Add `size` and `kind` to the lookup and the route. The kept answers go by all four: theme, names, size and kind.
3. Add the function to the handle, and draw the icon where the three places draw theirs.
4. Check a selected row, where today's folder icon changes colour. A theme's icon has its own colours and must stay
   visible there.

## Acceptance

- Captures of Files as a list, a grid and with the preview open, and of the desktop, in the three sets, light and
  dark.
- A folder with 2,000 files asks for each icon once. Give the number of requests.
- With our own set, Files looks as it does today, pixel for pixel.
- With both themes installed in the dev container, a PDF shows the document and not an app, and the list's icons are the
  themes' small drawings.
- Without `size` and `kind` the route answers what it did before.
- `npm run check` exits 0.
