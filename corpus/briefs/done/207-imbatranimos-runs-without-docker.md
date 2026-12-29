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
  `MemoryMax=2G`, and no capabilities.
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

## Outcome (2026-12-29)

Steps 1 to 4 are built: the listen setting, the places that differ between BusyBox and GNU, the service file, and both scripts with the docs. Steps 5 and 6, the
trial on a fresh machine and the four attempts from the desktop's Terminal, are the Owner steps below. Ready for test.

**The install was read, not run.** The build inside it needs an `npm install` and minutes of a machine, so no run went to its end. The list of what was read is below.

### Step 1: the address

- `LISTEN_ADDRESS` covers the desktop's port and the Browser proxy's. Unset or empty it is `127.0.0.1`; it takes one IP address, or `*` for all. A name, a list, a range
  and an address with a port stop the start with one sentence.
- The image has `LISTEN_ADDRESS=*` in the `ENV` of `prod` and in that of `dev`. The brief says one line; without the second the dev container's ports 3001 and 3002 would answer
  nobody outside it. `docker-compose.yml` is untouched.
- `test/listen-address.e2e-spec.ts` starts the real server and knocks from `127.0.0.2` and from the machine's own network address: both ports refuse. With
  `LISTEN_ADDRESS=127.0.0.2` it answers there alone. It passed on Debian and on Alpine. `env.schema.spec.ts` covers the values, `*` too. It opens nothing to the network, so
  a server on `*` was not started by a test here: the built image's tests show that.

### Step 2: BusyBox and GNU

The backend's tests ran on Debian 13 as an ordinary user, before any repair: 2,849 of 2,873 unit tests passed, 8 were skipped, and all 295 end-to-end ones passed. Of the 16 that
failed, 3 were the pictures. The others were the test container's: 9 lacked the Wayland host's fixtures, 2 needed something that collects ended processes, and 2 backup tests ran
into their 5 seconds on a busy machine. Each of the 16 passed in a later run.

| Place | How it was checked with both |
|---|---|
| A backup while a file grows (`backup.service.ts`) | `backup.live-home.spec.ts`, new. Failed with GNU `tar` first ("tar exited 1: file changed as we read it"), passes with GNU's and with BusyBox's |
| "Compress" in Files, into the folder that is packed (`archive.service.ts`) | The same spec, the same way |
| A file that lost its end while it was packed | The same spec: no backup with either |
| Previews, the options of `vipsthumbnail` (`thumbnails.process.ts`) | `thumbnails.service.spec.ts` with the real program of Debian (8.16): failed first, passes now. The image's 8.18 was read in its source: `-o` and `-e` are there, hidden from its help |
| Previews, the memory limit | The same spec on Debian: failed first. That musl ignores `MALLOC_ARENA_MAX` was read |
| `ps` | Nothing to do: the list comes from `/proc` since before this brief |
| `xzcat`, `bzcat`, what `tar` prints, `sync -f` | Nothing to do: the archive and backup specs passed on Debian. `archive.service.spec.ts` ran on Alpine too |

After the change to `backup.service.ts` and `archive.service.ts` these ran again: `backup.live-home`, `thumbnails`, `env.schema` and `archive.service`. The other backup and archive specs did not.
Stored data is as it was: no path, table or file format changed, and the home has the same path in both ways.

### Step 3: the service file

`systemd-analyze verify` (systemd 257, Debian 13): exit 0, no line. `systemd-analyze security --offline=true`: **1.6, "OK"**. What each directive stops:

| Directive | What it stops |
|---|---|
| `User`, `Group` | Root, and a person's account |
| `NoNewPrivileges`, `CapabilityBoundingSet=`, `AmbientCapabilities=` | `sudo`, `su`, any piece of root's rights |
| `RestrictSUIDSGID` | Making a program that runs with this account's rights |
| `ProtectSystem=strict`, `ReadWritePaths=-/nix` | Writing outside the home, `/nix`, its own temporary folders and `/dev/shm` |
| `ProtectHome=tmpfs`, `BindPaths` | Seeing other homes, `/root`, `/run/user` |
| `InaccessiblePaths=-/mnt -/media -/srv` | Reading other disks and served files. Not in the brief's list |
| `InaccessiblePaths=-/run/dbus` | Having programs started outside the wall over the system bus. Not in the brief's list |
| `PrivateTmp`, `PrivateDevices`, `PrivateIPC` | Others' temporary files, the hardware, shared memory and queues of others |
| `ProtectProc=invisible` | Seeing others' processes |
| `RestrictAddressFamilies` | Sockets other than Unix, IPv4, IPv6 and netlink |
| `ProtectHostname`, `ProtectClock`, `ProtectControlGroups` | Changing the name, the time, its own memory limit |
| `ProtectKernelTunables`, `ProtectKernelModules`, `ProtectKernelLogs` | Changing or reading the kernel's insides |
| `RestrictNamespaces`, `RestrictRealtime`, `LockPersonality`, `SystemCallArchitectures=native`, `SystemCallFilter`, `SystemCallErrorNumber=EPERM` | Mounts, user namespaces, a processor for itself, 32-bit programs, debuggers, `io_uring`, keyrings; refused as "Operation not permitted" |
| `MemoryMax=2G`, `MemorySwapMax=0`, `OOMPolicy=continue` | Taking the machine's memory. The last keeps the desktop up when the kernel ends an app |

The other lines are no wall: `Type`, `WorkingDirectory`, `Environment`, `EnvironmentFile`, `RuntimeDirectory` with its mode (0700), `ExecStart`, `KillMode=mixed`, `TimeoutStopSec`, `Restart`, `RestartSec`.

What `security` still marks, and why it stays: `PrivateNetwork` (0.5), `AF_INET` (0.3) and `IPAddressDeny` (0.2), because it is a web server and a Terminal; `PrivateUsers` (0.2), not tried; `@privileged` and `@resources`
in the call filter (0.2 each), because `chown` and `nice` are in them; and 0.1 each for `RemoveIPC` (`PrivateIPC` covers it), `RootDirectory`, `MemoryDenyWriteExecute` (Node compiles while it
runs), `AF_NETLINK`, `AF_UNIX`, `ProcSubset` (System Monitor reads `/proc`), `ProtectHome` (its own home is bound in), `DeviceAllow` (the clock, for reading) and `UMask` (the home is 0700).

What the container did that the service doesn't is in [infrastructure/README.md](../../../infrastructure/README.md#what-the-container-does-that-this-doesnt): a file system, a network, `/run` and `/dev/shm` of its own, pinned programs, a clean end, AppArmor.

### Step 4: the scripts

`bash -n` and `dash -n`: 0. ShellCheck at its warning level: nothing. In a Debian container `install.sh` refused all eleven wrong or missing answers of `check-install.sh`, and its dry run changed nothing. The settings part
ran alone, twice and more, on scratch files: the second time nothing was new, a line of a person's own stayed in its place, and new answers changed only their lines. `systemctl enable` ran twice: 0 and 0. The rest was read:

| Step of `install.sh` | What makes a second run change nothing |
|---|---|
| The answers | Kept in the settings file. Without a terminal, a missing one or a missing `--yes` ends it before it writes |
| Packages from `apt` | `dpkg-query`: it installs what isn't there |
| The account | `getent passwd`, with the name's comment as its mark. Somebody else's account, or one in other groups, ends the script |
| Its end date and the home's mode | Read first, set only when they differ |
| Node | `node --version` of what is there. A new one is checked against `node.sha256` |
| The build | A checksum of the sources, kept in `app/.built-from`. A failed build leaves the old program |
| The settings and the service file | `cmp` and the mode, before it writes |
| `systemctl enable` | It does nothing the second time |
| The start | A restart only when something was new. A mark in `/opt/imbatranim` keeps that for a run that was cut off |

`uninstall.sh` ran nowhere. Read: it asks about the home (without a terminal it needs `--keep-home` or `--delete-home`, and `--yes`), stops and disables the service when its file is there, and removes `/opt/imbatranim` and
`/etc/imbatranim`. It deletes the home only when told to and when the account is the script's. A second run finds nothing to do.

- **Found by checking the account by itself:** `useradd --system` ignores `--expiredate`. As it was left, `ssh` with a key in the home gave a shell outside the wall. `usermod` sets the date now, and the same key is refused.
- **`check-install.sh` is an addition** beside the scripts: it runs both for real in a throwaway container and compares the disk. The part after its refusals hasn't run to its end.

### Acceptance, line by line

- On a fresh Debian 13: **not run**, see the Owner steps. The four attempts of step 6: **not run**, see there.
- The container behaves as before: the setting is `*` there, by the spec. Its tests and both ports on a built image: **not run** in this build.
- The notice on plain http: **open.** It is a sentence that people see and has no drawing, so it is a brief of its own. The docs say what doesn't work there. That the Linux apps pane names what is missing is open for the same
  reason: it says "Linux apps aren't available on this machine".
- `npm run check`: **not run** in this build. Prettier, the backend's type check and ESLint on the changed files: 0. Deploy step: `all`, the owner's.

### Unsure

- The server never ran under the service's call filter. A stand-in for the filter in a container let `node`, `git` and `tar` work, and refused a setuid mode, a user namespace and a packet socket.
- Firefox and other Linux apps under this wall, with Nix: nobody tried.
- A mail server on the machine that reads `.forward` in homes would run what the desktop writes there, outside the wall. Debian installs none by itself.
- `nobody` builds the program, and other services of a machine may run as `nobody` too. The build's folder is closed to everyone else.

### Owner steps

On a fresh Debian 13 (x86_64), as a person who may use `sudo`:

1. `sudo apt-get install -y git && git clone <this repository> && cd ImbatranimOS`
2. `sudo infrastructure/native/install.sh --dry-run`, Enter at each question. It prints a plan and stops. `getent passwd imbatranim` prints nothing.
3. `sudo infrastructure/native/install.sh`, Enter at each question, then `y`. It ends with "It runs. Open http://localhost:8080" and the setup token.
4. `systemctl is-active imbatranim; systemctl is-enabled imbatranim`: `active`, `enabled`. `ss -ltn | grep -E ':808[01] '`: two lines, both `127.0.0.1`. From another device, `curl -m 5 http://<the machine>:8080` is refused.
5. `systemctl show -p ActiveEnterTimestamp imbatranim`, then `sudo infrastructure/native/install.sh --yes`, then the first command again. The script says "Nothing was new.", and the time is the same.
6. `systemd-analyze security imbatranim | tail -1`: 1.6. `systemctl show -p MemoryMax -p OOMPolicy imbatranim`: `2147483648`, `continue`.
7. Open `http://localhost:8080` on the machine and claim it with the token. Then: a Terminal; Files with a picture's preview; pack and unpack a `.zip` and a `.tar.gz`; unpack a `.tar`, `.tar.bz2`, `.tar.xz`, `.gz`, `.xz` and `.bz2`; a backup
   from Settings and its restore; System Monitor, which lists only the desktop's own processes.
8. In that Terminal, each of these must fail: `ls /home/<your account>` ("No such file or directory"); `ls -d /proc/1` (the same); `touch /etc/x` ("Read-only file system"); `head -c 1 /dev/sda` ("No such file or directory"). Two more:
   `sudo -v` (refused, "no new privileges") and `loginctl enable-linger` (no bus). Put the answers into `infrastructure/README.md`.
9. `sudo reboot`. After it `systemctl is-active imbatranim` says `active`, and the desktop has its files.
10. `sudo infrastructure/native/uninstall.sh`, Enter to keep the home, then `y`. `systemctl status imbatranim` finds no such service, and `/home/imbatranim` is there. The same with `--delete-home`: the folder and the account are gone.

If a step fails, `journalctl -u imbatranim -n 50` has the reason.
