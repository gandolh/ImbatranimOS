# Brief 207: imbatranimOS runs without Docker

**Depends on:** none.

**Builder:** Opus: it decides what stands between the internet and a machine when the container is gone.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 from [the rendering plan](../../wiki/research-rendering-plan.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

The OS should run on an existing Linux machine either as a Docker container or as an ordinary web server. Today only the
container is supported. `npm run dev:local` runs it directly, but for development, as your own user, with your own home.

The container does more than package the OS. It keeps the owner's Linux user away from the rest of the machine, caps the
memory, and publishes the port to the machine itself only. A plain install has to do each of these another way. Two
things break first:

- The server listens on every network address (`app.listen(PORT)`, `apps/backend/src/main.ts:46`, and the Browser's proxy
  at `browser-proxy.server.ts:95`). In the container Docker narrows that. Outside it, the sign-in page would be on the
  network over plain http.
- Some code expects Alpine's BusyBox: `ps` in `system.service.ts:325`, `xzcat` and `bzcat` in `archive.service.ts:1041`,
  and reading what `tar` prints.

## Decisions

All settled. None is open.

- **Docker stays the default** and the first thing the docs show. This is the second way, for a machine without Docker.
- **A systemd service on Debian 13 and Ubuntu 26.04** (planner). Other distributions may work and aren't promised.
- **Built from source on the machine,** as the image is. No package and no download of ours.
- **A Linux user of its own, `imbatranim`,** with no password and no sudo. The installer refuses to run the service as
  root or as an existing person's account.
- **It listens on 127.0.0.1 unless told otherwise.** A new `LISTEN_ADDRESS` setting covers both ports. The image sets it
  to all addresses, so the container behaves as today.
- **systemd is the wall** (planner): `NoNewPrivileges`, `ProtectSystem=strict` with only its home and `/nix` writable,
  `ProtectHome=tmpfs` with its own home bound back in, `PrivateTmp`, `PrivateDevices`, `ProtectProc=invisible`,
  `MemoryMax=1G`, and no capabilities.
  The docs say plainly that this is thinner than the container.
- **Linux apps are optional here.** Without Nix or the Wayland host the pane says what is missing. The installer
  doesn't install Nix; the docs link to it.
- **Plain http gets one notice** (planner). When the page isn't in a secure context, Settings → Linux apps and the
  Browser each say what doesn't work there: no sound from Linux apps, heavier video, no Browser. No pop-up.

## Files you OWN

- `infrastructure/native/` (new): the service file, `install.sh`, `uninstall.sh`
- `apps/backend/src/main.ts`, `src/config/env.schema.ts`, `browser-proxy.server.ts`, and the BusyBox places above, with
  their specs
- `infrastructure/Dockerfile`: the one `ENV` line
- The notice in `apps/core/`, `docs/getting-started.md`, `infrastructure/README.md`, a page in `corpus/wiki/`

## Files you must NOT touch

- The sign-in, `docker-compose.yml`, `apps/wayland-host/`

## What to do

1. `LISTEN_ADDRESS` first, with a test that the default isn't reachable from another address.
2. Run the backend's tests in a plain Debian 13 container as an ordinary user, to find what depends on BusyBox. Fix each
   place so that it works with both, and list them in the outcome.
3. Write the service file and check it with `systemd-analyze verify` and `systemd-analyze security`. Record the score.
4. `install.sh` asks everything at the start, prints what it will do, and then runs alone. Running it twice changes
   nothing. `uninstall.sh` stops the service and asks before it deletes the home.
5. Try it in a throwaway virtual machine or systemd container, never on the machine you work on. If neither can run
   here, leave that step to the owner, with the commands.
6. From a Terminal inside the desktop, try to read another user's home, list their processes, write to `/etc` and open
   a device. Each must fail. Put the results in the docs.

## Acceptance

- On a fresh Debian 13: install, claim the machine, Terminal, Files, an archive of each kind, a backup and its restore,
  System Monitor, a restart of the machine.
- The four attempts of step 6 fail.
- The container behaves as before: its tests pass and both ports answer.
- The notice shows on plain http from another address, and not on https or localhost.
- `npm run check` exits 0. Deploy step: `all`, the owner's.
