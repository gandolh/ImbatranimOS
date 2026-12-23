# Brief 236: Files says what is wrong with a name or a place

**Depends on:** 234, which changes `files.service.ts` too. Briefs 230 and 231 come after this one.

**Builder:** Sonnet: five small repairs, each with its own test.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the review of `da265bbe`. The first four came from reading the code, and none was reproduced. The
fifth was checked. Line numbers are from that day. Backend paths are under `apps/backend/src/modules/files/`.

## Context

1. **A name over 255 bytes answers 500.** Linux takes no longer one, and the desktop then says only that something failed.
   The path is looked up first, and any error but "not there" goes through (`files.service.ts:231-246`).
2. **A file named `..foo` can't go to the Trash,** nor come back from it. The check for a path that climbs out looks at the
   first two dots only (`trash.service.ts:157`, 254).
3. **Moving or copying a folder into itself through a link answers 500.** The two paths are compared as they were named
   (`files.service.ts:930`, 958). With `l` as a link to `a`, moving `a` to `l/b` passes the comparison and fails on the
   disk.
4. **An upload whose `path` comes twice answers 500.** The form then has a list where the code expects a text
   (`files.controller.ts:150-172`).
5. **A picture linked as `assets%2Fa.png`** in a note in the home's top folder shows again. Until brief 197 the server made
   a slash of `%2F` there. The note's own reader leaves it (`apps/add-ons/notepad/src/lib/assetPaths.ts:12`), because
   `decodeURI` doesn't touch that sign.

## Decisions

All settled. None is open.

- **Point 1: 400, "That name is too long. Choose a shorter one."** It is said in the one place that looks a path up, so every
  action has it. The two sentences the Trash has already stay.
- **Point 2: a path climbs out when it is `..` or starts with `../`.** Both places use the same test.
- **Point 3: the real places are compared as well** (`key`, line 270), for a move and for a copy. The answer is today's:
  "Cannot move a folder into itself", "Cannot copy a folder into itself".
- **Point 4: 400, "root, path and expected may come once".** The uploaded file is deleted first, as for a missing root. The
  check stands in the route, because a check before it would leave that file behind.
- **Point 5: a link in a note is decoded whole, once, before it is cut at its slashes** (`decodeURIComponent`). `..` is
  looked for after that, so nothing climbs out. A link that can't be decoded is taken as it stands; today it stops the
  preview.
- **With that, Notepad writes `%`, `#` and `?` in a picture's name as `%25`, `%23` and `%3F`** (`imageMarkdown`, line 76).
  A picture whose own name has `%2F` then still shows.

## Files you OWN

- `files.service.ts` (`realpathAllowingMissing`, `move`, `copy`), `trash.service.ts` (lines 157 and 254),
  `files.controller.ts` (`upload`), their specs and `files.names.spec.ts`
- `apps/add-ons/notepad/src/lib/assetPaths.ts`, `assetPaths.test.ts`

## Files you must NOT touch

- `lexical`, `resolveSafe`, `resolveSafeNoFollow`: what they let through stays the same
- `apps/backend/src/modules/backup/`, `packages/ui/`

## What to do

1. One failing test for each point. One that can't be made to fail is dropped, and the outcome note says so.
2. The repairs, all in one commit.

## Acceptance

- Through the real routes: saving, uploading, copying to and making a folder with a name of 256 letters each answer 400
  with the sentence. A name of 255 letters works, and so does one of 127 times "ș".
- In the running desktop: `..foo` goes to the Trash and comes back.
- With a link to a folder inside itself, a move and a copy are refused, and the tree is as before.
- `curl` with `path` twice gets 400, and the folder for temporary files has no new file.
- In a note in the home folder, a picture linked as `assets%2Fa.png` and one linked as `assets/a.png` show the same
  picture. A picture named `a%2Fb.png`, put in with "Insert an image", shows too.
- The specs of brief 197 pass unchanged.
- `npm run check` and the backend's `test:e2e` exit 0. Deploy step: `all`, the owner's.
