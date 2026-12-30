# ImbatranimOS

A real Linux desktop in the browser: a React desktop (`apps/core`), a UI kit (`packages/ui`), 15 add-ons
(`apps/add-ons/*`), a NestJS backend (`apps/backend`) and a Rust Wayland host. Read
[corpus/index.md](corpus/index.md) first.

## Commands

- `npm run dev`: the dev container through Docker Compose (`scripts/dev.mjs`).
- `npm run check`: typecheck, lint, format check, conventions and the tests, one after another (lint on two threads:
  more ran the laptop out of memory). Run it before every hand-back.
- `npm run check` keeps going after a failing step and prints one line per step, then the end of each failure. The whole
  output stays in `node_modules/.cache/check/last.log`, so read that log rather than running the gate again. While you
  work, `npm run check:fast` and any test file you touched are enough; run the full gate once, after your last change.
- `npm run check:fast`: the typecheck of the changed workspaces, then ESLint on the changed files. The Stop hook runs
  it.
- One test: `npx vitest run <file>` in a web workspace, `npx jest <file>` in `apps/backend`.
- `npm run format`: Prettier writes every file it covers (Markdown stays out).
- `npm run version:bump -- --stage`: before every `git commit`, never before `--amend`.

## Places that mislead

- Every commit bumps the minor version (`npm run version:bump -- --stage`), in four files.
- A version that moves only in the lockfile rebuilds no desktop for an add-on or `packages/`: `npm update --save`.
- The dev container is Docker, not your shell: `infrastructure-dev-1` and its Nix volume are reused, not rebuilt.
- The base font size is 13 px on `body`, not on `html` (`apps/core/src/index.css`): `rem` is 16 px, `em` follows the 13.
- The backend is TypeScript 5.9 with decorators; the rest is TypeScript 6. Lint runs once at the root with typed rules.
- `apps/docs` (Docusaurus) is outside lint, knip and the house rules; `vendor/house-style/` is a generated copy that
  `npm run house-style:sync` refreshes. Never edit it.
- `apps/wayland-host` and `infrastructure/nix` are not TypeScript and no check here touches them.
- `packages/ui` is vendored by imbatranim-apps; its props are a contract.
- `check:conventions` needs a git repository: a scratch copy of the tree gets `git init` and one commit first.
- The image's `tar` is busybox and reads each name it is given as a pattern; never pass it names from an archive as they
  are. `fs.rm` with `recursive` and `force` stops at a read-only folder that holds a file, unless it runs as root.
- Most git specs have a stand-in for `execa`, which hides what `execa` itself does: it drops the last line break and
  decodes as UTF-8. `git.old-text.real.spec.ts` shows how a spec loads the real one.
- To compare two docs builds, leave `reference/backend/` out: Compodoc changes file names and the order of graphs.
- A test's `.click()` runs promises after the whole click, a real click between its listeners: walk anything that acts
  on a dialog's answer.
- In a walk a Terminal window's title is `~`, and Files' icon is named "File Manager".
- In `apps/core`, `npx tsc --noEmit -p tsconfig.json` exits 0 and checks nothing, because that file only holds
  references: use `npm run typecheck`.
- A desktop built by hand needs `VITE_BASE=/ VITE_API_URL=/api`. Without them the page reads its own HTML as answers
  and stays blank.
- Under Jest the system's errors are not `instanceof Error`, so code that branches on it behaves differently in a spec
  than in the server: reproduce such a fault with the built service in plain Node.
- The archive specs need GNU `tar` and `xz` in `PATH`. The dev container has both only under `/nix/store`, and without
  them 15 tests fail that have nothing to do with a change.
- In Settings, Backup is drawn only when it is scrolled near, and the page reloads 1.5 s after a restore: a walk waits
  before it signs in again.

## Hard rules

- **The OS is real, not simulated**: the terminal is a real PTY and the files are the real file system.
- **The shell user is `imbatranim`, with no sudo.** No change grants root or runs the container privileged.
- **Internet-exposable means auth everywhere**: no route or WebSocket without session validation, no default password.
- **Lightweight is identity**: a dependency needs a reason.
- **No secrets** in the corpus or the repo; name a secret by its variable.
- **No CI.** Don't add GitHub Actions or runners.
- **No pushes.** Commit locally; the owner pushes. Deploys are owner steps.
- The corpus rules are in [corpus/CLAUDE.md](corpus/CLAUDE.md).

## brief-board

Brief progress goes on brief-board. Run `brief-board guide` before you start or resume a brief, and follow it.
