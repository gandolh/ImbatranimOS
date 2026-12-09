# Brief 154: A trashed dotfile can be restored and deleted behind the dot-path deny

**Depends on:** none. It must ship before, or with, the rollout that installs vps-deploy brief 55's Caddyfile.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one route change, its one client caller, and tests.

Filed 2026-12-09 from the controller's check of vps-deploy brief 55 (built, not yet deployed).

## Context

vps-deploy brief 55 makes Caddy answer 404 for any request whose path has a segment starting with `.` (except
`.well-known`); a `%2E` spelling is denied too.

A trash entry's id is the trashed file's name: `apps/backend/src/modules/files/trash.service.ts:128`
(`uniqueName(filesDir, basename(abs))`). The id travels in the URL path: `trash.controller.ts:23`
`@Post(":id/restore")` and `:28` `@Delete(":id")`, called from `apps/add-ons/file-manager/src/api/filesApi.ts:66-72`.
After 55's rollout, restoring or deleting a trashed `.bashrc` would answer 404 and the entry would sit in the Trash
for good. `assertPlainId` (`trash.service.ts:80`) already refuses `.` and `..`. `@Delete()` with no id
(`trash.controller.ts:34`) empties the whole trash.

## Decisions

All settled, none open. They are the controller's calls, 2026-12-09.

- **The id leaves the path:** `POST files/trash/restore` and `POST files/trash/remove`, each with a JSON body
  `{ "id": string }`, validated like the other routes validate input (a DTO with `IsString` and `IsNotEmpty`);
  `assertPlainId` stays.
- **No query parameter on `DELETE files/trash`:** a missing parameter would empty the whole trash.
- **The two old path routes go.** The web client ships in the same image, so one deploy changes both sides. Every
  caller is updated; the only one in the repo is the File Manager's `filesApi.ts` (grepped across `apps`, `packages`
  and `marketplace`).
- **Tests:** the backend spec restores and removes an entry whose id is `.bashrc` through the new routes, written
  first and seen failing on today's code. The File Manager has no test of `filesApi` today, so there is no client
  test to extend.

## Files you OWN

- `apps/backend/src/modules/files/trash.controller.ts`, `dto/files.dto.ts`, a new `trash.routes.spec.ts`.
- `apps/add-ons/file-manager/src/api/filesApi.ts`.
- Corpus: [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- `trash.service.ts` (the service takes the same ids as before) and the `DELETE files/trash` route.
- vps-deploy.

## Steps

1. Test first: `trash.routes.spec.ts` trashes `.bashrc` through `DELETE /files?trash=1`, then restores it and, in a
   second test, deletes it, through the new routes; it also checks a missing, non-string or path-like id answers 400
   and the old path routes answer 404. Run it on today's code and note the failures.
2. Change the controller and add the DTO; point `filesApi.ts` at the new routes.
3. Walk in the dev container: create `~/.walktest`, trash it in Files, restore it, trash it again, delete it from the
   Trash; shot of the Trash list at 1280x800.

## Acceptance

- [ ] `.bashrc` restores and deletes through `POST files/trash/restore` and `POST files/trash/remove`; the spec fails
      on the old code and passes on the new.
- [ ] No route takes a trash id in the path; the Files app uses the new routes and the Trash dialog works.
- [ ] Shot of the Trash list at 1280x800, read, in a scratch folder outside the repo; the outcome note names it.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy, **before or with** the rollout that installs vps-deploy brief
  55's Caddyfile. After that Caddyfile, an older server image can no longer restore or delete a trashed dotfile.

## Outcome (2026-12-09, 1.546.0, local commit f9e52506, ready for deploy)

`POST files/trash/restore` and `POST files/trash/remove` take `{ "id": string }` (`TrashIdDto`, `IsString` and
`IsNotEmpty`; `assertPlainId` unchanged); the two path routes are gone and `DELETE files/trash` still empties the
trash. The File Manager's `filesApi.ts` is the only caller and follows. `trash.routes.spec.ts` trashes `.bashrc`,
restores it, deletes it, checks a missing, non-string or path-like id is a 400 and the old path routes are a 404; it
failed on the old code (404 on the new routes, 201 on the old path) and passes now. No client test: the File Manager
has none of `filesApi`, and a mock-call assertion would only pin the call shape. Walked in the dev container at
1280x800 Apricot light (`os-briefs-2026-12-08/154/walk154.mjs`): `~/.walktest` trashed in Files, restored, trashed
again, deleted from the Trash; shot `os-briefs-2026-12-08/154/after6/trash-list__1280x800__apricot-light.png`. The dev
server has no Caddy, so the 404 itself is not reproduced here.

The first full check had 12 e2e timeouts (browser, local-identity, pty) under load; the three suites passed alone and
the second full run exited 0.
