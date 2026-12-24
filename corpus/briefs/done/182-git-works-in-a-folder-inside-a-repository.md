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

---

## Outcome (2026-12-24)

Built in one commit, "Git works in a folder inside a repository (brief 182)", 1.728.0. Ready for deploy:
`node cli.ts imbatranim-os all`, the owner's.

`resolveRepo` returns the real path of the repository's top, so every git command runs there. Its rules about which
folders may be opened, and by which app, are unchanged.

**The new field.** `GET /api/git/status` answers `{ top, entries }`, and so do `stage`, `unstage`, `discard` and `apply`,
which end with a status. `top` is a string: the repository's top as a path under the root of the request, `""` when the
root itself is the repository, never a path of the machine. A file's full path is `top` joined with an entry's `path`.

**The spec** is in `git.brief76.real.spec.ts`, on real repositories in a temporary folder. The same seven cases run on a
repository opened at its top and at `sub`: status, diff, stage, unstage, discard and HEAD content of `sub/f`, and one hunk
of a file at the top. Before the change, opened at `sub`, five of the seven failed: diff was empty, stage and discard
answered "pathspec 'sub/f' did not match", and unstage and the hunk did nothing and said nothing. Status and HEAD content
passed already, and all seven passed at the top. Three cases hold `top`: the root itself, two folders down, and a root and
a folder reached through a link. One holds that a repository whose top is outside the root stays refused.

**Broken on purpose,** in a scratch copy: with the opened folder returned again nine cases fail; with `top` as a path of
the machine, five; with `top` counted from the root before its links are followed, one; without the rule about the top
outside the root, two.

**Changed on purpose.** Three expectations in `git.grants.real.spec.ts` compare the whole status answer, so they name
`top` now.

**What to know.** Git leaves the folder it runs in alone when a switch would remove it. It now runs at the top, so with
`proj/sub` open, a switch to a branch without `sub` removes the folder, where an empty one stayed before, and the next
call for `proj/sub` answers 404. A client that asks for `top` after its first status doesn't meet this.

**Checks,** for this brief and brief 188 together. The first `npm run check` ended with exit 1 on one step,
`check:conventions`: the scratch copy it ran in was no git repository, and dependency-cruiser's cache needs one. Its other
four steps passed, with every test run fresh (2,183 in the backend's `test`, 254 in its `test:e2e`). With `git init` in
the copy the step passed alone, and the second `npm run check` ended with exit 0, its typecheck and tests replayed from
the first, since no file had changed. `bash corpus/lint.sh` OK. The Git app itself was not opened in a browser.
