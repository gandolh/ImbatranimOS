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

## Outcome (2026-12-26)

Built as written, 1.819.0. A restore whose request was cut says how it ended in the three cases that were told wrongly, and a second try whose
request never arrives isn't told as the first one's failure. Ready for deploy (`server`).

- **Where things are.** `apply` in `backup.service.ts` hears from the route whether the request is gone, and `tellNextDesktop` leaves the
  notice for a failure as for kept files: "Restore failed" with the `message` of `RestoreState`. In `BackupSettings.tsx`, `followRestore` has
  the rest: the server's own 401 and 503, and five minutes of silence, counted by a clock that no change of the time moves.
- **A request that started nothing leaves no notice.** A proxy may send a request twice, and the second one finds no upload.
- **A notice of an older failure goes when the next restore starts.** Otherwise a person whose second try worked would read "Restore failed" at
  the next sign-in. A notice that names a folder with files stays, as before.
- **What a silence is.** Every answer with a `statusCode` counts as the server's, a 500 too, and "running" does. A proxy's page or its 401
  doesn't. A question that hangs has the rest of the five minutes and no longer.
- **The box with the backup** closes after the 503 and after the silence, because the server said nothing about `retry`.
- **The second try that never arrives,** shown first on the old code: the first try had failed on a full disk, space was freed, and the
  proxy dropped the second request. Settings said again that the disk had filled up. Now the page numbers its tries and sends the
  number with the request and with each question (`?attempt=`). The server answers 404 for a try it never got, with `retry: true` when it
  still has the upload. Settings says "The restore failed" then, the words it has for a restore that the server doesn't know, and the box
  stays. The same holds for a first request that never arrived; its box closed before.
- **Tests first.** 6 new cases in `backup.followed-restore.spec.ts`, 2 red on the old code, and 10 for the page, 9 red. The others hold what must
  not be told: a failure whose page has the answer, one of a request that started nothing, an older one, and an end while the server says "running".
- **Each rule broken once, and seen by a test** (30). On the server: no notice, other words, a notice when the page has the answer or when
  nothing started, an older failure that stays, a kept folder's notice that goes, a try without its number in three places, a request
  whose end nobody hears of, and `retry` never or always at an unknown try. On the page: any 401 as the end or none, the server's 503 asked again, a
  proxy's 503 as the end, no end, four and six minutes, "running", a 500 or a proxy's answer counted wrongly, a question that hangs for ever, the box
  after each new end, and a try without a number or always with the same.
- **Walked in a browser** behind a proxy that cuts after 4 s, a throwaway home of 36 rows. In the first row the disk refuses the step after the
  sessions ended:

  | | Before | Now |
  | --- | --- | --- |
  | It fails after the sessions ended | "Restore complete", then the old desktop without a word | "Restore complete", then the old desktop with "Restore failed. The disk filled up while restoring. Your home directory was left unchanged. …", once |
  | The second try never arrives | the sentence of the first, the box stays | "The restore failed", the box stays; the third try restores, and no "Restore failed" after the sign-in |
  | It works, cut | "Restore complete", the sign-in, no notice | the same |
  | It works, not cut | not walked | "Restore complete", the sign-in, no notice |

  After each failure the list of names, modes, sizes and checksums was the one from before. After a restore only the letter that the backup has
  was different.
- **The model of the restore** gives its recorded results. No change on the disk was added; `model.json` has the new contents of
  `backup.service.ts`.
- **What a person may still trip over.** The page that follows a failure tells it, and the next desktop tells it once more, because the server can't know
  whether somebody read the first. The Decisions take that.
- **The gate.** The full `npm run check`: exit 0 (2664 backend tests, 257 e2e, 1271 in the web app).
