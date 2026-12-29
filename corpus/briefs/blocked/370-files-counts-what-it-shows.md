# Brief 370: Files counts what it shows

**Blocked by:** the owner's yes to its drawing on the design board

**Depends on:** none. Not beside another brief that changes `FileManager.tsx`.

**Builder:** Sonnet: one number, with its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

The bar at the foot of Files says "9 items" under seven rows, because it counts the hidden folders too. The number
will be what the window shows.

From the todo `files-can-keep-an-error-after-an-ended-sign-in`, its line about the count. Seen on 2026-12-27 in a walk
of the production build.

The status bar writes `entries.length` (`apps/add-ons/file-manager/src/FileManager.tsx:1314`), which is everything the
server listed. The window has the shown ones beside it, `visibleEntries` (line 675), and the number of hidden ones,
`hiddenCount` (line 682).

## Decisions

All settled. None is open.

- **The number is what the window shows,** as Explorer and GNOME Files count: "7 items" with hidden files off, "9
  items" with them on.
- **Nothing is said about hidden ones in the bar.** A folder with nothing but hidden items says so in the list already
  ("2 hidden items, nothing else here", line 1223). The bar has "0 items" there.
- **The same inside an archive,** which goes through the same list.
- **The rest of the bar stays:** what is selected, the clipboard, and the search's own count.

## Files you OWN

- `apps/add-ons/file-manager/src/FileManager.tsx`: the one expression
- `apps/add-ons/file-manager/src/FileManager.test.tsx`

## Files you must NOT touch

- `apps/add-ons/file-manager/src/components/`, `apps/add-ons/file-manager/src/hooks/`, `packages/ui/`

## What to do

1. Wait for the yes to the drawing.
2. Write the tests and see them fail: seven shown and two hidden give "7 items", and "9 items" after Show hidden
   files. One shown gives "1 item". Only hidden ones give "0 items". An archive with a hidden file in it counts the
   same way.
3. The expression.

## Acceptance

- The tests of step 2 pass, and the other tests of `FileManager.test.tsx` pass. If one of them expects the old number,
  the outcome names it.
- In the dev container the number under the list is the number of rows, in the details view and in the icons view,
  with hidden files off and on.
- Captures beside the approved pictures. The outcome names every difference.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## The drawing

Today beside the proposal, at 1280x800 and 390x844, light and dark. It can stand on one sheet with the other Files
drawings. A made-up home with seven folders and files, and two hidden ones, `.config` and `.notes`.

- **Hidden files off:** seven rows, "9 items" today and "7 items" proposed.
- **Hidden files on:** nine rows and "9 items" in both.
- **One row selected, hidden files off:** "7 items · 1 selected".
- **A folder with nothing but the two hidden ones:** the list's own sentence, "2 items" today and "0 items" proposed.
