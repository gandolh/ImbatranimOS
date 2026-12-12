# Brief 171: Node 26.15.0 and npm 11.21.3, in the image and locally

**Depends on:** Brief 169 (the security updates of 2026-12-12), which brings the `better-sqlite3` that runs on Node 26.

**Builder:** Opus: the tests run in the dev container, whose Node moves with the image.

**Before you start:** run `brief-board guide`.

## Context

imbatranimOS runs on Node 24, which now gets security fixes only. This moves the image, the local setup and the types to Node 26.15.0, with the npm 11.21.3 that comes with it.

Node 26 has been the version with long-term support since 2026-10-28, and it gets fixes until April 2029. Node 24 gets security fixes only, until April 2028. 26.15.0 is the newest 26, a security release from 2026-12-07. It brings npm 11.21.3, so npm needs no step of its own.

## What changes

| What | Where | Now | To |
|---|---|---|---|
| The repo's Node | `.nvmrc` | 24.22.1 | 26.15.0 |
| The image's Node | `infrastructure/Dockerfile` | `node:24.22.1-alpine` | `node:26.15.0-alpine` |
| `engines.node` | `package.json` | `>=24.14.1` | `>=26` |
| `engines.npm` | the root `package.json` | `>=11.11.0` | `>=11.21.3` |
| `packageManager` | `package.json` | `npm@11.19.1` | `npm@11.21.3` |
| `@types/node` | `apps/backend/package.json` | ^24.0.0 | 26.6.12 |
| `@types/node` | `apps/core/package.json` | ^24.12.2 | 26.6.12 |

"Now" is what runs on 2026-12-12. Brief 169 moves the image to 24.24.0 first.

## What was tried

On 2026-12-12 a copy of this repo, with the lockfile Brief 169 will leave, ran on Node 26.15.0 in a Debian container. `npm ci`, the typecheck, the build and the typecheck with `@types/node` 26.6.12 passed, and npm left the lockfile as it was.

321 web tests failed, all for one reason. Node 26 has its own `localStorage`, which is `undefined` unless Node is given a file for it, and it hides the one the test environment (happy-dom or jsdom) sets up. The app itself is not affected: browsers have their own. These files failed:

- `apps/core`: 312 tests
- `apps/add-ons/repl-interpreter`: 9 tests

`execArgv: ["--no-experimental-webstorage"]` under `test` in the Vitest config that runs these files turns Node's version off. With it, all of them passed. Node 24 accepts the flag too.

The backend found something else. Node 26 throws when a file is still open at garbage collection, and Node 24 only warned. `extractLone` in `apps/backend/src/modules/archive/archive.service.ts` opens a writer that only its stream closes. The spec `archive.compressed-file.spec.ts` replaces the unpacking, so five writers stayed open there and the error landed on whichever spec was running (here, the backup download's). In the app, only a failed second `fs.open` leaves one open. With `writer` declared next to `handle` and closed in the same `finally`, all 1176 backend tests passed on Node 24 and on 26.

Not tried: the lint, the image, Alpine, and anything that needs a browser.

## Decisions

All settled. None is open.

- **npm 11.21.3, not 12.** It comes with Node 26. npm 12 comes with Node 27; before that, every image and machine would need an extra install step for it.
- **The exact version in `.nvmrc` and the image.** The two say the same number, so a check on the laptop and a run in the image use the same Node.
- **`engines` says `>=26`.** The repo is tested on 26 only, and npm then warns on an older Node.
- **The kiosk ISO stays on its own Alpine branch.** It is the older build and nobody makes it now. But its notes are wrong: they call `nodejs-current` on Alpine 3.22 "the Node 24 series", and that package is 23.11.1 (read from Alpine's index on 2026-12-12), a version without support. Alpine 3.24 has 26.13.1. Correct the notes, and leave the move to a todo.
- **The image comes before the tests here.** The tests run in the dev container, and its Node comes from the same Dockerfile.
- **If something here can't run on 26 and a small change doesn't fix it, stay on 24.24.0.** It has the same security fixes. Undo the version lines, say what failed in the outcome, and write a todo.

## What to do

1. `nvm install 26.15.0`. It installs beside the Node you have and doesn't change the default. Run every command below through `nvm exec 26.15.0`.
2. Set the versions in the table. Then `npm install --ignore-scripts`, and `npm ci`.
3. Add `execArgv: ["--no-experimental-webstorage"]` to the Vitest config that runs the files above.
4. In `extractLone`, declare `writer` beside `handle` and close it in the same `finally`: `await writer?.close().catch(() => undefined)`. Its own commit, before the version lines.
5. In `iso/README.md`, `iso/Dockerfile` and `iso/scripts/apkbuild/APKBUILD`, correct the claim about the Node 24 series. Write `corpus/todos/the-kiosk-iso-moves-to-alpine-3-24.md`: 3.22 gives Node 23.11.1 and Chromium 142, 3.24 gives Node 26.13.1 and Chromium 158, and the move has to happen before anyone builds the ISO again.
6. `git grep -nE "Node(\.js)? ?(>= ?)?2[0-5]|node:2[0-5]|24\.2[24]\.[01]" -- '*.md'`: change the lines that say what the repo needs or runs today (README, docs, wiki), and leave the dated ones.
7. The controller rebuilds the dev image. Then run `npm run check` in the dev container. Before the commit, `npm run version:bump -- --stage`.

## Files you OWN

- `.nvmrc`
- The `package.json` files in the table, and their `package-lock.json`
- `infrastructure/Dockerfile`
- The Vitest config, for `execArgv` only
- `iso/README.md`, `iso/Dockerfile` and `iso/scripts/apkbuild/APKBUILD`, for the Node claim only
- `apps/backend/src/modules/archive/archive.service.ts`, for the `writer` in `extractLone` only
- `corpus/todos/the-kiosk-iso-moves-to-alpine-3-24.md`, new
- The lines in README, `docs/` and `corpus/wiki/` that name the Node version, and `corpus/log.md`

## Files you must NOT touch

- The app's source, except where Node 26 or its types force a change. Name each one in the outcome.
- Every other dependency, the lint rules, the compiler's flags and any `.env`.

## Acceptance

- `nvm exec` with no number, at the root, uses 26.15.0.
- `npm ci` and the checks of the last step exit 0 on it, and the number of tests is the same as before.
- The files listed above pass, with no change to the tests themselves.
- The controller's image build passes, the container answers its health check, and `node --version` in it says v26.15.0.
- No `Closing file descriptor` warning and no `FileHandle` error in the backend's test output.
- In the new dev container: a Terminal opens and takes input (`node-pty`), and the desktop's live connection stays up for a minute (`bufferutil`).
- `grep -rn 'Node 24 series' iso` finds nothing, and the ISO todo exists.
- The outcome names the owner step: deploy `imbatranim-os`, once for this and Brief 169 together.
- `bash corpus/lint.sh` is clean.
