# Brief 276: A long restore is followed to its end when its request is cut

**Depends on:** none. Not beside 277, which changes the same page, or another brief that changes the restore.

**Builder:** Opus: the restore ends the session it runs under, and a wrong word here sends a person to restore twice.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A long restore can look like a failure while it goes on. The page sends one request and waits for its answer until
everything is done. A proxy in front of the server may cut such a request after a minute or two, and Settings then
says "Restore failed".

`POST restore/apply` answers only at the end (`apps/backend/src/modules/backup/backup.controller.ts:105-109`). The
unpacking alone may take ten minutes (`RESTORE_TAR_TIMEOUT_MS`,
`apps/backend/src/modules/backup/backup.service.ts:51`). A limit of 60 or 100 seconds is common in proxies. The server
doesn't notice the cut and finishes. The page shows the error and drops the backup
(`apps/core/src/modules/settings/BackupSettings.tsx:141-145`), and a minute later the desktop is signed out without a
reason. A person who tries again reads "A restore is already running". Worked out from the code, not seen.

Extract in Files has a job that the page asks about (`apps/add-ons/file-manager/src/lib/extractJob.ts`). A restore
can't copy it as it is: it ends every session on its way (`revokeAll`, `backup.service.ts:802`), so the page that asks
is no longer signed in when it is done.

## Decisions

All settled. None is open.

- **The request stays as it is and answers at the end.** Without a proxy that cuts it, nothing changes, and a page
  that is open during a deploy goes on working.
- **The server remembers its last restore:** the upload's id and whether it runs, is done with its answer, or failed
  with its sentence. It is kept in memory until the next restore or the end of the process.
- **A new `GET` route tells that state for an id, behind the session like every other route.** No route opens without
  a session for this.
- **The page asks only when the answer isn't the server's own:** no answer at all, or an error without the
  `statusCode` that every error of this server has. It asks every two seconds and keeps showing what it shows during a
  restore. Nothing new is drawn.
- **While it asks, a 401 means that the restore got past the database, so it is done:** the page shows today's
  "Restore complete" and reloads after 1.5 seconds. Up to that step the session holds. What is left then are renames
  and small clean-ups.
- **"Failed" gives today's error with the server's sentence.** An id the server doesn't know means that it was started
  anew in between: today's "The restore failed", and the notice after the next sign-in tells the rest.
- **When the connection was gone at the end and some old files couldn't go back,** the server puts that into the
  notice that the next desktop claims, with the title and the sentence of `BackupSettings.tsx:133-136`. Otherwise
  nobody would read the folder's name.
- **Stored data stays as it is.** No step of the restore changes, and no second restore starts by itself.

## Files you OWN

- `apps/backend/src/modules/backup/backup.controller.ts`, `apps/backend/src/modules/backup/backup.service.ts` (`apply`
  and what it remembers), a new spec beside them
- `apps/core/src/modules/settings/BackupSettings.tsx`, `apps/core/src/modules/settings/BackupSettings.test.tsx`
- `.claude/skills/verify-restore/model.json`, only through its script

## Files you must NOT touch

- `applyUpload`'s steps, `apps/backend/src/modules/backup/restore-plan.ts`, `apps/backend/src/modules/identity/`,
  `apps/core/src/lib/axios.ts`, `apps/core/src/modules/auth/AuthGate.tsx`

## What to do

1. Show it first: a real backend with a throwaway home, behind a small proxy of a few lines that cuts every request
   after 5 seconds, and a restore that takes longer. Note what Settings says and what the home looks like after that.
   If it can't be shown, stop and write why.
2. Read `AuthGate.tsx` and `axios.ts`: a 401 also covers the desktop with the sign-in, with Settings still there
   behind it. Make sure that the reload comes all the same.
3. The state on the server with its tests, then the page.
4. Step 3 of the `verify-restore` skill: no change on the disk was added.

## Acceptance

- Behind the proxy of step 1, the same restore ends with "Restore complete" and the sign-in. One that fails ends with
  the server's sentence. The network list shows one `POST`.
- Without the proxy the requests are the same as before this brief: one `POST` and no `GET`.
- Without a session the new route answers 401.
- With one old file that can't go back, behind the proxy, the next sign-in names the folder.
- The listing of the invented home after the restore is the same with the proxy and without it.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
