# Brief 357: A new version of an add-on's package rebuilds the desktop

**Depends on:** none

**Builder:** Sonnet: a few lines of configuration and one script test.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

The desktop is built together with the source of its add-ons. When an add-on gets a new version of a package, such as
Monaco or xterm, turbo doesn't notice and may hand out the build it kept, with the old package in it. The build, the
type check and the tests should run again.

From the todo `a-new-version-in-an-add-on-doesnt-rebuild-the-desktop`.

`apps/core/turbo.json` names the `src/` folders of the add-ons and of `packages/` as inputs of `build`, `typecheck`
and `test`, and no `package.json` of theirs. Turbo also counts the packages of `apps/core` itself, and no add-on is
one of its dependencies. The image keeps turbo's cache between builds (`infrastructure/Dockerfile:43`), so an old
build can come back there.

Measured on 2026-12-27 with `turbo build --filter=./apps/core --dry=json`: another version of `monaco-editor` in the
Code Editor's `package.json` and in the lockfile left the hash as it was. Another version of `axios` in `apps/core`
changed it.

## Decisions

All settled. None is open.

- **The `package.json` of every add-on and of every folder in `packages/` becomes an input** of all three tasks,
  beside its `src/`.
- **The root's `package-lock.json` doesn't.** `scripts/bump-version.mjs` changes it with every commit, so every commit
  would build the desktop again.
- **So a version that moves in the lockfile alone, inside its range, stays unseen.** `npm update --save` writes the
  new version into the `package.json` too, and that is seen. The root `CLAUDE.md` gets one line about it under "Places
  that mislead", where a builder looks.
- **A script test holds the rule,** so that a folder that is added later doesn't bring the fault back.

## Files you OWN

- `apps/core/turbo.json`
- `scripts/turbo-inputs.test.mjs` (new)
- `CLAUDE.md`: one line

## Files you must NOT touch

- `turbo.json`, `package.json`, `package-lock.json` (but for the version of the commit), `infrastructure/`,
  `apps/add-ons/`, `packages/`

## What to do

1. Write the script test: in `apps/core/turbo.json`, every input of a task that ends in `/src/**` has the
   `package.json` of the same folders beside it. See it fail. `scripts/media-player-notice.test.mjs` is the pattern,
   and `npm test` runs such files.
2. Add the inputs.
3. Measure as the Context did, for `monaco-editor` in `apps/add-ons/code-editor/package.json` and for one package in
   `packages/ui/package.json`: the hash before, with the changed version, and with the file put back. A version bump
   of the commit alone must not change the hash.

## Acceptance

- The script test passes, and failed before.
- The outcome has the hashes of step 3: another version changes the hash of `build`, `typecheck` and `test` of
  `apps/core`, the file put back gives the first hash again, and a version bump leaves it.
- `npm run check` exits 0. Deploy step: none.
