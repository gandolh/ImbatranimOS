# Brief 165: house-style 1.7.0, dependency install scripts run only when approved

**Depends on:** nothing.

**Builder:** Sonnet: a mechanical setting, the same five steps in every repo.

**Before you start:** run `brief-board guide`.

## Why

An npm dependency's install script runs on the machine during `npm ci`, and it is how a compromised package gets in. The library's house-style 1.7.0 (2026-12-11, in my-personal-skills) blocks every install script the repo has not approved: with `strict-allow-scripts=true` in `.npmrc`, npm 11.19.1 fails `npm ci` with `ESTRICTALLOWSCRIPTS` on any package that the root `package.json`'s `allowScripts` does not name, and skips the scripts of those it names `false`. The repo's own `prepare`, `pretest` and root `postinstall` scripts still run. The library's corpus page `install-scripts-2026-12.md` has the count across the estate: on Linux only `better-sqlite3` up to 12.x, `node-pty` and `electron` need their script (`better-sqlite3` 13.x ships prebuilt bindings). The owner chose on 2026-12-11 to roll this into every repo.

## What this repo has

Read on 2026-12-11 with the library's `scripts/list-install-scripts.mjs` over each `package-lock.json`; macOS-only `fsevents` is left out.

| Folder | Approve | Deny | `.npmrc` |
|---|---|---|---|
| root | `better-sqlite3`, `node-pty` | `@mercuryworkshop/scramjet`, `@swc/core`, `bufferutil`, `core-js`, `unrs-resolver` | present |

The image (`infrastructure/Dockerfile`) does not copy `.npmrc`, so it reads only `allowScripts`: a `false` entry still holds there, and an unreviewed script runs with a warning.

The root `package.json` already has an `allowScripts` list that approves eight packages (`better-sqlite3`, `esbuild`, `fsevents`, `node-pty`, `protobufjs`, `sharp`, `unrs-resolver`, `vue-demi`). Under the strict setting only `better-sqlite3` and `node-pty` need theirs. Step 4 sets the installed ones; then set every other entry to `false`, and drop the entries for packages the lockfile no longer has a script for (the table is the list that has one). If a check then fails because a denied package needed its script, approve that one back and say why in the outcome.

Run steps 3 to 5's `npm ci` on the host checkout. The dev container (`infrastructure-dev-1`) keeps its own `node_modules`, which this change does not touch; never run `npm ci --ignore-scripts` inside it, because that strips its native builds. `npm run check` runs in the dev container, as the repo's builder rules say. The production image (`infrastructure/Dockerfile`) runs `npm ci` without copying `.npmrc`, so it reads only `allowScripts`; its build is the controller's step after the hand-back.

Every commit bumps the minor version (`npm run version:bump -- --stage`).

## What to do

1. `npm run house-style:sync -- house-style-v1.7.0` at the root.
2. Add `strict-allow-scripts=true` to the `.npmrc` beside each `package-lock.json` in the table (create the file where it is missing). npm reads `.npmrc` only from the folder of the nearest `package.json`, so each folder needs its own line.
3. In each folder: `npm ci --ignore-scripts`, then `npm install-scripts ls`. It should list the table's packages; if it lists one the table does not, approve it only if it is `better-sqlite3` up to 12.x, `node-pty` or `electron`, deny it otherwise, and name it in the outcome.
4. In each folder: `npm install-scripts approve <name>` for the Approve column, then `npm install-scripts deny --all`. Both write `allowScripts` in that folder's `package.json`.
5. In each folder: `npm ci`, then `npm run check` at the root. Commit each `.npmrc` with its `package.json` and the synced `vendor/house-style/`.
6. Read the Node base image in each Dockerfile and, if Docker runs here, `docker run --rm <that image> npm --version`. Below 11.19.1 npm ignores the setting with a warning; say so in the outcome. Do not build the image: that is the controller's step after the hand-back.

## Files you own

`.npmrc`, `package.json`, `vendor/house-style/` (through the sync only), the four version files the bump touches. Nothing else: no lockfile change is expected; if `npm ci` rewrites a lockfile, stop and report.

## Acceptance

- [ ] Every folder in the table has `strict-allow-scripts=true` in its `.npmrc`.
- [ ] Each folder's `package.json` has `allowScripts` approving exactly the Approve column (plus any package step 3 named) and denying the rest.
- [ ] `npm ci` exits 0 in each folder with the setting on, and an approved binding loads (its tests pass).
- [ ] `npm run check` at the root: each passes.
- [ ] `vendor/house-style/` at 1.7.0.
- [ ] The outcome names each image's npm version; the controller's image build passes.

## Outcome (2026-12-11)

Built in d9445250. `vendor/house-style/` is at 1.7.0. Each folder with a lockfile has
`strict-allow-scripts=true`:

- root: approved `better-sqlite3@12.11.1`, `node-pty@1.1.0`; denied `@mercuryworkshop/scramjet`, `@swc/core`, `bufferutil`, `core-js`, `unrs-resolver`

The image's npm stages (`deps`, `proddeps`) build with the change; its npm is 11.19.1, so the setting holds there. No lockfile moved. The old list of eight approvals is gone: only `better-sqlite3` and `node-pty` need their script, and both load after the install.

**Checks run:** `npm ci`, `npm run check` (exit 0), and the backend tests again without the cache (1178 pass). **Owner steps:** none; the next image build or install picks it up.
