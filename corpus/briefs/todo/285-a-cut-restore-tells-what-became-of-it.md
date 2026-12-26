# Brief 285: A cut restore tells what became of it

**Depends on:** 276. After briefs 277 to 281, which change the same page and the same `apply`.

**Builder:** Opus: a person reads here whether their home is the backup's or the old one.

**Before you start:** run `brief-board guide`.

Filed 2026-12-26 from a read-only review of briefs 272 to 276 and 284. Stored data stays as it is, and no step of a
restore changes. Line numbers are from that day, before briefs 277 to 281.

## Context

Since brief 276 the Settings page follows a restore whose request was cut. It asks `GET /api/backup/restore/:id`
every two seconds (`followRestore`, `apps/core/src/modules/settings/BackupSettings.tsx:51-67`). Three cases are told
wrongly or not at all. All three were read in the code, and none was tried.

1. **A restore that fails after the sessions ended.** `installDatabase` ends every session
   (`apps/backend/src/modules/backup/backup.service.ts:924`) and has steps after that. If one of them fails, the undo
   puts the old home and the old database back. A page that asks in between gets a 401, says "Restore complete" and
   reloads into the old desktop. Nothing corrects it, because `tellNextDesktop` (`backup.service.ts:259`) is called
   only for a restore that worked (`backup.controller.ts:110-111`). When such a restore left files in a rollback
   folder, only Logs names the folder.
2. **A 401 that isn't the server's.** `followRestore` takes every 401 for "done" (`BackupSettings.tsx:56-58`). A
   proxy with a sign-in of its own answers 401 too.
3. **A server that answers 503, or never.** When a start can't undo a restore, `StorageHealthGuard`
   (`apps/backend/src/db/storage-health.guard.ts:22-27`) answers every request with 503 and a sentence that names
   the reason and the folder. The page passes over it and goes on asking, with the spinner on and Cancel disabled. It
   also asks without end when no answer comes at all.

## Decisions

All settled. None is open.

- **A failed restore whose request was gone leaves a notice for the next desktop,** as a restore that kept files
  does today. Its title is "Restore failed" and its body is the sentence that the answer would have had, the
  `message` of `RestoreState`. It lives in memory beside today's notice (`backup.service.ts:199`). A server that is
  started anew has the notice of its own undo.
- **The 401 rule of brief 276 stays.** A 401 of the server while the page follows means that the backup's database is
  in. The notice of the first decision corrects the rare case where a later step failed: the page reloads into the
  old desktop, which claims the notice.
- **Only the server's own 401 counts,** one whose body has `statusCode: 401`. That is the test `isFromServer` makes
  (`BackupSettings.tsx:40-42`). Any other 401 is no answer, and the page asks again.
- **The server's own 503 ends the following,** with today's error and the server's sentence.
- **Five minutes without any answer of the server end it too,** with "The server doesn't answer. Reload this page to
  see what became of the restore." A deploy starts the server anew in less time, and a new server answers 404, which
  the page handles today. While the server answers "running" nothing ends, because a large home may take longer than
  any limit.
- **`draw: no`:** one notice in today's notice, and two sentences where today's error stands.

## Files you OWN

- `apps/backend/src/modules/backup/backup.controller.ts`, `backup.service.ts` (the notice and what calls it) and
  `backup.followed-restore.spec.ts`
- `apps/core/src/modules/settings/BackupSettings.tsx` and `BackupSettings.test.tsx`
- `docs/backup.md` and the wiki page that describes a cut request, `corpus/wiki/status.md`

## Files you must NOT touch

- `apps/backend/src/modules/backup/restore-plan.ts`, `apps/backend/src/modules/files/closed-folder.ts`, and the steps
  of `applyUpload`
- `.claude/skills/verify-restore/model.json` but through its script, if the check names a file of yours

## What to do

1. Failing tests on the server: a restore held half way with its request cut, made to fail after the sessions
   ended, then `claimNotice` gives "Restore failed" with the sentence. A restore that fails while its request is
   still there leaves no notice, since the page has the answer.
2. Failing tests on the page: a 401 without `statusCode` is asked again, a 503 with `statusCode` shows its sentence
   and ends the questions, and five minutes without an answer show the new sentence.
3. The code, then break each new rule once and see a test fail.
4. Walk it behind the proxy of brief 276 that cuts the request: a restore that fails after the sessions ended, then
   the next desktop. Look at the picture of the notice.

## Acceptance

- Behind a proxy that cuts the request, a restore that fails after the sessions ended shows "Restore failed" with
  the server's sentence on the next desktop. Walked.
- A restore that works shows what it shows today, with and without the proxy.
- By test: a 401 without the server's `statusCode` doesn't end the following, the server's 503 ends it with its
  sentence, and five minutes without an answer end it with the new sentence.
- `npm run check` exits 0.

## Owner steps

- The deploy from vps-deploy, with the phase the builder names from what changed.

## Owner decisions

- None. A rare fault, repaired so that stored data stays (the owner's rule of 2026-12-24 for such faults).
