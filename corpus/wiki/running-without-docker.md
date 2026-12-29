---
summary: Why the way without Docker looks as it does (brief 207, 2026-12-29) - a systemd service on Debian 13 and Ubuntu 26.04 under an account that can't sign in, listening on 127.0.0.1 unless told otherwise, with systemd as the wall. The three doors that are easy to miss (the system bus, ssh with a key in the home, systemd's own answer to a full memory), what differs between BusyBox's programs and GNU's, and what was left out. Docker stays the default.
updated: 2026-12-29
---

# Running without Docker

The container is the default. The second way is `infrastructure/native/`: a service file, `install.sh` and
`uninstall.sh`. How to use it is in [getting-started.md](../../docs/getting-started.md#run-it-without-docker), and every
directive with what it stops is in [infrastructure/README.md](../../infrastructure/README.md#without-docker). This page
keeps the reasons.

## Calls

- **`LISTEN_ADDRESS` is `127.0.0.1` when nobody says otherwise,** and the image says `*`. The server used to listen on
  every address and left the narrowing to Docker, so a plain install would have put the sign-in page on the network over
  plain http. `*` is Node's own way to listen everywhere (IPv6 and IPv4, or IPv4 alone), as before, where `0.0.0.0` would
  have dropped IPv6. A name is refused, because it can mean another address tomorrow.
- **The account can't sign in to the machine.** Everything in the home is the desktop's to write, `~/.ssh/authorized_keys`
  too. With a locked password alone, ssh with such a key gave a shell outside the wall (tried on Debian 13), so the
  account also has an end date in 1970. `useradd --system` drops the end date without a word; `usermod` sets it.
- **The machine's system bus is hidden.** On it, an account may ask for programs of its own that start outside the
  service (`loginctl enable-linger`). The container has no such bus.
- **`OOMPolicy=continue`.** systemd's default stops the whole service when the kernel ends one of its processes for
  memory. In the container Firefox goes and the desktop stays
  ([how much memory](../../infrastructure/README.md#how-much-memory-to-give-it)).
- **`TMPDIR=/var/tmp`.** Debian 13 keeps `/tmp` in memory. An uploaded backup would count against the 2 GiB.
- **`LANG=C.UTF-8`.** A service has no language, and GNU `tar` then spells `ñ` as `\303\261` in its lists. The machine's
  own language would change the words that `tar` and `git` answer with, which the server reads.
- **A setup token always.** In a container only the machine's own ports lead in. Here every account of the machine reaches
  `127.0.0.1:8080`, and the first to come would own the desktop.
- **Built as `nobody`,** in a folder of its own, because `npm ci` runs what packages bring. As the desktop's account, a
  desktop that somebody broke into could change the next version while it is built.
- **Node comes from nodejs.org at a pinned checksum,** since Debian's is older. The distribution's packages come through `apt`.

## BusyBox and GNU

The backend starts programs by name, and the image's are BusyBox's. What differed on Debian 13 (its unit tests as an
ordinary user, 2,873 of them, and the 295 end-to-end ones):

| Place | BusyBox or Alpine | GNU or Debian | What holds for both |
|---|---|---|---|
| A backup or a `.tar.gz` of a file that somebody writes to | Packs what the file had, ends with 0 | Packs the same, says "file changed as we read it", ends with 1 | An end with 1 and only such lines is a good archive (`onlyChangedMeanwhile`) |
| The pictures' preview, options | vips 8.18: `--path`, `--output-profile` | vips 8.16 knows neither | The short `-o` and `-e`, which both know |
| The pictures' preview, memory limit of 256 MiB | musl asks for little | glibc sets 64 MiB of addresses aside for each thread, 320 to 350 MiB in all | `MALLOC_ARENA_MAX=1`: 130 to 175 MiB |

These were the same or already handled: the process list (read from `/proc`, not from `ps`), `xzcat` and `bzcat` (in
Debian's `xz-utils` and `bzip2`), what `tar` prints about names and links, `sync -f`.

## Left out

- **A wall as thick as the container's.** The service sees the machine's programs and settings that are open to all, and shares
  its network. Hiding more (`RootDirectory`, `PrivateNetwork`) would be a container made by hand.
- **Nix and the Wayland host.** The script installs neither, and nobody tried Linux apps this way yet.
- **`MemoryDenyWriteExecute`.** Node compiles while it runs.
- **`ProcSubset=pid`.** System Monitor reads the processor and the memory from `/proc`.
- **32-bit programs and debuggers.** The call filter refuses both.
