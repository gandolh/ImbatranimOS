---
title: What brief 207 left
created: 2026-12-29
status: open
tags: [native, systemd, install, linux-apps, backup, system-monitor]
---

# What brief 207 left

Brief 207 made imbatranimOS run as a systemd service without Docker. Its builder and the review of its diff noticed
these and left them. The named lines were read on 2026-12-29.

## Not tried yet

- **No machine has run the service.** The unit passed `systemd-analyze verify` and scored 1.6 with `security`, and
  `install.sh` was read step by step, but the server never started under the unit's call filter, and no install ran
  to its end. The brief's Owner steps are the trial on a fresh Debian 13.
- **Linux apps behind the unit's wall are untried:** no user namespaces, no devices, a filtered set of system calls.
- **Previews with vips 8.18.** The short options (`-e`, `-o`) ran on Debian's 8.16; for 8.18 only the source was
  read. One preview in the built image settles it.

## The service on a plain machine

- **The "ran out of memory" message won't come.** `linux-apps/oom.ts` reads `/sys/fs/cgroup/memory.events`, which is
  the service's own file only inside a container.
- **System Monitor shows the machine's memory,** not the service's 2 GiB (`system.service.ts`).
- **A backup's manifest says version "unknown"** without `IMAGE_VERSION` (`backup.service.ts`).
- **The Terminal's prompt marks aren't loaded on Debian** (`infrastructure/bash/`).
- **`LinuxAppsSettings.tsx` doesn't say what is missing** when Linux apps can't start there.

## The install script

- **The build runs as `nobody`,** an account that other programs of the machine may share. One of them could change
  the build's folder while root copies the result out of it. A one-off account for the build, or
  `systemd-run` with `DynamicUser`, closes that.

## The dev container

- **A dev container made before this brief has no `LISTEN_ADDRESS`.** With the new code its server answers on
  127.0.0.1 alone, so ports 3001 and 3002 stop answering from outside the container until it is made again from a
  new image. Tests inside it are not touched.

## What to do then

Run the trial first: it decides which of the lines under "Not tried yet" are faults. Then file briefs for what holds.
