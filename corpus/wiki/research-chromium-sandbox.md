---
summary: Measured 2026-12-27 in throwaway containers (brief 287), the three ways for Chromium and VSCodium to start in the container. Four added seccomp rules (clone and unshare, only with the namespace flags Chromium uses) bring both up, and chrome://sandbox says "You are adequately sandboxed"; one rule fewer fails. They also let every other program make a user namespace with full rights inside, though mounting stays refused. The setuid helper needs CAP_SYS_ADMIN and can't serve VSCodium. --no-sandbox leaves the container as the only wall. The server allows the four rules too. Nothing is changed, the owner chooses.
updated: 2026-12-27
---

# Research: Chromium's sandbox in the container (2026-12-27)

**Not decided.** Chromium and VSCodium don't start in the container today, because it refuses what their sandbox asks
for. [Brief 287](../briefs/done/287-a-trial-of-chromiums-sandbox-in-the-container.md) measured the three known ways out
and changed nothing. The owner picks one, or none.

## The three ways

| | 1. The container allows user namespaces | 2. A setuid helper in the image | 3. The apps start with `--no-sandbox` |
|---|---|---|---|
| Chromium | starts | not tried: by its source the helper gives up | starts |
| VSCodium | starts | can't use one | starts, as the walk of [brief 205](../briefs/superseded/205-linux-apps-start-on-wayland.md) saw; not run again |
| Walls up in Chromium, by `chrome://sandbox` | namespace sandbox, own process numbers, own network, seccomp filter, and Yama for the main process. "You are adequately sandboxed." | none, since it doesn't start | none. "You are NOT adequately sandboxed." |
| Walls up in VSCodium's window, by `/proc` | the same namespaces and a filter of its own | none | not measured |
| Opened to other programs | each can be root in a user namespace of its own, and own a network there. Mounting stays refused | a root program that any program in the container can start | nothing new, but a page that breaks out of the engine has the person's files |
| Needed from a host | a kernel that lets an ordinary user make user namespaces, and no AppArmor rule against it | `CAP_SYS_ADMIN` for the container | nothing |
| Would change in the repo | a seccomp profile and a `security_opt` line in `docker-compose.yml`, and the same wherever the container is started | the image, and a capability in `docker-compose.yml` | the launcher, and a wrapper for the Terminal |

| Host | Docker's default profile | The trial's profile |
|---|---|---|
| Docker Desktop on WSL 2, kernel 6.18, no AppArmor | no user namespace | user namespace, with rights inside |
| The server: rootless Docker on Ubuntu, with AppArmor's restriction of user namespaces on | no user namespace | user namespace, with rights inside |

Docker Desktop has its own kernel and its own rules, so the first row says nothing about the second. Both rows come
from [`infrastructure/check-user-namespaces.sh`](../../infrastructure/check-user-namespaces.sh), which asks nothing,
downloads nothing and changes no setting. On the server it ran once on 2026-12-27, in the production image: its
containers were gone after it, and the list of containers was the same before and after. Ubuntu's restriction
(`kernel.apparmor_restrict_unprivileged_userns` at 1) didn't reach into the container there. Rootless Docker lists no
AppArmor among its walls.

**I would pick the first way, with these four rules and no more.** The script says yes on the server. It is the
only one of the three that works and keeps a wall between a web page and the person's files. If that is too much to open
for two apps, I would pick none before the third way, since Firefox runs today with a filter of its own.

## Today

Chromium ends within about a second, from its own start script with no flag:

> FATAL:sandbox/linux/suid/client/setuid_sandbox_host.cc:172] The SUID sandbox helper binary was found, but is not
> configured correctly. Rather than run without sandboxing I'm aborting now. [...]

The message names the helper because that is the second thing Chromium tries. The first, a user namespace, was refused
without a word. VSCodium ends with the same message, but shows it only with `--verbose`. Without that, `codium` says
nothing and exits with 0.

## The smallest addition

Docker's default profile lets `clone` make no namespace, and refuses `unshare`, unless the container has
`CAP_SYS_ADMIN`. These four rules on top are enough. Each was left out once, and all four are needed:

| Rule | What Chromium does with it | Without it |
|---|---|---|
| `clone` with `CLONE_NEWUSER` | asks if it may | ends at its start, with today's message |
| `unshare` with `CLONE_NEWUSER` | asks again inside, then shuts the process that all pages come from out of the files | ends at its start, with today's message |
| `clone` with `CLONE_NEWUSER`, `CLONE_NEWPID` and `CLONE_NEWNET` together | starts that process | ends at its start |
| `clone` with `CLONE_NEWPID` | gives each page's process its own numbers | runs, but no page ever loads: "Zygote could not fork" |

As whole calls the list is `clone` and `unshare`, and with either one alone Chromium ends at its start. `chroot` is
needed too, and Docker allows it already. VSCodium starts with the same four rules. For it only the last
was left out alone, and it ends.

The profile is `infrastructure/check-user-namespaces.seccomp.json`. It is `seccomp/default.json` of moby/profiles
v0.3.0 (Apache License 2.0), the one in Docker 29.10.2, with the four rules at its end. Each added rule says "Added" in
its comment, and nothing else in the file was changed. Docker's own file, passed by hand, fails as the built-in one
does. **A profile of ours is a copy:** it doesn't get what Docker adds to its default later, so somebody has
to renew it.

One line of Chromium's page still says No with the four rules, "Ptrace Protection with Yama LSM (Non-broker)". Its source
expects that inside a user namespace and doesn't count it against the verdict.

`/proc` agrees with the page. With the four rules, a page's process in both apps has its own user, process and network
namespace, an empty root folder, and one seccomp filter more than the container gives every process. With
`--no-sandbox` it has none of these.

**What the sandbox doesn't cover, with the four rules too:** the graphics process of both apps has a filter but no
namespaces, and the network process has neither. VSCodium's three Node processes have neither, and I take them for the
ones that run extensions and terminals. So its sandbox guards the window, not what an extension does.

## What the first way opens

Tried from a shell of the desktop user, with nothing but making a namespace and looking at it:

| | Today | With the four rules |
|---|---|---|
| `unshare -U` | refused | made, with no rights inside |
| `unshare -Ur` | refused | made: root inside, with all 41 capabilities there |
| Mounting a tmpfs in it | not reached | refused |
| Own mount namespace, `unshare -Urm` | refused | refused |
| Own network, `unshare -Urn` | refused | refused, since `unshare` may ask for a user namespace only |
| Own network by `clone` with Chromium's three flags | refused | made: all 41 capabilities, one interface, `lo` |

The capabilities count inside the namespace only. They still reach kernel code that an ordinary user can't reach
today, above all the network's, and a fault there would be a fault in the wall around the container. AppArmor's page on
the subject says that user namespaces are "broadly used as a step in several privilege escalation exploit chains", and
Ubuntu cites Google that 44% of the exploits it saw needed them. No exploit was tried here.

`mount` stays refused because Docker's profile allows it only to a container with `CAP_SYS_ADMIN`, which it looks at
once, when the container starts. A seccomp rule can't tell Chromium from another program, so this is open to all or to none.

**With `clone` and `unshare` allowed whole,** as Playwright does it, a program can also make a mount namespace and
a network with plain `unshare`. Mounting is refused there too.

## Firefox

Firefox starts today and has a sandbox without namespaces. Its `about:support` page:

| | Today | The four rules | `clone` and `unshare` whole |
|---|---|---|---|
| Seccomp-BPF, content and media sandboxing | true | true | true |
| User namespaces | false | false | true |
| Content process level | 6 | 6 | 6 |
| A page's process, by `/proc` | a filter | a filter | a filter, own user, network and IPC namespace, empty root folder |

So the four rules neither help nor hurt it. Four more give it the last column: `unshare` with `CLONE_NEWPID`, and
`clone` with `CLONE_NEWUSER` and one or both of `CLONE_NEWNET` and `CLONE_NEWIPC`. That these four are the fewest wasn't
checked.

**A half-open profile breaks Firefox.** With `unshare` for `CLONE_NEWPID` allowed but not the `clone` rules, it believes
it has namespaces and can't start a single page process. A change to the profile has to be tried with Firefox as well.

## The setuid helper

Nix's Chromium would take one: its start script looks for `/run/wrappers/bin/__chromium-suid-sandbox` first. But the
helper makes the process and network namespaces as root, which needs `CAP_SYS_ADMIN`, and on a refusal it gives up and
doesn't go on with less (`sandbox/linux/suid/sandbox.c`). The brief rules that capability out, so it wasn't tried.

VSCodium can't use one at all. It takes the helper beside its own program, in `/nix/store`, where no file can be setuid.
Neither image has a setuid program in its program folders today.

## What a host can refuse

- **The kernel's own settings:** `user.max_user_namespaces` at 0, or `kernel.unprivileged_userns_clone` at 0 where a
  distribution's kernel has it.
- **Ubuntu since 23.10, through AppArmor.** An unconfined program may be let in and then have no rights inside, so the
  script checks for rights too. A container isn't unconfined, it runs under Docker's AppArmor profile. That profile
  asks for AppArmor's older rule set 3.0 where the host has it, and AppArmor's page says such profiles escape the restriction unless
  `kernel.apparmor_restrict_unprivileged_userns_force` is on. That is read, not measured. Docker's AppArmor profile also
  denies every mount.

## What others do

Read on 2026-12-27.

| Who | What | Where |
|---|---|---|
| Docker | says "It is not recommended to change the default seccomp profile", and shows how to pass another | docker/docs `5103ce13`, `engine/security/seccomp.md` |
| Chromium | says `--no-sandbox` "should never be used when browsing the open web", and calls the setuid helper "the old version of the sandbox" | chromium 159.0.8154.58, `docs/security/apparmor-userns-restrictions.md` |
| Playwright | way 1, wider: Docker's profile of its day plus `clone`, `setns` and `unshare` whole, for websites one doesn't trust | microsoft/playwright `08ed21cb`, `docs/src/docker.md` |
| Puppeteer | gives the container `SYS_ADMIN` | puppeteer/puppeteer `31a9f82a`, `docs/guides/docker.md` |
| linuxserver's Chromium | way 3 | linuxserver/docker-chromium `f5c5234e`, `root/usr/bin/wrapped-chromium` |
| Kasm's Chromium | way 3 | kasmtech/workspaces-images `bd4bc985`, `install_chromium.sh` |
| neko's Chromium | way 3, "required to run it in a container without additional configuration" | m1k1o/neko `8b1cebb6`, `docs/installation/docker-images.md` |

The three desktop containers read here all switch the sandbox off. The two test tools keep it on.

Also read: Chromium's `namespace_sandbox.cc`, `credentials.cc`, `zygote_host_impl_linux.cc` and `sandbox_linux.cc` at the
same version, Firefox 162's `SandboxInfo.cpp` and `SandboxLaunch.cpp`, moby/profiles' AppArmor template at v0.3.1,
[AppArmor's page](https://gitlab.com/apparmor/apparmor/-/wikis/unprivileged_userns_restriction) and
[Ubuntu's](https://ubuntu.com/blog/ubuntu-23-10-restricted-unprivileged-user-namespaces).

## How it was run

Chromium 159.0.8154.58, VSCodium 1.143.17232 and Firefox 162.0 from the dev container's Nix volume, read-only, in
containers of the dev image with 2 GB of memory. The run in which Chromium's sandbox was off had no network and
opened an empty page and `chrome://sandbox`. From the repo root:

```sh
docker run --rm -it --memory 2g --network none -v infrastructure_imbatranim-nix-dev:/nix:ro \
  --security-opt seccomp=infrastructure/check-user-namespaces.seccomp.json --entrypoint sh infrastructure-dev:latest
```

Inside it, Chromium ran with `--headless=new --remote-debugging-port=9222 about:blank`. The page was opened through
that port, since Chromium doesn't open `chrome://sandbox` from its command line. VSCodium ran with
`--ozone-platform=headless`. It has no such page, so its row comes from `/proc`. Firefox ran with `--headless`.

**Not tried:** either app as a window on the desktop with the four rules, either app in the production image or on the
server (only the question of the namespace was asked there), a container under AppArmor, and VSCodium with
`--no-sandbox`. VSCodium on Wayland also needs more shared memory than the container has
([what the Wayland walk found](../todos/what-the-wayland-walk-found.md)).
