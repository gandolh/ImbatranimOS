# Brief 169: Security updates: uploads, live connections, Node 24.24.0 and the Wayland host

**Depends on:** Step 1 waits for my-personal-skills 70 (house-style 1.9.0); the other steps don't.

**Builder:** Opus: npm, Rust and the image in one repo, with one override that may have to go.

**Before you start:** run `brief-board guide`.

## Context

The desktop's server takes file uploads and keeps several WebSockets open, and both packages that do it have a way to hang the server or use up its memory. The image's Node is two security releases old, and the Rust program that draws Linux apps has a parser that a crafted message can crash. This brief updates all four and takes `npm audit` from 75 findings to the 2 that have no fix.

It comes from an audit of every dependency in the estate on 2026-12-12. A package moves for one of three reasons: a known fault, the end of its support, or a fix this repo needs. A newer version alone is not a reason.

## What reaches the running app

In the running server: `multer` (uploads), `ws` (the browser, the marketplace apps and the Linux apps' windows), `body-parser` and `cross-spawn` (Windows only). Every one sits behind the sign-in. Most other findings are in the docs site's build.

## What changes

| Folder | `npm audit` today | After |
|---|---|---|
| root | 75 (2 critical, 25 high, 47 moderate, 1 low) | 2 |

The After column was tested on a copy of each lockfile. On 2026-12-12 that lockfile also went through an install, the typecheck, the tests and a build in a container on Node 26.15.0; Brief 171 has the result. No lint, no image build and no run on Node 24 yet; that is this brief's job.

| Package | Now | To | Where | Why |
|---|---|---|---|---|
| `@nestjs/platform-express` | 11.2.7 | 11.2.12 | `apps/backend/package.json` | brings `multer` 2.5.0: an upload that is cut off can hang and hold its resources |
| `better-sqlite3` | 12.11.1 | 13.2.0 | `apps/backend/package.json` | SQLite 3.54.1, prebuilt bindings (no install script needed), a fix for a start that can hang on a DNS lookup |
| `ws` | 8.22.0 | 8.23.2 | `apps/backend/package.json` | a client can exhaust the server's memory with pings whose answers it never reads |
| `@types/better-sqlite3` | 7.6.13 | 9.6.0 | `apps/backend/package.json` | goes with it |
| `serde_json` | 1.0.154 | 1.0.157 or later | `apps/wayland-host/Cargo.lock` | a crafted message can overflow the stack while it is parsed |

Add to `overrides` in the root `package.json`, keeping the entries already there:

```json
{
  "sockjs": {
    "uuid": "^11.1.1",
    "websocket-driver": "^0.8.3"
  },
  "css-what": "^8.1.0",
  "typedoc": {
    "minimatch": "^11.0.12"
  },
  "glob": "^14.0.9",
  "@compodoc/compodoc": {
    "i18next": "26.7.2"
  }
}
```

- `sockjs`: the docs' dev server (`websocket-driver`, **critical**, `uuid`)
- `css-what`: a crafted CSS selector overflows the parser, under the docs' build tools
- `typedoc`: a crafted pattern exhausts `minimatch`, under the API reference generator
- `glob`: a crafted pattern or a folder name with braces gets past its limits, under dev tools
- `@compodoc/compodoc`: `i18next`, under the API reference generator

These follow inside the ranges the lockfile already allows: `body-parser` 1.20.9 and 2.4.0, `cross-spawn` 7.1.2, `css-what` 8.1.0, `follow-redirects` 1.16.3, `glob` 14.0.9, `http-proxy-middleware` 2.0.12, `image-size` 2.3.0, `joi` 17.13.9, `minimatch` 11.0.12, `multer` 2.5.0, `serialize-javascript` 7.1.5, `terser` 5.51.4, `websocket-driver` 0.8.3.

| Image | Now | To | Why |
|---|---|---|---|
| Node, in `infrastructure/Dockerfile`, `.nvmrc`, `docs/getting-started.md`, `iso/README.md` | 24.22.1 | 24.24.0 | two security releases (2026-11-10 and 2026-12-07): faults in the HTTP parser, HTTP/2 and TLS that a request can reach |

## Decisions

All settled. None is open.

- **Two findings stay:** the `dompurify` 3.4.15 inside `monaco-editor` 0.57.0, the code editor. The newest Monaco still carries 3.4.17. The faults need `SAFE_FOR_TEMPLATES` or `IN_PLACE`, which Monaco doesn't turn on. Write it in the decisions page with the date.
- **The `glob` override reaches every tool in the repo**, Jest included. If a tool breaks on it, take the override out, record those findings as accepted (dev tools only), and go on.
- **`cgmath` stays.** It is unmaintained, with no known fault, and `smithay` 0.7.0, still the newest, needs it.
- **The Alpine, Rust and ISO bases stay:** all three are in support.
- **Node 26 comes next, in Brief 171.** 24.24.0 is the safe stop on the way, and the fallback. Built in one run, the two need one image build, after Brief 171.
- **If one new version breaks something a small change can't fix, leave that one at its old version**, finish the rest, and say so in the outcome and in a todo. Nothing here is worth a rewrite.
- **Never `npm audit fix --force`.** What it offers here are downgrades.

## What to do

1. House-style first, as its own commit: `npm run house-style:sync -- house-style-v1.9.0`, then `eslint` 10.17.0 and `typescript-eslint` 8.75.0 in the `package.json` beside it. Fix what the newer lint finds without lowering a rule.
2. Set the versions and the overrides above. Then `npm install --ignore-scripts`, and `npm update --ignore-scripts serialize-javascript postcss-selector-parser css-what websocket-driver minimatch glob image-size uuid i18next`, because a plain install keeps the old copies the lockfile already holds. Then `npm audit fix --ignore-scripts`.
3. Install scripts: `npm install-scripts ls`, then `npm install-scripts deny better-sqlite3`. Version 13 ships its binding, so it needs no approval; delete an old `better-sqlite3@...: true` line from `allowScripts`. Then `npm ci`, which has to pass with `strict-allow-scripts=true`.
4. `cargo update -p serde_json` in `apps/wayland-host/`, then build it and run its tests in the Rust image the Dockerfile names.
5. The image, as its own commit: the new Node in the files named above. Then `grep -rn '24\.22\.1\|bookworm' --include='*.md' docs corpus/wiki README.md`: change the lines that say what runs today, and leave the dated ones.
6. Run `npm run check` at the root, and the docs build in `apps/docs`. Before each commit, `npm run version:bump -- --stage`.
7. Don't build the image: the controller does that after the hand-back.

## Files you OWN

- Every `package.json` named above, and `package-lock.json`
- `vendor/house-style/`, through the sync only
- `infrastructure/Dockerfile`, `.nvmrc`, `docs/getting-started.md`, `iso/README.md`
- `apps/wayland-host/Cargo.lock`
- `corpus/wiki/status.md`, the pages that name a version, `corpus/log.md`

## Files you must NOT touch

- The app's source, except where a new version's types or lint force a change. Name each one in the outcome.
- The lint rules and the compiler's flags, and any `.env`

## Acceptance

- `npm ci` passes with install scripts still blocked.
- The checks of the last step all exit 0, and the docs build reports no broken link.
- In the dev container: upload a 200 MB file, cancel another halfway, then upload a third. All three behave, and the server's memory comes back down.
- A Linux app's window opens, takes the keyboard and closes; the browser app loads a page; a marketplace app connects.
- `npm audit` lists only `dompurify` and `monaco-editor`.
- The controller's image build passes, its container answers its health check, and `node --version` in it says v24.24.0.
- The outcome names the owner step: deploy `imbatranim-os` and its docs.
- `bash corpus/lint.sh` is clean.

## Outcome (2026-12-14)

Built in 6b98c83b (house-style 1.9.0), 8970c693 (the npm updates), 69eb405e (serde_json) and 0a9b1d2d (Node
24.24.0), versions 1.617.0 to 1.620.0. Ready for deploy.

- **house-style 1.9.0**, with `eslint` 10.17.0 and `typescript-eslint` 8.75.0. The newer lint and check-base-ui's
  rule 18 found nothing.
- **The versions** are as the table says: `@nestjs/platform-express` 11.2.12 with `multer` 2.5.0, `ws` 8.23.2,
  `better-sqlite3` 13.2.0 (SQLite 3.54.1), `@types/better-sqlite3` 9.6.0, `serde_json` 1.0.157. No source file
  changed for a new version's types or lint.
- **Install scripts:** `better-sqlite3` 13 still has a `binding.gyp`, so npm counts an implicit `node-gyp rebuild`.
  It is denied (`"better-sqlite3": false`); the old `better-sqlite3@12.11.1` approval is gone. `npm ci` passes with
  `strict-allow-scripts=true`, and the binding loads from `prebuilds/`.
- **The image strip:** better-sqlite3 13 keeps its binaries as files (`prebuilds/linuxmusl-x64.node`), not folders,
  and the `proddeps` strip deleted everything under `prebuilds/` but the `linux-x64` folders, so the image would have
  started with no binding. The keep list names that file now, in `infrastructure/Dockerfile` and in
  `iso/scripts/build-payload.sh`, which strips the same way (a file this brief didn't list).
- **`npm audit` (root, the only lockfile): 75 on 2026-12-12, 66 after the house-style step, 4 at the end**, not 2.
  The `typedoc > minimatch ^11` override is left out: typedoc 0.28.20 calls minimatch's `matchOne`, which minimatch
  11 made private, so the API reference build would fail. `minimatch` and `typedoc` (moderate) stay beside `dompurify`
  and `monaco-editor`; all four are accepted in [decisions-house-style.md](../../wiki/decisions-house-style.md), and
  [the typedoc todo](../../todos/typedoc-keeps-minimatch-10.md) has the way out. The `glob` override held: Jest, the
  Nest build, knip and the docs build all ran on glob 14.
- **Node 24.24.0** in the Dockerfile's four stages, `.nvmrc`, `docs/getting-started.md` and `iso/README.md`. The three
  wiki pages that name 24.22.1 (`research-mise-vs-nix.md`, `research-deploy-infrastructure.md`,
  `research-performance-sweep-4.md`) are dated research and keep it. No page says bookworm.

**The walk, in the dev container** (Node 24.22.1, the tree synced at 8970c693, the new Wayland host copied in):

- Uploads: a 200 MB file was refused with 413 at the 100 MiB cap (`FILES_MAX_UPLOAD_BYTES`, the same in production)
  after 1 s, and its temp file was gone; a 90 MiB upload cut off by the client at 45 MiB left no temp file and the
  health check answered in 17 ms; a third, 90 MiB, was stored and read back with the same sha256. The backend's RSS
  went 131 MiB, 195 at the peak, 135 five and thirty seconds later.
- A Linux app: the dev profile has no Nix launchers, so `foot &` in the Terminal. Its window opened on the new host,
  took the keys (a `touch`, and a `>` typed with Shift held), closed with Close, and foot exited.
- The Browser loaded https://example.com through its proxy (the window took the page's title).
- A marketplace app: the Office suite installed from its descriptor, its server started on a lease, and its
  `dwg-to-dxf` socket answered through the desktop's proxy (`not-dwg` for text, `unreadable` with the version for a
  bad DWG), closing with 1000.

**Tests in the full check** (the count Brief 171 compares with): backend 1178 in 84 suites, its e2e 226 in 20; core
975 in 92 files; ui 161 in 24; notepad 156 in 10; repl-interpreter 148 in 12; file-manager 137 in 15; calculator 106
in 5; image-viewer 92 in 9; calendar 87 in 5; clock 67 in 6; media-player 67 in 5; code-editor 33 in 4;
snipping-tool 28 in 4; paint 24 in 3; sticky-notes 21 in 2; system-monitor 17 in 1; logs 14 in 2; browser 8 in 2.
3545 in all. The Wayland host: 113 (110 unit, 3 integration).

**Checks run:** `npm ci` (exit 0), `npm run check` (exit 0), the docs build (exit 0, no broken link), `npm ls`
(exit 0), `npm audit` (4), `cargo build --release --locked` and `cargo test` in `rust:1.97-alpine` (exit 0).
**Checks skipped:** the image build, its health check and `node --version` in it: the controller's step. Node
24.24.0 is not installed here, so everything local ran on 24.22.1. **Owner steps:** from the vps-deploy checkout,
`node cli.ts imbatranim-os all`, once for Briefs 169, 171 and 170 together, after the image build.
