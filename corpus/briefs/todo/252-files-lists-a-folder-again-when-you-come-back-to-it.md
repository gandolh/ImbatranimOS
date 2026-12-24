# Brief 252: Files lists a folder again when you come back to it

**Depends on:** none.

**Builder:** Sonnet: one query option and one window event, shown first.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A file made in the Terminal didn't show in Files until Refresh was clicked, also not in a new window. It was seen
once, by the builder of brief 235.

The code explains both halves. Read, not run:

- Files keeps each folder's list for 30 seconds and doesn't ask again in that time (`staleTime` in
  `packages/ui/src/queryClient.ts`, and `useDirectoryQuery` in
  `apps/add-ons/file-manager/src/queries/filesQueries.ts:29-35` sets nothing of its own). All windows share that list,
  so a new window shows the old one.
- An open window never asks again by itself. `refetchOnWindowFocus` is off, and it would only hear the browser's
  window anyway. Only Files' own changes and the Refresh button ask
  (`apps/add-ons/file-manager/src/FileManager.tsx:683-685`).

The desktop's own icons have this solved with a look every 15 seconds and when a window closes
(`apps/core/src/shared/components/desktop/useDesktopFolder.ts`).

## Decisions

All settled. None is open.

- **`useDirectoryQuery` gets `staleTime: 0`.** A folder that is opened shows the kept list at once and reads it again
  behind that. It costs one small request for each folder that is opened.
- **When the Files window comes to the front, it reads the folder it shows again,** through the system's `focus` event
  (`packages/ui/src/system.ts:522`). That is the moment when somebody comes back from the Terminal.
- **No look every few seconds and no file watch.** The desktop's page settled "No file watch"
  (`corpus/wiki/decisions-desktop.md`), and a list that moves under the pointer would be worse than a late one.
- **The list inside an archive stays as it is:** an archive doesn't change while it is open.
- **The place in the list and the selected rows stay.** An answer that is the same changes nothing, because the query
  keeps the old objects then.
- **Stored data stays as it is:** this only reads.

## Files you OWN

- `apps/add-ons/file-manager/src/queries/filesQueries.ts` (`useDirectoryQuery`),
  `apps/add-ons/file-manager/src/FileManager.tsx`, `apps/add-ons/file-manager/src/FileManager.test.tsx`

## Files you must NOT touch

- `packages/ui/`, `apps/core/`, the other queries

## What to do

1. Show it first: a test with the desktop's real `staleTime` of 30 seconds, as the one in "asks for the Trash with
   every file" has it. The second answer has one file more. A second window opened at once lacks it, and so does the
   first one after `focus`. If neither fails, stop and write why, and change nothing.
2. The option, then the event. An event while a list is being read starts no second read.

## Acceptance

- In the running desktop: open Files, `touch` a file in the Terminal, click on the Files window. The file is there
  without Refresh. The same with a second Files window opened within 30 seconds.
- With 200 files in the folder, some of them selected and the list scrolled down, a click to another window and back
  leaves the selection and the place as they were.
- Opening a folder sends one request for its list, and a click on a row or a button inside Files sends none. The
  network list shows it.
- The existing tests of Files pass unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
