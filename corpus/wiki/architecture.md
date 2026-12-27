---
summary: Web-OS era stack — Alpine + NestJS container, one authed port, React/Vite desktop split into @imbatranim/core + add-on packages (npm workspaces + turbo), PTY/FS/monitor apps, volume-backed home.
updated: 2026-12-24
---

# Architecture

## The one-sentence version

One Docker container (Alpine + Node) = the computer; one exposed port
serving both the React desktop and the API/WebSockets; the browser is the
display.

## Layers

| Layer | Choice |
|---|---|
| Image | Alpine-based, Node LTS, single container, one multi-stage Dockerfile with `dev` (Nest+Vite HMR, 2 ports) and `prod` (Nest serves statics, 1 port, slim ~<150MB target) targets |
| Backend | NestJS (TypeScript) — prod: serves built frontend statics + REST API + WebSockets on ONE port |
| Frontend | React + Vite + TS + Tailwind v4 + Framer Motion, Base UI, Zustand, TanStack Query, @xterm/xterm — forked from minimal-web-desktop, restructured (2026-07-17) into `@imbatranim/core` + add-on packages |
| System user | `imbatranim`, **no sudo by default**; PTY and FS APIs act as this user |
| Identity | The machine's own single-owner sign-in everywhere, the estate included (the standalone and dev identity work (2026-10-04); Ward dropped in the move off Ward (2026-10-07), 2026-10-07): scrypt, `imb_session`, backoff, optional `SETUP_TOKEN`. HTTPS via the documented reverse proxy |
| Persistence | `/home/imbatranim` is a named Docker volume; the app SQLite DB lives inside it |
| Desktop UX | Windows-7-classic layout: taskbar, start button/menu, tray, desktop icons — B&W retro-flat + parameterized accent |

## v1 apps

**System apps (built 2026-07-17, the work of 2026-07-17):**
- **Terminal** — xterm.js ↔ node-pty over an authenticated WS at
  `/api/pty` (backend `pty` module; session check on upgrade,
  backpressure, revocation sweep). The fork's HTTP `repl` module is
  deleted — absorbed. Since 2026-11-22 a shell outlives a socket that
  closes without the window's `close` frame, for
  [24 hours](decisions-sessions-and-weight.md#how-a-left-desktop-is-kept) since 2026-12-27, and the window
  comes back to it with the token it keeps across a reload
  (`system.window.saveState`; [decisions-terminal.md](decisions-terminal.md)).
- **What a window had open** — Notepad, Code Editor, Files, Image Viewer, Media
  Player and Calendar keep their file and place in the same state
  (`keepWindowState` in the kit, 512 characters). Unsaved text is a draft on
  the server (`drafts` module, `useDraftKeeper`).
- **Files** — explorer over the real home dir (`files` module, `home`
  root via FILES_ROOT; traversal/symlink jail with tests; upload capped
  via FILES_MAX_UPLOAD_BYTES, over-cap → 413).
- **Sending a file or a stream** — `sendStream` (`lib/send-stream.ts`), in every
  module: it closes the source when the browser leaves (2026-12-24). A lint rule
  keeps `pipeline(…, res)` and `.pipe(res)` out of the rest of the backend.
- **System monitor** — real CPU/RAM/disk/process data from /proc
  (`system` module) + uid-scoped kill + About panel (IMAGE_VERSION).
- **Identity** — `identity` module: the global `SessionGuard` (APP_GUARD +
  `@Public()`, Origin check first) and `/api/me`. `local-identity` holds the
  sign-in itself: a single owner claimed on first visit (scrypt, optional
  `SETUP_TOKEN`), an `imb_session` cookie whose hash is stored, per-address
  backoff, `GET /api/identity` for the desktop (2026-10-04). `throttle.ts` holds
  every try at the password: one check at a time for a count with five more
  waiting, two at once in the process (2026-12-24). With `TRUST_PROXY` an address
  that gave the right password has a count of its own, and all others share one
  (`known-addresses.ts`, 2026-12-25); without it each address has one.
  `LocalIdentityService.authenticate` is shared by REST and every WebSocket
  upgrade (terminal, Browser relay, marketplace sockets). Ward's module, its
  token refresh and the terminal's freshness registry were deleted on
  2026-10-07; `WARD_*` left in an old environment are ignored
  with a boot notice. The older `auth` module (argon2id, TOTP, the first-run
  wizard) was deleted on 2026-09-06. Security-headers middleware (CSP etc.; HSTS is the reverse
  proxy's job).

**Productivity apps (surviving the fork prune):** sticky notes, todo,
bookmarks, notepad. **Cut from the fork (2026-07-16):** docker desktop,
service launcher, and the backend `docker` + `services` modules (they
assume a dev host, not a container).

## Repo layout (Turborepo and the OS restructure, 2026-07-17)

npm workspaces + Turborepo: one root `npm install`, one lockfile, root
scripts (`build`/`lint`/`typecheck`/`test`/`dev`/`format:check`) fan out
via turbo.

```
apps/core/             the desktop OS: shell, window manager, command
                       palette, auth, settings; Vite host. Published to
                       add-ons as @imbatranim/core (public-surface barrel
                       src/index.ts). src/manifest.ts is the ONLY file
                       that may import add-on packages (eslint-enforced).
apps/add-ons/<app>/    one workspace package per windowed app
                       (@imbatranim/<app>); 27 packages today (see
                       apps/add-ons/), giving 29 of the desktop's 30
                       windowed apps (Settings is core; the games package
                       holds Minesweeper and Solitaire, the code-editor
                       package also holds Diff). Each exports a manifest
                       (AppConfig + optional command-palette sources);
                       add-ons import core's public surface only.
apps/backend/          NestJS app (API, WS, PTY, auth; prod serves the
                       build). Keeps its own modules/ tree — the add-on ↔
                       backend seam is the HTTP API.
infrastructure/        Dockerfile (dev+prod targets), docker-compose.yml
corpus/                this knowledge base
```

Adding a desktop app = new package under `apps/add-ons/` + one line in
`apps/core/src/manifest.ts` (how-to in the root README).

The fork's own `corpus/`, `CLAUDE.md`, `.agents/`, `UBIQUITOUS_LANGUAGE.md`
are dropped on import — our corpus is the single source of truth.

## Run story (the friend-run bar)

```
docker run -p 8080:8080 -v imbatranim-home:/home/imbatranim imbatranimos
```

Built from source (clone + docker build / compose) for now — same
build-from-source distribution philosophy as the ISO era; publishing to a
registry is an open question.
