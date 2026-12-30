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

## Outcome (2026-12-30)

Built as decided. `apps/core/turbo.json` names the `package.json` of every add-on and of every folder in `packages/` as inputs of `build`,
`typecheck` and `test`, `scripts/turbo-inputs.test.mjs` holds the rule, and the root `CLAUDE.md` has its line under "Places that mislead". Deploy
step: none.

The script test failed before, once for each of the three tasks, and passes now.

The hashes of `apps/core`, from `turbo run build typecheck test --filter=./apps/core --dry=json`, with the other version written into the
`package.json` and the lockfile. `monaco-editor` went from `^0.57.0` to `^0.56.0` in the Code Editor, and `@base-ui/react` from `1.9.0` to `1.8.0` in
`packages/ui`, one that `apps/core` doesn't name itself. The version bump is `scripts/bump-version.mjs`.

| Measured | `build` | `typecheck` | `test` |
|---|---|---|---|
| Before the change, as it is | `786760210dfe2937` | `662efbbd8f46f133` | `de4c813c7ac5df22` |
| Before the change, other `monaco-editor` | the same | the same | the same |
| Before the change, other `@base-ui/react` | the same | `c5d1ff91009fe922` | `cde4855032ca7a47` |
| After, as it is | `dcac25316369fef6` | `a35f002aa3df1729` | `16c67be3579c5ecd` |
| After, other `monaco-editor` | `b69daff4a38f5ec5` | `f8285d09aa137c20` | `28f6d87352b4a48d` |
| After, other `@base-ui/react` | `f2e17e3309a66211` | `3f59d8db642a0e83` | `043285d05ec221d5` |
| After, each file put back | `dcac25316369fef6` | `a35f002aa3df1729` | `16c67be3579c5ecd` |
| After, the version of a commit | `dcac25316369fef6` | `a35f002aa3df1729` | `16c67be3579c5ecd` |

`npm update --save` was tried in a scratch workspace with npm 11.21.3: it wrote the new range into the workspace's `package.json`.

Not checked here: the image's build, because Docker Hub is refused. Owner step: `npm run image`.
