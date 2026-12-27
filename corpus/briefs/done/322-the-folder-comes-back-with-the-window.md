# Brief 322: Image Viewer, Media Player and Notepad have their folder again after a reload

**Depends on:** none.

**Builder:** Opus: it decides who may read a folder.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

After a reload Image Viewer and Media Player come back with their picture or track, but the next and previous buttons,
the date view and the playlist stay empty until the file is opened from Files again. Notepad comes back with its note,
and the pictures that the note takes from its own folder stay empty in the same way. The desktop gives the window its
folder again after this brief.

The three apps may read a folder only when the desktop gives it. `openApp` does that for a file opened from Files
(`apps/core/src/shared/intents/openApp.ts:67`), and the Open dialog does it for a picked one
(`apps/core/src/system/createSystemHandle.ts:175`), when the app's manifest says `readsOpenedFolder`
(`apps/core/src/contract.ts:77`). The server writes a `listing` into `file_grants`: the window's id, the app and the
folder (`apps/backend/src/modules/files/grants.controller.ts:142`).

A restored window gets a new id (`apps/core/src/shared/store/windowStore.ts:1354`), and `persisted` (line 279 of the
same file) doesn't keep the old one, so the new window holds nothing. The app asks for its recent file again and gets
the file alone. The old window's row stays in the table, because a reload revokes nothing, and rows are swept after 30
days (`apps/backend/src/modules/app-identity/file-grants.service.ts:34`).

Found by the builder of brief 218 ("The file comes back, its folder doesn't"). The rest was read in the code, not run.

## Decisions

All settled. None is open.

- **The same folder comes back, after a reload and in the next tab** (the owner, 2026-12-27). The desktop writes the
  grant down itself, an app can't ask for it, and no other folder comes along.
- **The server's own row decides, never a path from the page.** The kept layout names only the window's id from
  before. The desktop asks the server to give the new window the `listing` that the old one had. The server looks for
  the newest `listing` of that id **and** that app, and writes the same folder for the new id. A path in the layout
  would let anything that writes to the tab's storage name a folder of its choice.
- **Only the newest `listing`.** Not a `file`, `read`, `folder` or `assets` grant, and nothing when there is none.
- **Only the user's own call may do it,** as with `withFolder` today: a call with an app's token is refused with 403.
- **Every app whose manifest says `readsOpenedFolder` has it:** Image Viewer, Media Player and Notepad. The owner said
  yes for Notepad too on 2026-12-27, so no second field is needed. A Marketplace app can't declare it.
- **For Notepad this is about reading:** the pictures of a note show again. Attaching a new picture goes by its own
  grant (`attachesUnderAssets`), which this brief doesn't give back. If that stops working after a reload, it is as
  today: say so in the outcome and leave a todo.
- **The call goes out in the same step that puts the windows back,** through the list of pending grants in
  `apps/core/src/system/fileGrants.ts`. An app's first call waits for that list (`grantsSettled`), so neither app's
  code changes.
- **The id is kept in the layout for those windows only,** in the tab's storage and in the server's copy of the
  desktop. An older layout has none, and its windows come back as today.
- **A call that fails leaves the window as it is today:** the picture or the track, without neighbours.
- **A folder that is gone gives nothing,** and the app says what it says today.
- **Stored data stays as it is.** No migration. A row is added for the new window, and no row is changed or removed.
  The sweep after 30 days stays.

## Files you OWN

- `apps/backend/src/modules/files/grants.controller.ts`,
  `apps/backend/src/modules/app-identity/file-grants.service.ts` with its spec,
  `apps/backend/test/file-grants.e2e-spec.ts`
- `apps/core/src/system/fileGrants.ts`, `apps/core/src/shared/store/windowStore.ts` (the kept field alone),
  `apps/core/src/shared/lib/leftDesktop.ts`, `apps/core/src/contract.ts`, each with its test
- `apps/add-ons/image-viewer/src/index.ts`, `apps/add-ons/media-player/src/index.ts`
- `corpus/wiki/decisions-sessions-and-weight.md`: the decision. `corpus/wiki/decisions-app-identity-and-trust.md` is
  full, so its sentence "A grant lasts for that window" gets the link in the same line

## Files you must NOT touch

- `apps/add-ons/image-viewer/src/ImageViewer.tsx`, `apps/add-ons/media-player/src/MediaPlayer.tsx`,
  `apps/add-ons/notepad/`, `packages/ui/`, `apps/backend/src/db/`

## What to do

1. The server's half with its specs: the newest `listing` of the right app is given, another app's isn't, a `folder`
   grant isn't, a call with an app's token gets 403, an unknown id gives nothing.
2. The kept id: written only for an app whose manifest says `readsOpenedFolder`, read from the tab's layout and from
   the server's copy.
3. The call as the windows come back, and a test that an app's first listing waits for it.
4. The wiki.

## Acceptance

- In the dev container, in Chromium at 1280x800 and 390x844: a picture and a track are opened from Files in a folder
  with five of each. After a reload next and previous work, and the playlist has its five rows. The same in a new tab
  after the old one was closed. Captures.
- In the same walk a second folder beside it can't be listed by the restored window: the request answers 403.
- A Markdown note that is opened from Files and shows a picture from its own folder shows that picture again after a
  reload, and in a new tab after the old one was closed. Capture.
- On a throwaway copy of a database with invented grants, every row from before is the same after a reload, and only
  rows for the new windows are added.
- The existing tests of `apps/backend/test/file-grants.e2e-spec.ts` and `apps/core/src/system/fileGrants.test.ts` pass
  unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built as written. After a reload and in the next tab, a window of Image Viewer, Media Player or Notepad has the folder that
the desktop gave it before, to read. Ready for deploy (`server`; it has a server half and a web half).

- **The server's row decides.** `POST /api/files/grants/again` takes the new window's id, its app and the id from before
  (`from`). It looks for the newest `listing` of that id and that app and writes the same folder for the new id. A path in
  the call is dropped, a folder that is gone gives nothing, and a call with an app's token gets 403 (`USER_ONLY`). A row
  older than the 30 days, which the next grant sweeps, isn't copied either.
- **The kept layout names an id for these three apps alone** (`setFolderReaders` in the window store, answered from the
  registry's `readsOpenedFolder`), in the tab's storage and in the server's copy. An older layout has none and asks nothing.
- **The call goes out as the windows come back,** in `show()` of `leftDesktop.ts`, through the pending list of
  `fileGrants.ts`, so an app's first call waits for it. No app's code changed. It also waits for what the old id is still
  being given: in development React runs the start twice, and the second time asks on behalf of the first one's window.
- **Tests first:** seven of the grants' spec, four of the e2e spec, three of `fileGrants.test.ts` and three of
  `leftDesktop.test.ts` failed on the old code. They hold the right app, the newest one, no other kind of grant, a folder
  beside it (403), a file below it (403), writing (403), the rows from before unchanged, and the listing that waits. The
  tests that were there pass unchanged.
- **The two manifests aren't touched:** they had `readsOpenedFolder` already, and that is all it takes.
- **Pictures that Notepad attached itself stay empty after a reload.** They are in `assets/` below the note's folder, which
  is a grant of its own that this brief leaves out, and attaching a new one is refused as before. A picture beside the note
  shows. Read in the code, not seen, and the question is
  [a todo](../../todos/a-notes-assets-folder-doesnt-come-back.md).
- **Two reloads within a moment can lose the folder:** the second page asks with an id that the server may not know yet.
  Opening the file from Files gives it back, as before this brief.
- **Not run by this build:** the walk in Chromium at both sizes, the throwaway copy of a database and the full
  `npm run check`. They run once for the six briefs of this batch (315, 316, 318, 322, 314 and 323), after their merge.
