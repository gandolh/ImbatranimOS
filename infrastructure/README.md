# ImbatranimOS — infrastructure & deployment

One container is the computer: Alpine + Node, NestJS serves the built React
desktop **and** the API on a single port (`8080` in prod). This document
covers running it and the **HTTPS / identity** story.

## Run it

```bash
# Prod (the friend-run experience): desktop + API on :8080
docker compose -f infrastructure/docker-compose.yml up imbatranimos

# Dev (HMR): Nest watch + Vite, two ports (3001 API, 5173 desktop)
npm run dev     # scripts/dev.mjs: docker compose --profile dev watch
```

Each service has its own Compose profile: production is `prod`, the dev
container is `dev`. A command that names a service, like the first one above,
turns its profile on by itself; `--profile prod up` does the same. With no
profile and no service named, Compose starts nothing, so `npm run dev` never
builds or starts production beside the dev container.

The first visit sets the owner's name and password (no default password ever
exists), and every visit after that asks for it. Set `SETUP_TOKEN` to make the
first claim also need a token only you know (see Identity below).

## Deploying: build with `infrastructure/image.sh`

On a server that deploys from git, build with the script, then start as usual:

```bash
infrastructure/image.sh
```

```bash
docker compose -f infrastructure/docker-compose.yml up -d imbatranimos
```

The script builds the image's slow parts once each, as local images tagged by
the hash of what they are made from: `imbatranim-runtime-base` (Alpine's
packages and Nix), `imbatranim-wayland-host-bin` (the host's binary),
`imbatranim-deps` (the build's `node_modules`) and `imbatranim-proddeps-bin`
(production's). A deploy that changes only the code reuses all four and builds
the code alone; one that changes the host, a dependency or the Nix pin rebuilds
that part. No registry is involved: the tags stay on the machine.

Why it matters: BuildKit removes cache mounts unused for 48 hours, and any prune
removes the rest of the build cache, so with plain `docker compose build` a
deploy after a quiet week compiled the Rust host and downloaded every package
again. Measured 2026-11-24 on four cores: a code-only deploy after the build
cache was pruned took 181 s with `docker compose build` and 28 s with the
script, which also needs no Rust toolchain for it.

- `--dry-run` prints which parts it would build and the tags.
- After a build it keeps each part's newest two tags (the current one and the
  one before, for a rollback) and removes the untagged images earlier builds of
  `imbatranimos:1.0` left.
- Clean up with `docker image prune -a --filter label!=imbatranim.base`, not a
  bare `docker image prune -a` or `docker system prune -a`: no container uses
  the bases, so those remove them and the next deploy is cold again.
- `docker compose build` alone still works: the build arguments default to the
  Dockerfile's own stages, so it builds everything, as before.

## Developing (contained)

`npm run dev` runs **`docker compose … --profile dev watch`** through
`scripts/dev.mjs`: install, build, watch and serve all happen in the container,
and compose `watch` syncs your edits from `apps/` and `packages/` into the
container's own filesystem (node_modules excluded — the container owns its
deps). Dependency changes (`package-lock.json`, root `package.json`,
`turbo.json`, the Dockerfile) trigger an image rebuild instead of a sync. There
are no bind mounts and no per-add-on volume list to keep in sync — adding an
add-on needs no infrastructure edit.

Every commit bumps the version in `package.json`, the lockfile and the
Dockerfile, and none of that should rebuild anything (2026-11-03). Two pieces
keep it from doing so:

- The image's `manifests` stage takes the version out of `package.json` and
  the lockfile (`scripts/normalise-manifests.mjs`), and `npm ci` runs on that
  output, so its layer is reused until a dependency changes. Measured: a
  version-only change rebuilt the dev image in 4 s instead of 4 min 31 s.
- `scripts/dev.mjs` keeps the same version-free copies of the two and of the
  Dockerfile in `infrastructure/.dev-deps/` (gitignored), rewritten only when
  their content changes, and compose watches those instead of the originals.

The dev stage gives `imbatranim` only what the dev servers write (`.turbo`,
the backend's `dist`, Vite's caches); `node_modules` stays root's.

The host needs **Docker plus Node/npm for editor IntelliSense only**:

```bash
npm run install:tooling   # npm install --ignore-scripts — no python3/make/g++
```

`--ignore-scripts` skips the native compilation of `better-sqlite3`/`node-pty`,
so the host never needs a C toolchain; all JS and `.d.ts` still install, which
is what the editor, eslint and tsc read. Caveat: host-run paths that _execute_
those modules (`npm run dev:local`, `backend`'s tests) need the real compile
— `install:tooling` is editor-only. `npm run dev:local` (`turbo dev` on the
host) remains as the escape hatch for a host with the full toolchain.

### The dev container's sign-in

The dev container runs the same sign-in as every other setup. Its owner is:

- name: `Developer`
- password: `Testing1234#`

**This is the password for local development only. Do not use it on any
other environment.** It lives in the dev volume (`imbatranim-home-dev`), so a
fresh volume asks you to set up the machine again; use the same password so
this stays true.

## HTTPS decision: reverse-proxy TLS (not built-in)

**Decision: terminate TLS in a reverse proxy (Caddy recommended), not in the
app.** Rationale:

- Keeps the single-container story simple — no cert storage, ACME client,
  renewal cron, or privileged :443 bind inside a container that runs as the
  unprivileged `imbatranim` user (no sudo, invariant of the project).
- Caddy does automatic Let's Encrypt certs + renewal in ~4 lines and is the
  natural front door for an internet-exposed box.
- The app stays plain-HTTP internally, so **use on `localhost` needs no TLS
  at all**: you open `http://localhost:8080`. The compose file publishes on
  `127.0.0.1` only, so another device reaches it only after you drop that
  prefix or put a proxy in front.

Built-in TLS was considered and rejected: it would drag a cert lifecycle and
either a root-capable bind or extra capabilities into the runtime image, for
no benefit over a 4-line proxy.

### Caddy recipe

See [`Caddyfile.example`](./Caddyfile.example). Minimal form:

```caddyfile
os.example.com {
    reverse_proxy imbatranimos:8080
}
```

Caddy provisions and renews the certificate automatically. Point it at the
container (same Docker network) or at `localhost:8080`.

### Behind an HTTPS proxy

The app defaults to **plain-HTTP-safe** settings, so it works on `localhost`
as it is, and nothing needs switching when a TLS proxy fronts it: the local
session cookie is marked `Secure` whenever the proxy reports the browser used
HTTPS (`X-Forwarded-Proto`). `COOKIE_SECURE` and `SESSION_TTL_HOURS` no longer
exist.

| Env var       | Default | Effect |
|---------------|---------|--------|
| `TRUST_PROXY` | `false` | `true` takes a client's address from the last entry of `X-Forwarded-For`, which is the one the proxy wrote. Set it where every request comes through one proxy that writes this header, as Caddy does by default. If another proxy stands in front of Caddy, let Caddy write the client's address: `header_up X-Forwarded-For {client_ip}`, with that proxy in Caddy's `trusted_proxies`. Without it `{client_ip}` is the other proxy's address. With it off, every client shares the proxy's address and therefore the sign-in backoff. |
| `SETUP_TOKEN` | unset   | When set, claiming an unclaimed machine also needs this token. |
| `LISTEN_ADDRESS` | `127.0.0.1`, and `*` in the image | Which address of the machine the desktop's port and the Browser's answer on: one IP address, or `*` for all. |

## Identity (what ships)

One sign-in, the machine's own (the only one since 2026-10-07, in
the estate too). A standalone run, a friend's install, the production
deploy all use it.

- **A single owner**, stored in SQLite (`local_owner`), with the password
  hashed with **scrypt** (`node:crypto`, so no native module). No default
  password: the first visit creates it, optionally gated by `SETUP_TOKEN`.
- **Sessions:** a random token in an `httpOnly`, `SameSite=Lax` cookie
  (`imb_session`). Only its SHA-256 is stored server-side, and a session
  lasts 30 days. Log off ends it. Changing the password ends every other
  session, and a restore from backup ends them all.
- **Backoff:** in memory. The first 5 failures are free, then the wait
  doubles from 1 s, capped at 15 min. It resets on a successful sign-in and
  on restart. With `TRUST_PROXY` on, each address that gave the right
  password has a count of its own (the last 100 of them, until a new password,
  a restore or a restart), and all other addresses share one. With it off, each
  address has a count.
  An IPv6 address counts by its first 64 bits.
- No two-factor.
- **CSRF:** the `SameSite=Lax` cookie **plus** an Origin check on all
  state-changing requests (POST/PUT/PATCH/DELETE). A present `Origin` must
  match the request host or the configured `FRONTEND_URL`. An absent Origin
  (same-origin GET, non-browser clients) is allowed.
- **A host of its own:** give the desktop a host name that it shares with no
  other app. On a host shared with other apps, a script of one of those apps
  can send requests with the desktop's session.
- **Every** API route needs a session except `GET /api/identity`, the
  setup/sign-in/sign-out routes, the `/health` check and the static desktop
  assets. The Terminal's WebSocket is authenticated by the same check.
- **Cover screen** hides the desktop but is not a lock.
- **Old variables:** an environment that still sets `WARD_*` (from before
  2026-10-07) boots normally and logs one line naming them as ignored.

## The Browser's second port

The Browser app shows real websites through the machine: Scramjet rewrites
each page, and a Wisp relay in the backend carries its traffic. Proxied pages
run in a frame on an origin of their own, **never the desktop's**: there, a
page that escaped the rewriter could act with your session and open a shell.
So the backend listens on a second port, `BROWSER_PROXY_PORT` (compose: 8081
prod, 3002 dev), which serves only the proxy's fixed files and the relay.

- **Unset, the Browser is off** and says so; nothing else changes.
- The proxy origin is `FRONTEND_URL`'s scheme and host on that port. Open the
  desktop at the address `FRONTEND_URL` names: the proxy page lets only that
  origin frame it.
- **Behind a TLS proxy**, give the second port its own site or port and set
  `BROWSER_PROXY_ORIGIN` to where browsers reach it, for example
  `https://web.example.com`. It must differ from the desktop's origin (the
  backend refuses to start otherwise). A second address of the desktop needs a
  proxy address of its own: see [Reach it over Tailscale](#reach-it-over-tailscale). Proxy WebSockets to it too: the relay
  is `/wisp/`.
- The Browser needs a secure context for its service worker: HTTPS, or
  `localhost`. Over plain HTTP on a LAN address it reports that and stops.
- **Egress:** the relay connects only to public unicast addresses on ports
  80, 443, 8080 and 8443, judged after DNS resolution on every answer. No
  RFC 1918, loopback, link-local (cloud metadata), CGNAT or IPv6 local
  ranges. This is stricter than the REST client on purpose (see the
  decisions on the REST client and the proxied browser).
- **Sign-ins:** proxied sites' cookies are kept by the machine, AES-GCM
  encrypted in the database, with the key in
  `.imbatranim/browser-profile.key` beside it. Backups leave the key out, so a
  backup carries only ciphertext; restoring one elsewhere signs the Browser
  out of every site.

## Reach it over Tailscale

Behind a public tunnel, every key press goes out to the internet and back, also when you sit beside the machine. A
second address on a private network is the short way, and the public address stays as it is. Tailscale is the example
here. It runs on the machine, not in the image, and forwards to the two ports the compose file already publishes on
`127.0.0.1`. A WireGuard network with a proxy and a certificate of your own works the same way.

1. Turn on HTTPS certificates for your Tailscale network
   ([Tailscale's steps](https://tailscale.com/docs/how-to/set-up-https-certificates)). The machine's name then ends
   up in a public certificate log that anyone can read, so rename the machine first if its name says too much.
2. On the machine, forward the desktop and the Browser app's proxy, each to a port of its own
   ([the command's page](https://tailscale.com/docs/reference/tailscale-cli/serve), read on 2026-12-27):

   ```bash
   tailscale serve --bg --https=443 localhost:8080
   tailscale serve --bg --https=8443 localhost:8081
   ```

   `--bg` keeps both running after a restart. `tailscale serve status` lists them, and the same command with `off` at
   the end stops one. Only devices in your Tailscale network reach them. `tailscale funnel` isn't wanted here: it
   opens a port to the whole internet.
3. Name the address in `infrastructure/.env`, and start the container again with the `up` command you use:

   ```bash
   EXTRA_ADDRESSES=https://desk.example.ts.net|https://desk.example.ts.net:8443
   ```

4. Open `https://desk.example.ts.net` and sign in. Each address has its own cookie, so you sign in once at each.

**`EXTRA_ADDRESSES`** is a comma-separated list. An entry is the desktop's address, then after a `|` the address of
its Browser proxy. Without the second part the Browser app is off at that address and says so. The host a request asks
for picks the entry, and a host that isn't listed gets the main address's answers (`FRONTEND_URL`). Every address in
the list is `https://`, a name and at most a port, and none is used twice: a page shown in the Browser app would
otherwise run with a desktop's rights. The backend refuses to start on a list that breaks this and says which entry.
Unset, nothing changes.

- **HTTPS is part of it.** On plain HTTP a browser turns off the video decoder, the sound of Linux apps and part of
  the clipboard.
- **The machine's own sign-in stays.** Tailscale adds headers that say who is asking. The backend ignores them,
  because anything between the browser and the machine could send them too.
- **Direct or relayed.** `tailscale status` on the machine shows `direct` beside a device that is connected straight
  to it, and `relay` or `peer-relay` beside one whose traffic takes a detour. A relayed connection can be as slow as
  the tunnel.

Tested with two names behind Caddy on 2026-12-27: the sign-in, the Terminal, a Linux app and the Browser app work at
both. Tailscale Serve itself is untested, and so is whether live connections (the Terminal, Linux apps, the Browser
app) pass through it.

## Without Docker

`native/install.sh` runs the same server as a systemd service, for Debian 13 and Ubuntu 26.04 on x86_64. How to use it
is in [getting-started.md](../docs/getting-started.md#run-it-without-docker). Docker stays the default, because the
service's wall is thinner. This section says what the wall is made of.

**Which address it answers on.** `LISTEN_ADDRESS` names one IP address of the machine, or `*` for all of them, and
covers both ports. Unset it is `127.0.0.1`. The image sets `*`, because nobody outside a container reaches its
`127.0.0.1`; there the compose file's `ports` decide.

**Settings** are in `/etc/imbatranim/imbatranim.env`, which root alone may read. The script writes `FRONTEND_URL`,
`LISTEN_ADDRESS`, `PORT`, `BROWSER_PROXY_PORT` and a random `SETUP_TOKEN` there and leaves every other line as it is.
Behind an HTTPS proxy add `TRUST_PROXY=true` and `BROWSER_PROXY_ORIGIN` as described above, then run
`systemctl restart imbatranim`.

**Where things are.** The program and its Node are in `/opt/imbatranim` and belong to root, so the desktop can't change
its own code. The home is `/home/imbatranim`, the same path as in the container, so a backup made in one restores in
the other. The build runs as `nobody` in a temporary folder.

### What the service may not do

Each line is a directive of [`native/imbatranim.service`](./native/imbatranim.service). "It" is everything that runs
there: the server, a Terminal's programs, Linux apps, the servers of Marketplace apps.

| Directive | What it stops |
|---|---|
| `User=imbatranim` | Running as root, or as a person. The account has no password and an end date in 1970, so no `ssh` with a key put into the home either: that shell would be outside this wall |
| `NoNewPrivileges` | `sudo`, `su` and every program that takes its owner's rights |
| `CapabilityBoundingSet=`, `AmbientCapabilities=` | Any piece of root's rights. Ports below 1024 too |
| `RestrictSUIDSGID` | Making a program that runs with the desktop's rights when somebody else starts it. `chmod g+s` on a folder fails too |
| `ProtectSystem=strict` | Writing anywhere but the home, `/nix`, its own `/tmp` and `/var/tmp`, and `/dev/shm` |
| `ProtectHome=tmpfs`, `BindPaths=/home/imbatranim` | Seeing other people's homes, `/root` and `/run/user`: they look empty |
| `ReadWritePaths=-/nix` | Nothing. It lets Nix install Linux apps, when `/nix` is there |
| `InaccessiblePaths` for `/mnt`, `/media`, `/srv` | Reading other disks and what the machine serves |
| `InaccessiblePaths` for `/run/dbus` | Asking the machine's own services for something. Over that bus an account may have programs started for it outside this wall (`loginctl enable-linger`) |
| `PrivateTmp` | Reading the temporary files of others, and leaving some for them |
| `PrivateDevices` | Disks, cameras, the graphics chip. `/dev/null`, `/dev/urandom` and terminals stay |
| `ProtectProc=invisible` | Seeing the processes of other accounts. System Monitor lists its own only |
| `PrivateIPC` | Sharing System V memory and message queues with others |
| `RestrictAddressFamilies` | Every kind of socket but Unix, IPv4, IPv6 and netlink: no raw packets, no Bluetooth |
| `ProtectHostname`, `ProtectClock` | Changing the machine's name or its time |
| `ProtectControlGroups` | Changing its own memory limit |
| `ProtectKernelTunables`, `ProtectKernelModules`, `ProtectKernelLogs` | Changing `/proc/sys` and `/sys`, loading a module, reading the kernel's log |
| `RestrictNamespaces` | A sandbox of its own, which opens much of the kernel to an ordinary account. Browsers run without that layer, as in the container |
| `RestrictRealtime` | Taking a processor for itself |
| `LockPersonality`, `SystemCallArchitectures=native` | Old kernel behaviour and 32-bit programs |
| `SystemCallFilter` | Calls that a service doesn't need: mounting, debugging other programs (`strace`, `gdb`), `io_uring`, the kernel's keyrings. Refused with "Operation not permitted" |
| `MemoryMax=2G`, `MemorySwapMax=0` | Taking more than 2 GiB of the machine. `OOMPolicy=continue` keeps the desktop up when the kernel ends a Linux app for it |

`systemd-analyze security` gives the file 1.6 of 10, "OK", where 0 is the tightest (systemd 257, 2026-12-29). To change
a line, use `systemctl edit imbatranim`: the next `install.sh` writes the file itself again.

### What the container does that this doesn't

- **A file system of its own.** In the service a Terminal reads what every account of the machine may read: the names in
  `/etc/passwd`, the installed programs, settings and logs that are open to all.
- **A network of its own.** The service shares the machine's. From the desktop one reaches whatever listens on the
  machine's `127.0.0.1`, such as a database or a printer's page, and those often ask for no password there. The other way
  round, every account on the machine reaches the desktop's sign-in page and the servers of installed Marketplace apps,
  which listen on `127.0.0.1` and ask nobody who they are. On a machine shared with people you don't trust, use Docker.
- **`/run` and `/dev/shm` of its own.** The sockets of the machine's programs are visible, and those open to every
  account answer. `/dev/shm` is the machine's: others see the names there.
- **One set of programs.** The image pins its programs. Here `git`, `tar` and the rest are the distribution's, with its
  updates.
- **A clean end.** Removing a container leaves nothing. `uninstall.sh` leaves the packages that came from the
  distribution, and `/nix`.
- **Docker's AppArmor profile,** on machines that have it.

And two things the service does that the container doesn't: it has a memory limit from the start, and `sudo` and `su`
can't work in it at all.

### Linux apps without Docker

Without Nix and the Wayland host, Settings → Linux apps says that they aren't available on this machine, and everything
else works. The script installs neither. What they need is what the image sets up: Nix for one user
([nixos.org](https://nixos.org/download/)) with `/nix` owned by `imbatranim`, the files of
[`nix/setup-image.sh`](./nix/setup-image.sh), the `NIX_*`, `FONTCONFIG_FILE`, `LOCALE_ARCHIVE` and `XDG_DATA_DIRS`
variables of the [Dockerfile](./Dockerfile) in the settings file, and the host built with `cargo build --release` in
`apps/wayland-host` and put at `/usr/local/bin/imbatranim-wayland-host`. Nobody tried this yet.

### Checking the scripts

`native/check-install.sh` runs both scripts for real, as root, and compares what is on the disk after a second run. It
makes and deletes the account and its home, so it refuses to run outside a container. It builds the desktop, so it takes some minutes:

```bash
docker run --rm --memory 3g -v "$PWD:/src:ro" debian:trixie-slim sh -c \
  'apt-get update -qq && apt-get install -y -qq systemd >/dev/null && sh /src/infrastructure/native/check-install.sh'
```

No systemd runs there, so it can't see the service start. After a change to the service file, run
`systemd-analyze verify` and `systemd-analyze security --offline=true` on it.

`native/node.sha256` pins the Node that the script downloads. Change it together with `.nvmrc`, or the script stops.

## Linux apps and Nix

Linux apps (Firefox is the first) come from Nix, not from Alpine. Nix runs
single-user as `imbatranim`, so installing one needs no sudo:

```bash
nix profile add nixpkgs#firefox    # `nix profile install` is the older name
```

- **The volume.** `/nix` is its own named volume, `imbatranim-nix`
  (`imbatranim-nix-dev` for the dev container), owned by `imbatranim`. Apps
  survive `docker compose down` and `up` and image rebuilds. The image holds
  Nix itself, never the apps. All of Nix's state lives in the volume, profiles
  and caches included (`NIX_STATE_HOME`, `NIX_CACHE_HOME`, `NIX_CONFIG_HOME`
  and `NIX_DATA_HOME` point into `/nix/var/imbatranim`), and nothing lands in
  the home folder, so Settings → Backup leaves Linux apps out.
- **Self-contained.** The image carries Nix, the base profile and the
  package index; booting never downloads anything, and the host needs only
  Docker. Only installing an app reaches the network (`cache.nixos.org`, and
  `github.com` once per volume for the pinned nixpkgs source).
- **The base profile.** `imbatranim-base` holds DejaVu fonts and glibc's
  UTF-8 locale archive, which Nix apps need on a host that isn't NixOS. The
  image build installs it into the image's `/nix`, and Docker copies that
  into a new Nix volume. A volume made before it never gets it: the
  entrypoint logs that the base is missing and boots anyway, and
  `docker volume rm infrastructure_imbatranim-nix` (which also removes the
  installed apps) gets it back from the image. After a pin move an existing
  volume keeps its older base, which is fine: fonts and locales don't need to
  match the pin. DejaVu has no CJK glyphs; for Chinese, Japanese or Korean
  text, install `noto-fonts-cjk-sans` (or the smaller `wqy_microhei`) from
  Settings → Linux apps, then restart the app.
- **The fonts file.** [`nix/fonts-conf.sh`](./nix/fonts-conf.sh) prints the
  file `FONTCONFIG_FILE` names, and the image build writes it. It gives the
  names apps ask for (`Sans`, `Adwaita Sans`, `Sans Serif` and so on) their
  DejaVu family, and any name it doesn't know ends at DejaVu Sans. After a
  change to it, run its check, `check-fonts.sh`, which asks fontconfig and so
  needs the dev container running (the prod image has no `fc-match`; where
  that or the base profile is missing, the check says that nothing was checked
  and fails). From the repo root:

  ```sh
  tar -c infrastructure/check-fonts.sh infrastructure/nix/fonts-conf.sh | docker exec -i infrastructure-dev-1 \
    sh -c 'd=$(mktemp -d) && tar -x -C "$d" && sh "$d/infrastructure/check-fonts.sh"; s=$?; rm -rf "$d"; exit $s'
  ```

- **The pin.** `nixpkgs` means one release snapshot, set in
  [`nix/nixpkgs-pin.env`](./nix/nixpkgs-pin.env) and nowhere else: the
  release, the snapshot's directory on `releases.nixos.org` and its commit.
  The image build writes the commit into the system flake registry,
  `/etc/nix/registry.json`, checks it against the snapshot's `git-revision`,
  and bakes the snapshot's `packages.json.br` into
  `/usr/share/imbatranim/nix/` for the Linux apps pane to search offline. To
  move it, open `https://channels.nixos.org/<release>`, which redirects to
  `https://releases.nixos.org/nixos/<version>/<snapshot>/`, copy the snapshot
  name and its `git-revision` into the file, and rebuild. The build stops
  with that instruction while the snapshot is empty. Installed apps stay at
  their old commit until the next Update. `npm test` then fails until the two
  download sizes that Settings shows for its icon sets are read again at the
  new commit: `nix path-info --json --eval-store auto --store
  https://cache.nixos.org nixpkgs/<commit>#fluent-icon-theme
  nixpkgs/<commit>#whitesur-icon-theme` gives each `downloadSize` in bytes, on
  any machine that has Nix.
- **Updates.** Settings → Updates moves the pin without a new image. Check
  asks `channels.nixos.org` for the newest snapshot of the release, and of
  the next release, and lists the installed apps whose versions change.
  Update or Upgrade writes the new commit into the user flake registry,
  `$NIX_CONFIG_HOME/registry.json` on the Nix volume (Nix
  reads it before the image's), downloads that snapshot's package list, and
  rebuilds every installed app and Xwayland on it with `nix profile upgrade`.
  The previous pin's profile generation stays for Go back, which rolls the
  profiles back to it; a later move deletes anything older and runs
  `nix store gc`, so two pins are kept, never three. The record is
  `/nix/var/imbatranim/linux-apps/pins.json`, beside the package lists. An
  image whose pin is at least as new as the moved one wins at boot: the
  registry entry and Go back are dropped. When installed apps were built from
  another commit than the current pin (each profile element's locked `url`
  names it), Rebuild runs the same `nix profile upgrade` onto the current pin,
  moves nothing, and deletes the builds it replaced; Go back's generation
  stays. Only the buttons reach the network; boot never does.
  Free space deletes the generation Go back needs.
- **Building the image needs the network**: `releases.nixos.org`,
  `github.com` and `cache.nixos.org`, besides the Alpine and npm mirrors.
- **No build sandbox, and no building.** [`nix/nix.conf`](./nix/nix.conf)
  sets `sandbox = false`, because the sandbox needs user namespaces that an
  unprivileged container doesn't get, and `max-jobs = 0`, so a package with
  no binary in `cache.nixos.org` fails instead of compiling on the machine.
  With nothing built here, the derivations an install evaluates are never
  needed again, so `keep-derivations = false` lets a garbage collection
  remove them too.
- **What it costs** (measured 2026-11-03 at `nixos-26.05.13446.7dcdd87373d7`).
  Nix added 95 MB to the prod image: Nix and its libraries, the base profile
  (15 MB) and the package index (9.4 MB) are most of that. The whole image is
  338 MB today (measured 2026-12-18).
  Firefox 159 is a 446 MiB download that unpacks to 1.4 GiB in `/nix`, and
  the first install also unpacks the pinned nixpkgs source (470 MB), which
  `nix store gc` removes again. Plan the Nix volume's disk for that.
- **Unfree packages** are allowed. The image sets `NIXPKGS_ALLOW_UNFREE=1`,
  and Nix only reads it with `--impure`:
  `nix profile add --impure nixpkgs#<name>`.
- **What a Nix app gets.** Terminal shells have the profile first on `PATH`,
  plus `LOCALE_ARCHIVE`, `FONTCONFIG_FILE` (fonts from the base profile and
  the user's, the font cache in `/nix`), `XDG_DATA_DIRS` and a private
  `XDG_RUNTIME_DIR` (`/run/user/1000`). There is no session D-Bus. The
  backend's own `PATH` leaves the profile out, so a Nix copy of `git` or `tar`
  never replaces the image's. The image sets `LANG=C.UTF-8`, so every program
  takes every letter, with English words, no regional formats and sorting by
  code point. A `LANG` or `LC_ALL` set in a shell, or for one app, counts there.
- **Their lifetime.** Linux apps live with their desktop, as its Terminal
  shells do. Closing the tab leaves the desktop: the shells and their jobs run
  on, and the apps freeze 30 s later (SIGSTOP), as they do under the cover
  screen, until the tab is back. `DESKTOP_KEEP_HOURS` says how long a left
  desktop waits: `24` when unset, `500` at most, and `0` for 30 s with
  nothing frozen. After it, and at once on a log off, the shells are hung up
  and each app's process group gets SIGTERM, then SIGKILL 5 s later. A frozen
  app costs memory and no CPU, so set fewer hours on a small server. A new
  password ends every desktop but the ones open on the sign-in that changed
  it, and a restore ends them all. PID 1 is `tini`, so
  the processes an app leaves behind when its parent dies are reaped
  rather than left as zombies.
- **Their windows.** A Linux app's display is the Wayland host
  (`apps/wayland-host`, Rust, built in its own image stage). The backend
  starts it when the first tab signs in, and each tab gets its own socket,
  `$XDG_RUNTIME_DIR/wayland-<tab's session id>`, which that tab's Terminal
  shells have in `WAYLAND_DISPLAY`. Windows reach the tab as lossless images
  over `/api/wayland`, behind the same sign-in as the Terminal. The dev image adds `foot` to test with:
  `foot &` in the Terminal opens a window. How the pieces talk:
  [`apps/wayland-host/PROTOCOL.md`](../apps/wayland-host/PROTOCOL.md).
- **X11 apps.** Each tab also reserves an X display (`/tmp/.X11-unix/X<n>`,
  in `DISPLAY`), and the Wayland host starts Xwayland on it when the first
  X11 app connects. Xwayland isn't in the image: the Linux apps pane installs
  it into its own profile, `$NIX_STATE_HOME/profiles/imbatranim-xwayland`,
  with the first app whose closure holds libX11, and removes it with the
  last. Measured 2026-11-05 at the pin: Xwayland 24.1.14 is a 126 MiB
  download that unpacks to 421 MiB on its own (libdecor brings GTK 3), and
  adds 5 MiB to a store that holds Firefox.

## How much memory to give it

**2 GiB with Linux apps, 512 MiB without them.** The compose file sets no
limit, so the container may take what the machine has. Set one when other
things run on the same machine: a heavy page in Firefox then can't take
their memory.

| What runs | Memory of its own |
|---|---|
| The OS at rest, nobody signed in | 40 MiB |
| One desktop with all 17 built-in apps open | 47 MiB |
| The OS during a backup, a large archive or a Marketplace build | about 130 MiB, for a moment |
| Firefox with one window, idle | 590 MiB |
| Firefox playing a 480p video | 619 MiB |

"The OS" is the backend, the Wayland host and the session buses. The
numbers are anonymous memory, the part that the kernel can't take back. File
cache comes on top, and the kernel gives it back when the container needs
the room, so `docker stats` shows more than this.
[The measurements](../corpus/wiki/research-memory-measured.md) say how each
number was taken.

- **Why 2 GiB.** The OS and one Firefox take about 0.7 GiB. The rest is for a
  second large app, or a heavy page. Under 1 GiB one Firefox still played its
  video, at 489 MiB, with little room for anything else.
- **Why 512 MiB.** Without Linux apps the OS stays under about 130 MiB. The
  rest is for the Terminal's programs, what a Marketplace build starts, the
  servers of Marketplace apps, and file cache. These sizes were read in a
  container with 2 GiB, so raise the limit if you build or compile a lot.

To set a limit, add an override beside the compose file:

```yaml
# infrastructure/compose.cap.yml
services:
  imbatranimos:
    mem_limit: 2g
    memswap_limit: 2g # the same number, so no swap on top of it
```

```bash
docker compose -f infrastructure/docker-compose.yml -f infrastructure/compose.cap.yml up -d imbatranimos
```

**At the limit**, the kernel kills a process inside the container, and Linux
apps go first: every app launched from Start, and every Terminal shell (so
what it starts), gets `oom_score_adj` 1000; the backend, the Wayland host and
the session buses stay at 0. Firefox sets its own main process back to 0
while it starts, so the backend raises it again at 5 s and 30 s; Firefox's
content processes keep the scores Firefox gives them (133, 200). Forced past
a 1 GiB limit (a page allocating until it couldn't), the kernel killed
Firefox twice over, its windows closed, the tab showed "Firefox was stopped.
The machine ran out of memory.", and the backend and the container carried
on.

## Native modules note

`better-sqlite3` and `node-pty` are native addons, compiled in the `deps` /
`proddeps` stages, which carry `python3 make g++`. The final prod image ships
the compiled `.node` binaries and no compiler. The password hash needs none:
scrypt is built into Node.
