# Getting started

How to run ImbatranimOS, claim it on the first visit, and work on the code.

## Prerequisites

- Docker with Compose v2, to run it. Everything is built from this repository; there is no published image. A machine without Docker has [a second way](#run-it-without-docker).
- To work on the code: Node 26.15.0 (see `.nvmrc`) and npm 11.21.3 or later, plus Docker for the dev container.

## Run it with Docker

```bash
git clone https://github.com/gandolh/ImbatranimOS.git
cd ImbatranimOS
docker compose -f infrastructure/docker-compose.yml up imbatranimos
```

The first run builds the image (Alpine and Node, with the desktop and the API in one container) and starts it. Open <http://localhost:8080>.

The compose file publishes two ports, both bound to `127.0.0.1` only:

| Port | What answers there |
|---|---|
| 8080 | The desktop and the API |
| 8081 | The Browser app's proxy origin. Pages the Browser shows are served from here, never from the desktop's origin |

Your files live in a named Docker volume, `infrastructure_imbatranim-home` (Compose prefixes the volume with the folder the compose file is in). Delete and recreate the container as often as you like; the volume is what persists.

Without Compose, build and run the image yourself:

```bash
docker build -f infrastructure/Dockerfile --target prod -t imbatranimos .
docker run -p 127.0.0.1:8080:8080 -p 127.0.0.1:8081:8081 -e BROWSER_PROXY_PORT=8081 \
  -v imbatranim-home:/home/imbatranim imbatranimos
```

This volume is called `imbatranim-home`, without the prefix. Leave out `-p 127.0.0.1:8081:8081 -e BROWSER_PROXY_PORT=8081` to run without the Browser app. Drop the `127.0.0.1:` prefixes only if you mean to expose the plain-HTTP ports to your network.

## Run it without Docker

Docker is the first choice: its wall between the desktop and the rest of the machine is thicker. On a machine without it, imbatranimOS runs as an ordinary systemd service on Debian 13 or Ubuntu 26.04, x86_64. Other distributions may work; nobody tried. Clone the repository as above, then:

```bash
sudo infrastructure/native/install.sh
```

The script asks four questions (which address of the machine to answer on, two ports, and the address people open), prints what it will do, and then works alone for some minutes. It installs what is missing from the distribution, downloads Node from nodejs.org, builds the desktop from your checkout, makes an account named `imbatranim` that nobody can sign in to, and starts the service. At the end it prints a setup token, which is also in the settings file: the first visit asks for it, because other accounts on the machine can reach the page too. `install.sh --dry-run` only prints the plan.

- **To update,** run `git pull` and the script again. It keeps your answers, and when nothing is new it changes nothing.
- **To remove it,** run `sudo infrastructure/native/uninstall.sh`. It asks before it deletes the home folder with your files.
- **Your files** are in `/home/imbatranim`, and the settings in `/etc/imbatranim/imbatranim.env`.
- **Linux apps** such as Firefox are not there. They need Nix and the Wayland host, and the script installs neither.

It answers on this machine only (`127.0.0.1`) unless you say otherwise. If you let it answer on another address, you open it over plain HTTP there, and three things don't work: Linux apps have no sound, their video is heavier, and the Browser app doesn't start. An HTTPS proxy gives you all three.

What the service may do and what it can't, and what the container did that the service doesn't, are in [infrastructure/README.md](../infrastructure/README.md#without-docker).

## The first visit

The first screen is **Set up this machine**, not a sign-in form. There is no default password. Choose a name and a password of at least 10 characters and you're in. Every visit after that asks for the password.

If other people can reach the machine before you claim it, start it with `SETUP_TOKEN=<something only you know>`. Setup then asks for that token too, so nobody else can claim it first. With Compose, put the line in `infrastructure/.env`, which the compose file reads if it exists.

**Cover screen** in the Start menu hides the desktop while you step away. It is not a lock: anyone at the machine can uncover it. To end the session, use **Log off**.

This sign-in is the only one in every setup: standalone, behind a reverse proxy on a shared domain.

## Put it on the internet

The container speaks plain HTTP only. Put a reverse proxy in front of it to terminate TLS; Caddy does Let's Encrypt certificates in about four lines. Never expose the plain-HTTP port to the internet directly.

The recipe, the `TRUST_PROXY` and `SETUP_TOKEN` settings, and the reasons built-in TLS was rejected are in [infrastructure/README.md](../infrastructure/README.md). The Browser app needs its second port published as a site of its own; that is in the same file.

What protects an exposed machine: a single owner, an scrypt-hashed password, a session in an `httpOnly`, `SameSite=Lax` cookie (only a hash of it is stored), per-address backoff on failed sign-ins, the optional setup token, and an Origin check on every state-changing request. There is no two-factor sign-in. If the machine shares a domain with other apps, a script on any of them can send requests your browser signs with this session, so share the origin only with code you trust.

## Reach it over Tailscale

A desktop behind a public tunnel sends every key press out to the internet and back. The machine can have a second address on a private network, such as Tailscale's, beside the public one:

```bash
tailscale serve --bg --https=443 localhost:8080
tailscale serve --bg --https=8443 localhost:8081
```

Then name it in `infrastructure/.env` and start the container again:

```bash
EXTRA_ADDRESSES=https://desk.example.ts.net|https://desk.example.ts.net:8443
```

The first address is the desktop, the second the Browser app's proxy. You sign in once at each address of the machine. The certificate puts the machine's name in a public log. Two names behind Caddy were tested; Tailscale Serve itself is untested. The rest is in [infrastructure/README.md](../infrastructure/README.md#reach-it-over-tailscale): what the setting refuses, why HTTPS is needed, and how to see whether a connection is direct.

## Develop

```bash
npm install          # once, at the repo root: one lockfile for every workspace
npm run dev          # the dev container: scripts/dev.mjs runs docker compose ... --profile dev watch
```

`npm run dev` builds the `dev` image and runs `turbo dev` inside it: Nest in watch mode on port 3001, Vite with hot reload on <http://localhost:5173>, and the Browser's proxy origin on 3002. Compose `watch` syncs your edits from `apps/`, `packages/` and `marketplace/` into the container. A change to a dependency (`package.json` or the lockfile), `turbo.json` or the Dockerfile rebuilds the image instead, and the rebuild reinstalls `node_modules` only when a dependency changed. The version bump every commit makes is not such a change: `npm run dev` keeps copies of `package.json`, the lockfile and the Dockerfile without the version in `infrastructure/.dev-deps/`, and Compose watches those. Running `docker compose ... watch` yourself skips that, and the copies go stale. Only the dev container starts: production has a Compose profile of its own, `prod`, so a machine that only develops never builds the production image.

The dev container keeps its home in its own volume and has a fixed owner for local development. The name and password are in [infrastructure/README.md](../infrastructure/README.md#the-dev-containers-sign-in).

The host needs Node only for the editor, eslint and tsc. `npm run install:tooling` (`npm install --ignore-scripts`) skips compiling `better-sqlite3` and `node-pty`, so the host needs no C toolchain.

`npm run dev:local` runs `turbo dev` on the host instead. It needs the full native build, and it runs as your own user: Files opens your real home folder, the Terminal is your own shell, and System Monitor lists your host's processes. The database defaults to `data/db.sqlite` at the repo root. The desktop needs `VITE_API_URL=/api` in its environment, as the dev container sets it; without it the API calls miss the proxy and the desktop stays blank. Prefer the container.

### Scripts

All run from the repo root; `build`, `typecheck`, `test` and `docs` go through Turborepo.

| Command | What it does |
|---|---|
| `npm run check` | The gate before every hand-back: typecheck, lint, format check, conventions, then the tests |
| `npm run check:fast` | Typechecks the workspaces you changed, then lints the changed files; no tests |
| `npm run build` | Builds the backend and the desktop (cached; a second run is instant) |
| `npm run lint` | ESLint over the repo on two threads, with the house config in the root `eslint.config.mjs` |
| `npm run typecheck` | Typechecks every package, two at a time |
| `npm run check:conventions` | knip, dependency-cruiser over the source folders, and the house check on Base UI imports |
| `npm test` | The tests of the root scripts, then every package's unit tests and the backend's end-to-end suite, two at a time (`--concurrency=2`): more at once ran a 16-core laptop out of memory beside other work, and failed tests on fixed timeouts that pass alone |
| `npm run format` | Prettier writes every file it covers (Markdown stays out); `format:check` only checks |
| `npm run docs` | Builds the documentation site in `apps/docs` (corpus pages plus the generated API reference) |
| `npm run version:bump -- --stage` | Bumps the minor version; the project runs it before each commit |

The browser checks are Playwright, run by hand against the dev container on <http://localhost:5173>: `OS_E2E_PASSWORD=<the dev owner's password> npm run e2e -w @imbatranim/core`. They cover the focus ring, reduced motion, the type size, the theme switch and the phone widths; `npm run check` never runs them. The password is the one in [infrastructure/README.md](../infrastructure/README.md#the-dev-containers-sign-in). Each run keeps its session and results in a temporary folder of its own, so runs against two servers can go side by side, while two against one server still share its settings, the theme among them; `OS_E2E_DIR` names a folder that lasts, for `--last-failed`, and the session stays in it.

To add an app to the desktop, see [adding-an-app.md](adding-an-app.md).

## Where it runs

ImbatranimOS is a server you run on an operating system you already have, in a Docker container or, without Docker, [as a systemd service](#run-it-without-docker). You open it from a browser on the same machine: both ways answer on `127.0.0.1` only. To open it from another device with Docker, drop the `127.0.0.1:` prefixes in `infrastructure/docker-compose.yml`, which puts plain HTTP on your network, or put an HTTPS proxy in front ([infrastructure/README.md](../infrastructure/README.md)). The Browser app needs HTTPS anywhere but `localhost`. The kiosk and the bootable ISO are gone (2026-12-15).
