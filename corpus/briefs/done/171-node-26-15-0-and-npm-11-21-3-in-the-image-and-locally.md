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

## Outcome (2026-12-14)

Built in afa66479 (`extractLone`), 6c484b58 (the Vitest flag), 44b5b684 (the versions), b3cf24bf (the ISO todo),
fdf9da84 (the ISO notes), a93cedf2 (the docs) and a1cc20b4 (the Alpine 3.24 pin), versions 1.622.0 to 1.628.0. Ready
for deploy.

- **The versions** are as the table says, with one change to the image's tag: `.nvmrc` 26.15.0; the Dockerfile's
  four Node stages `node:26.15.0-alpine3.24`, not `node:26.15.0-alpine`; `engines` `node >=26` and `npm >=11.21.3`;
  `packageManager` `npm@11.21.3`; `@types/node` 26.6.12 in the backend and the desktop. npm nests that copy in both
  workspaces and keeps 24.13.3 at the top for the packages that pull it in themselves. `nvm exec` at the root runs
  Node 26.15.0 with npm 11.21.3. No source file changed for Node 26 or its types.
- **The pin, found at the dev image build:** `node:26.15.0-alpine` is Alpine 3.25, where `apk add nix` fails:
  nix 2.31.5-r3 needs `liblowdown.so.4`, and 3.25's lowdown 3.2.1 provides no such soname. The image stays on Alpine
  3.24, as before. The Wayland host links libvpx and libxkbcommon dynamically, so its build stage takes
  `rust:1.97-alpine3.24` too, and `.claude/rules/wayland-host.md` tests in the same image. `iso/README.md` and the ISO
  todo name the pinned tag.
- **`localStorage`:** `--no-experimental-webstorage` in `apps/core/vitest.config.ts` and
  `apps/add-ons/repl-interpreter/vitest.config.ts`. Notepad's, the Code Editor's and Files' tests print Node's
  warning about it and pass, so they don't get the flag.
- **`extractLone`** declares `writer` beside `handle` and closes it in the same `finally`. No test changed. The
  failure it fixes was seen in the 2026-12-12 trial; this run didn't run the spec without the fix.
- **The ISO** notes say 3.22's `nodejs-current` is Node 23.11.1, with no support and below the engines floor;
  [the todo](../../todos/the-kiosk-iso-moves-to-alpine-3-24.md) moves the ISO to Alpine 3.24 before its next build.
  `grep -rn 'Node 24 series' iso` finds nothing.
- **The docs:** `docs/getting-started.md` names Node 26.15.0 and npm 11.21.3; `docs/images/shots.md` points to
  `.nvmrc` instead of a version. The wiki pages that name Node 24 are dated measurements and keep it.
- **bufferutil:** on Node 26, `ws` 8.23.2 masks frames with Node's own `http.websocketMask` and
  `websocketUnmask` and never loads `bufferutil`. The walk shows the live connections hold; it doesn't exercise that
  package, which stays as `@mercuryworkshop/wisp-js` declares it.

**The check, in the rebuilt dev container** (Node 26.15.0, npm 11.21.3, Alpine 3.24.4; the tree synced at a1cc20b4):
`npm run check` exit 0. The dev image can't run the gate as built, so the run had four adjustments, all inside the
container and none in the repo:

- the dev service's variables (`PORT`, `BROWSER_PROXY_PORT`, the data paths) unset and a scratch `HOME`: with them,
  the e2e app took port 3002 from the running dev server;
- `xz` and GNU `tar` from Alpine's packages in a scratch folder at the front of `PATH`: four specs make their
  fixtures with `xz -c` and `tar -P`, which BusyBox lacks;
- a scratch git repository in `/app` for dependency-cruiser's `--cache`;
- a writable `node_modules/.cache` and `node_modules/.tmp` in `apps/core`.

The tests, the same count as Brief 169: backend 1178 in 84 suites, its e2e 226 in 20; core 975 in 92 files; ui 161
in 24; notepad 156 in 10; repl-interpreter 148 in 12; file-manager 137 in 15; calculator 106 in 5; image-viewer 92 in
9; calendar 87 in 5; clock 67 in 6; media-player 67 in 5; code-editor 33 in 4; snipping-tool 28 in 4; paint 24 in 3;
sticky-notes 21 in 2; system-monitor 17 in 1; logs 14 in 2; browser 8 in 2. 3545 in all. No `Closing file
descriptor` and no `FileHandle` line in any of the runs' output. In the container, node-pty, better-sqlite3 (SQLite
3.54.1, from `prebuilds/`) and bufferutil load.

**The walk, in the same container:** a Terminal opened and a typed `touch` made the file as `imbatranim`; a 76-character
command pasted in one piece ran and its output came back; a loop printed a line every 5 s for 65 s. The desktop's three
sockets (Vite's, `/api/wayland`, `/api/pty`) stayed open the whole minute with no reconnect, and the backend logged no
error.

**`npm audit`:** 4, the four Brief 169 accepted.

**Checks run:** `npm install --ignore-scripts` and `npm ci` on Node 26.15.0 (exit 0), `check:fast` after each step
(exit 0), `npm run check` in the dev container (exit 0), the walk, `npm audit` (4), `bash corpus/lint.sh` (exit 0).
**Checks skipped:** the production image build, its health check, `node --version` in it and the better-sqlite3
`linuxmusl-x64.node` check: the controller's step. **Owner steps:** from the vps-deploy checkout,
`node cli.ts imbatranim-os all`, once for Briefs 169, 171 and 170 together, after the image build.
