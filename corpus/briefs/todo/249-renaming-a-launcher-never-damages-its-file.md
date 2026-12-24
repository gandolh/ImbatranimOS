# Brief 249: Renaming a launcher never damages its file

**Depends on:** none.

**Builder:** Sonnet: one condition and its test.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Renaming a launcher on the desktop reads its file as text and writes the whole text back. If the file isn't UTF-8, the
letters the server couldn't read are lost for good.

`renameOnDesktop` gets `/files/content` and puts it back with the new name in it
(`apps/core/src/shared/components/desktop/desktopActions.ts:59-73`). The answer says with `utf8` whether the text is
whole, and nothing looks at it. The desktop writes its own launchers in UTF-8, so such a file would have to come from
outside, for example from an old Linux home. Read in the code, not seen.

`writeLauncher` in `apps/core/src/shared/components/desktop/desktopFolder.ts:113-124` writes only new files under a
free name, so it can't damage one.

## Decisions

All settled. None is open.

- **A launcher whose text isn't whole is not renamed, and nothing is written.** The desktop entry format asks for
  UTF-8, so there is no right way to write the new name into an old encoding.
- **`renameOnDesktop` throws, and the desktop shows the sentence it has:** Could not rename "X".
  (`apps/core/src/shared/components/desktop/Desktop.tsx:184`). No new word.
- **A server that doesn't say `utf8` is taken to have sent text,** as Notepad does
  (`apps/add-ons/notepad/src/api/notepadApi.ts:33`).
- **Stored data stays as it is:** the file isn't touched, and other launchers are renamed as today.

## Files you OWN

- `apps/core/src/shared/components/desktop/desktopActions.ts`, and a new test file beside it

## Files you must NOT touch

- `apps/core/src/shared/components/desktop/Desktop.tsx`, `apps/core/src/shared/components/desktop/desktopFolder.ts`,
  the backend

## What to do

1. A failing test: the answer has `utf8: false`, the rename throws, and no `PUT` goes out. A second one: with `utf8:
   true` the `PUT` has the text with only the name changed.
2. The condition.

## Acceptance

- In the running desktop, a launcher file with the byte `E3` in its `Comment` gives the sentence above when it is
  renamed, and `cmp` finds the file as it was.
- A launcher that the desktop made is renamed as before, with the same bytes apart from the name.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
