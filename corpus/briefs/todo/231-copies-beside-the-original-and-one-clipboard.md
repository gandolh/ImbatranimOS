# Brief 231: Copies beside the original, and one clipboard

**Depends on:** 230 and 236, which change `files.service.ts` and Files too.

**Builder:** Opus: a store that every window shares, and keys on the desktop that must not take a text field's.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the owner's answer of that day: a copy pasted into its own folder gets a number, and Files and the
desktop share what was copied. Line numbers are from that day.

## Context

- **Copy and paste in one folder does nothing.** Files says “x” is already here.
  (`apps/add-ons/file-manager/src/hooks/useFileClipboard.ts:30-36`).
- **Each window of Files has a clipboard of its own** (`useState`, line 19), so what is copied in one window can't be
  pasted in another. The desktop has none: no Copy, Cut or Paste in its menus
  (`apps/core/src/shared/components/desktop/DesktopContextMenu.tsx:64-102`, 152-165) and no keys for them
  (`Desktop.tsx:204-231`).

## Decisions

All settled. None is open.

- **The server picks the number.** `POST /files/copy` takes `numbered: true` and then uses the first free name of
  `numberedName` (`apps/backend/src/modules/files/numbered-name.ts`), as archives and the Trash do: `notes (2).txt`,
  `v1.2 (2)` for a folder. The name is taken with a step that fails when it exists, so two pastes at once get two names.
  The rights of an app that calls are checked for that name.
- **Only a copy into its own folder is numbered.** A name that is taken in another folder fails as today, and nothing is
  replaced. Cut and paste in one folder does nothing, as today.
- **A copy of `notes (2).txt` is `notes (2) (2).txt`,** as an archive or the Trash would name it.
- **The clipboard is one small store in the kit,** `packages/ui/src/lib/fileClipboard.ts`, with the root, the entries, and
  copy or cut. It uses React's `useSyncExternalStore`, because the kit has no store library. The desktop's page has one
  kit, so all windows and the desktop share it.
- **Another root:** "Paste" is off there, because a copy can't cross. Changing the root no longer empties the clipboard.
- **After a move it is empty,** except for what could not be moved. A reload empties it. The computer's own clipboard isn't
  touched.
- **On the desktop:** "Paste" in the background's menu under "New", "Cut" and "Copy" in an icon's menu above "Rename…",
  and Ctrl+C, Ctrl+X and Ctrl+V under the same rule for the focus as Delete (`forDesktop`, `Desktop.tsx:206-210`). Ctrl+V
  works with no icon selected.
- **After a paste** the folder it came from, the folder it went to and the desktop are read again. A paste in Files into
  the desktop's folder shows there at its next look, within 15 seconds.

## Files you OWN

- `apps/backend/src/modules/files/dto/files.dto.ts` (`CopyDto`), `files.controller.ts`, `files.service.ts` (`copy`), specs
- `packages/ui/src/lib/fileClipboard.ts` (new) with its test, `packages/ui/src/index.ts`,
  `apps/core/src/modules/marketplace/sharedKit.ts`
- `apps/add-ons/file-manager/src/`: `useFileClipboard.ts`, `pasteBatch.ts`, `filesApi.ts`, `filesQueries.ts`,
  `FileManager.tsx` where it uses the clipboard, their tests
- `apps/core/src/shared/components/desktop/`: `Desktop.tsx`, `DesktopContextMenu.tsx`, `desktopActions.ts`, `Desktop.test.tsx`

## Files you must NOT touch

- `verbKeys.ts`: Files' keys stay
- `desktopStore.ts`, `trash.service.ts`

## What to do

1. The copy with a number in the backend, with specs: a file, a folder, a hidden file, two at once, a full disk.
2. The store, then Files on it. Its toolbar and its words stay as they are.
3. The desktop: the menus, then the keys.

## Acceptance

- In the running desktop: Ctrl+C and Ctrl+V twice on `notes.txt` gives `notes (2).txt` and `notes (3).txt`. The same with a
  folder, whose content is complete.
- Copy in one window of Files and paste in a second one. Cut an icon on the desktop and paste it in Files, and it leaves
  the desktop at once. Copy in Files and paste on the desktop.
- With the cursor in a text field, or text selected in a window, Ctrl+C and Ctrl+V do what the browser does.
- The existing tests of `pasteBatch`, `verbKeys` and `Desktop` pass, apart from the one sentence that goes.
- `npm run check` and the backend's `test:e2e` exit 0. Deploy step: `all`, the owner's.
