# Brief 234: Saving through a link writes the file behind it

**Depends on:** none. Briefs 230, 235 and 236 come after this one, because they change the same files.

**Builder:** Opus: it changes where every save lands, and the check on the path must hold.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the review of `da265bbe`. Both points came from reading the code, and neither was reproduced. Line
numbers are from that day. Paths are under `apps/backend/src/modules/`.

## Context

**A save through a link replaces the link.** Many people keep one file and link to it, for example a dotfile in a
repository. Open the link in Notepad and save: the link becomes a plain file, and the file behind it keeps the old text.
`writeAtomically` stages beside the path as it was named and renames over it (`files/files.service.ts:822-843`, the rename
in 838), and a rename doesn't follow a link. An app from the Marketplace that was given the link can save once and then
not again, because what it was given is the file behind the link (`key`, line 270).

**An archive made onto a link.** `archive/archive.service.ts:1141-1160` opens the chosen name as it is, for a zip
(`archive/zip-writer.ts:20-21`) and for a tar. When a link has that name, the archive lands at the link's target.

## Decisions

All settled. None is open.

- **A save stages and renames at `key`, the real place of the file,** which `resolveSafe` has found and checked. The
  missing folders above it are made there too. The answer still names the path as the caller gave it.
- **The folder is looked at once more before the rename:** its real path has to be the one that was checked, as
  `parentAsChecked` (893-901) does for new files.
- **A link whose target is gone is replaced by the file, as today.** There is no file behind it to write.
- **An app that may only add files to a folder keeps its own way** (`placeNew`), with the path as it was named. That way
  refuses a linked folder, and it has to go on doing so.
- **An archive is never made onto a link.** A link at the chosen name, with a target or without, is a name that is taken:
  400, `"x.zip" is a link. Choose another name for the archive.` Files numbers its archives past every name in the folder,
  links included, so nobody meets this in ordinary use.

## Files you OWN

- `files/files.service.ts`: `writeFile`, `uploadFile`, `writeAtomically`; `files.service.write.spec.ts`,
  `files.service.spec.ts`
- `archive/archive.service.ts`: `compress`; `archive.service.spec.ts`
- `apps/backend/test/file-grants.e2e-spec.ts`: an app that saves twice through a link
- `corpus/log.md`

## Files you must NOT touch

- `resolveSafe`, `resolveSafeNoFollow`, `placeNew`, `files/file-access.ts`
- `archive/tar-listing.ts`, `zip-reader.ts`: brief 235 has them

## What to do

1. One failing spec for each: a save through a link to a file, one through a linked folder, an app's second save, an
   archive onto a link. One that can't be made to fail is dropped, and the outcome note says so.
2. The save, then the archive.
3. Specs for what stays: a link that leads out of the home is refused, a link without a target, the permissions of the
   file, the version for the next save.

## Acceptance

- In the running desktop: `ln -s ~/real/a.txt ~/a.txt` in the Terminal, then change `a.txt` in Notepad, in the Code Editor
  and in Paint with a picture. `ls -l` still shows the link, and the file behind it has the change. A second save asks
  nothing.
- "a symlinked assets folder gives nothing, and a link inside it is never written through"
  (`file-grants.e2e-spec.ts:448`) and the specs in `files.service.write.spec.ts` pass unchanged.
- An archive made onto a link answers 400, and the link and its target are as before.
- `npm run check` and the backend's `test:e2e` exit 0. Deploy step: `server`, the owner's.
