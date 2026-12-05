# Brief 150: Saving an emptied file works

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one validator and one spec.

Promoted 2026-12-05 from [the todo](../../todos/saving-an-emptied-file-is-refused.md) on the owner's ask to take work
from the backlog.

## Context

`PUT /files/content` takes a `WriteContentDto` whose `content` carries `@IsNotEmpty()`
(`apps/backend/src/modules/files/dto/files.dto.ts`), so an empty string is answered 400. Brief 127 met it with New →
Empty file… and moved every new file to `POST /files/upload`. The text editors still save through `PUT /files/content`:
Notepad's `updateFile` and its `createFile`, whose content defaults to `""`
(`apps/add-ons/notepad/src/api/notepadApi.ts`). So emptying a note and saving it, or making a blank one, is refused.

## Decisions

None of them is open.

- **`content` keeps `@IsString()` and loses `@IsNotEmpty()`.** `root` and `path` keep theirs. A missing or non-string
  `content` is still a 400.
- **New files stay on `POST /files/upload`** (brief 127): it serves every type, binary blanks included.

## Files you OWN

- `apps/backend/src/modules/files/dto/files.dto.ts` (`WriteContentDto.content` only) and a new spec beside the files
  module.
- Corpus: [status.md](../../wiki/status.md), [log.md](../../log.md), the todo.

## Files you must NOT touch

- `vendor/house-style/`, the client's new-file path, any other DTO.

## Steps

1. A spec through the real `ValidationPipe`: write a file, write `""` over it (200, the file on disk is empty), and a
   body with no `content` is still 400.
2. Drop the decorator. Check that nothing relied on the refusal: no caller sends `""` expecting a 400.

## Acceptance

- [ ] An empty `content` is written; a missing one is refused.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.
- In Notepad, empty a note and save it; reload: it opens empty.

## Owner decisions

- Asked 2026-12-05 (owner): "Can you promote some of the work from backlog and start working on it". The pick and the
  fix are the controller's call.

## Outcome (2026-12-05)

`WriteContentDto.content` keeps `@IsString()` and lost `@IsNotEmpty()`; `root` and `path` keep both. A new spec,
`apps/backend/src/modules/files/files.write-empty.spec.ts`, goes through the real `ValidationPipe`: a file written with
`"hello"` and then `""` is 200 and empty on disk, a new file with `""` is 200, and a body with no `content` or a number
for it is still 400. Against the old validator the spec fails 2 of 3 (both empty writes answered 400), so it holds the
fix. No test or caller expected the refusal. New files stay on `POST /files/upload` (brief 127). The todo is marked
promoted.

**Ticket:** none moved; the board was not reachable from this session.
**Commits:** this commit.
**Checks run:** `npx jest src/modules/files/files.write-empty.spec.ts` 3 of 3. `npm run check`: typecheck, lint, format
and conventions pass; every workspace's tests pass but the backend's, where 3 of 1,174 fail: the archive and backup
tests that build a tar with a symlink escaping its folder, which this container's `tar` wrapper can't make (as for
brief 130). `bash corpus/lint.sh` OK.
**Checks skipped:** the three backend tests above, which need a stock `tar` (the dev image has one); a walk of Notepad
emptying a note (the dev container's Docker is not in this session).
**Owner steps:** `node cli.ts imbatranim-os server` from vps-deploy; then in Notepad, empty a note, save, reload: it
opens empty.
