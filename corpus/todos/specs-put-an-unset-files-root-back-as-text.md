---
title: Specs put an unset FILES_ROOT back as the text "undefined"
created: 2026-12-25
status: promoted
tags: [tests, files]
---

# Specs put an unset FILES_ROOT back as the text "undefined"

Promoted on 2026-12-27 to [brief 300](../briefs/todo/300-the-backend-tests-have-a-home-of-their-own.md).

Found after [brief 244](../briefs/done/244-one-hunk-of-an-old-text-file-is-staged-as-it-is.md): the repository had a file
`apps/backend/undefined/docs/notes.txt`, in git since 2026-11-11.

A spec keeps `process.env.FILES_ROOT`, sets a folder of its own, and puts the old value back with
`process.env.FILES_ROOT = prevRoot`. When it was unset, that writes the text "undefined". The server then reads its root as
the folder `undefined` beside `src/`.

**Who writes there.** A test that runs out of time goes on after its `afterEach`. With a time limit of 5 or 15 ms,
`archive.compressed-file.spec.ts` makes `apps/backend/undefined/docs/` again. The whole suite with its limit of 5 s doesn't,
with `FILES_ROOT` unset. So it takes a busy machine.

**Which specs** (under `apps/backend/src/modules/`, unless it says `test/`):

- `app-data`: `app-data.service`, `data-moves.service`
- `archive`: `archive.brief78`, `archive.brief148`, `archive.busy-server`, `archive.compressed-file`,
  `archive.read-only-folders`, `archive.service` (2 places), `archive.tar-names`
- `backup`: `backup.brief80`, `backup.brief154`, `backup.data-moves`, `backup.download`, `backup.keeps-newer`,
  `backup.links`
- `files`: `files.copy-numbered`, `files.names`, `files.service`, `files.service.write` (4), `files.upload-replaced`,
  `trash.service` (3)
- `git`: `git.brief76`, `git.brief76.real`, `git.exec`, `git.grants.real`, `git.service`
- `test/`: `app-data`, `app-data-set-aside`, `file-grants`

**What a shared helper would look like.** `useFilesRoot()` in one file for the specs: a `beforeEach` that makes a temporary
folder and sets `FILES_ROOT`, an `afterEach` that puts the value back and removes the folder, and the folder's path as its
answer. To delete the variable when it was unset isn't enough: the server then takes the home of whoever runs the suite, and
a late test would write there. Better is one setting for all of Jest that points `FILES_ROOT` at a temporary folder from the
start, so that the value to put back is never unset.
