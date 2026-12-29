# Brief 351: A very long name leaves Files' toolbar and columns in place

**Blocked by:** the owner's yes to its drawing on the design board

**Depends on:** none. Not beside 344, which changes the same test file.

**Builder:** Sonnet: a cut name in three places, and fixed widths for one table.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

One very long file name can push the buttons of Files out of its window, and the columns Size and Modified out of the
list. Files will cut such a name with "…" and show the whole of it in a tooltip. The buttons and the columns stay
where they are.

From the todos `what-the-briefs-of-2026-12-28-left` and `what-the-drawings-of-27-december-found-beside`. Both faults
were seen in the built desktop, with a name of 200 letters.

**The toolbar.** With one entry on the clipboard, the Paste button writes its whole name
(`apps/add-ons/file-manager/src/FileManager.tsx:962-976`). Trash, Refresh, the hidden files, the view and the preview
then leave the window until something else is copied. The status line at the foot writes the same name, also without a
limit (`:1317`).

**The details view.** The phone's table has a fixed layout and cuts the name
(`apps/add-ons/file-manager/src/components/FileList.tsx:99`, `:334`). The wide one has neither (`:121-128`, `:251`),
so the longest name decides the width of its column. The icons view already cuts a name after two lines, with the
whole name in its tooltip (`apps/add-ons/file-manager/src/components/FileGrid.tsx:97`).

## The drawing

One sheet, a screen of 1280x800, today beside the proposal, light and dark, in both themes (Apricot and Classic).
Under 600 px of screen Files has its phone layout, which cuts the name already, so 390x844 isn't drawn. The windows of
Files:

1. **1000 px wide, the details view,** with ten entries: ordinary names, one of about 45 letters ("Minutes of the
   garden club, spring 2027.docx"), and one of 200 letters without a space. The long one is selected.
2. **680 px wide, the window's first size,** the same folder. This picture also shows what happens to the name of 45
   letters: it takes more than one line today and is cut to one in the proposal.
3. **The same window with the long name being renamed.**
4. **The toolbar with something copied, at 1000 px and at 680 px:** a short name, the name of 200 letters, and "3
   items". The status line at the foot is in the picture.
5. **480 px wide, the smallest window,** with the long name copied: the button says "Paste" alone.

## Decisions

All settled. None is open.

- **A name is cut at its end with "…", on one line,** as the phone's rows do and as Explorer and GNOME Files do. The
  whole name is in the `title`, as in the icons view.
- **The wide table gets the fixed layout.** The icon, Size, Modified and the five small buttons have the widths they
  have today in a folder of short names, and the name has the rest. Today those widths come from the content, about
  32, 80, 128 and 124 px, so the written `w-6` and `w-20` would cut the icon and the buttons. Measure them first.
- **The name's column never gets under 96 px.** In a narrower list the table keeps its width and the list scrolls
  sideways, which it can do today.
- **The name on the Paste button** is at most 200 px wide and gets narrower before any other button does. The other
  buttons don't shrink.
- **Under 640 px of toolbar the button says "Paste" alone,** and its tooltip has the rest, in the words of the phone's
  button (`FileManager.tsx:899`). It has that tooltip at every width.
- **"3 items" is never cut.**
- **The status line is one line, cut at its end,** so what it says of the folder comes first and stays.
- **What a screen reader hears stays the whole name.**

## Files you OWN

- `apps/add-ons/file-manager/src/FileManager.tsx` (the Paste button of the wide toolbar and the clipboard's part of
  the status line)
- `apps/add-ons/file-manager/src/components/FileList.tsx`
- `apps/add-ons/file-manager/src/FileManager.test.tsx`, `apps/core/e2e/files.spec.ts`

## Files you must NOT touch

- `apps/add-ons/file-manager/src/components/FileGrid.tsx`, `apps/add-ons/file-manager/src/components/FolderTree.tsx`,
  `packages/ui/`
- The phone's toolbar and `CompactRow`

## What to do

1. Tests in `apps/core/e2e/files.spec.ts`, seen to fail in a browser: a folder with a name of 200 letters, in a window
   of 1000, 680 and 480 px. Size and Modified are inside the list, and with the long name on the clipboard every
   button of the toolbar is inside the window. They clean up what they make.
2. Tests in `apps/add-ons/file-manager/src/FileManager.test.tsx`: the button's tooltip has the whole name, for a copy
   and for a cut, and "3 items" for several.
3. The table, then the toolbar and the status line, as drawn.

## Acceptance

- The built pages are captured beside the approved drawing, and the outcome names every difference.
- In a folder of short names every column starts at the same place as before, in both themes, to the pixel.
- The five small buttons of a row can be reached and pressed with the long name in it, and the renaming field is as
  wide as its column.
- A folder of 5,000 entries scrolls as before: the rows keep their height, and the last one can be reached.
- The browser tests of Files pass at all four sizes. `npm run check` exits 0. Deploy step: `server`, the owner's.
