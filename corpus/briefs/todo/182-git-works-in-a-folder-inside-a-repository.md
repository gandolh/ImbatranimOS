# Brief 182: Git works in a folder inside a repository

**Depends on:** none. imbatranim-apps' task 30 uses the new field.

**Builder:** Sonnet: one working folder for every command.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

The Git app can open any folder inside a repository. Its list, its diff and its buttons then work on the same files.

`git status` lists paths from the top of the repository, wherever it runs. `git diff`, `git add` and `git restore`
read paths from the folder they run in. `resolveRepo` in `apps/backend/src/modules/git/git.service.ts:186-221` returns
the opened folder, and every command runs there. With `proj/sub` open and `sub/f` changed, the diff is empty, and
staging answers "pathspec 'sub/f' did not match any files". Run in a scratch repository on 2026-12-22.

## Decisions

All settled. None is open.

- **Every command runs at the top of the repository.** `resolveRepo` keeps its checks and returns the real top, which
  it already computes.
- **The list shows the whole repository**, as today.
- **The status answer gets `top`:** the repository's top as a path under the same root, so a client can build a file's
  full path.
- **The checks for an app's permission stay on the top**, as they are.

## Files you OWN

- `apps/backend/src/modules/git/git.service.ts`, its DTOs and specs

## Files you must NOT touch

- The rules in `resolveRepo` about which folders are allowed

## What to do

1. Write a spec on a real repository opened at a subfolder: status, diff, stage, unstage, discard, HEAD content.
2. Return the top and add the field.

## Acceptance

- All six work on `sub/f`, and a repository opened at its top behaves as before.
- `npm run check` exits 0. Deploy step: the owner's.
