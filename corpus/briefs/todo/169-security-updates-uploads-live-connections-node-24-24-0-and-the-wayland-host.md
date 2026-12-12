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
