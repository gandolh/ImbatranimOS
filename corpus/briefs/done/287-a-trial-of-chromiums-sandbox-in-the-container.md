# Brief 287: A trial of Chromium's sandbox in the container

**Depends on:** nothing.

**Builder:** Opus: a trade-off between two walls has to be measured and laid out, and not decided.

**Before you start:** run `brief-board guide`.

Filed 2026-12-26 from [what the Wayland walk found](../../todos/what-the-wayland-walk-found.md). Line numbers are from
that day.

## Context

Chromium installed from the Linux apps pane doesn't start. Its sandbox needs user namespaces or a setuid helper, and
the container gives neither. [The decisions page](../../wiki/decisions-linux-apps.md) records the same for Nix, which
runs with its build sandbox off for that reason. VSCodium was only tried with its sandbox off, and every app built on
Chromium's engine is likely to be the same.

Three ways are known, and each takes something away.

- **The container allows user namespaces.** Docker's seccomp profile refuses the calls that make one. With them
  allowed, Chromium's own sandbox works as it was built, and every other program in the container can make a user
  namespace too, which opens more of the kernel to it. A host can refuse on top: Ubuntu restricts unprivileged user
  namespaces through AppArmor since 24.04.
- **A setuid helper in the image.** Chromium's older way. It is a root program in the image, and it needs rights that
  the container may not have.
- **The apps start with `--no-sandbox`.** Nothing changes for the container, and nothing stands between a web page
  that breaks out of the engine and the person's files. The container is then the only wall.

## Decisions

All settled. None is open.

- **This brief measures and ships nothing.** No compose file, no image, no launcher changes. The owner chooses the way
  from its page, and the changes are briefs after that.
- **Nothing starts with `--no-sandbox` for a person** unless the owner says so after this brief.
- **The trial runs in throwaway containers** started with `docker run` from the dev image that is on the machine, with
  the Nix volume read-only. The dev container itself is never made anew and gets no new option.
- **The first way is tried narrow:** Docker's default seccomp profile with only the calls added that Chromium's
  sandbox asks for. Never `seccomp=unconfined`, never a capability, never `--privileged`. The smallest addition is the
  finding.
- **A way counts as working by the engine's own word:** what `chrome://sandbox` says is on, for Chromium and for
  VSCodium, with no flag that turns a layer off. Firefox's own page is read too, without and with user namespaces,
  since its sandbox uses them when they are there.
- **What the first way opens is described, not attacked.** From a shell of the desktop user in the trial container:
  whether a user namespace can be made, and what a process may do inside one that it couldn't do before, such as
  mounting. No exploit is tried.
- **The server is another machine with another kernel's rules.** The brief writes one script that says, on any host,
  whether a container there may make a user namespace under Docker's default profile and under the trial's. It takes
  no answers, starts and removes its own containers, and leaves the host as it found it. The owner runs it on the
  server. Until then that row of the table says "not measured".
- **What others do is read at the source,** with the day it was read: Docker's and Chromium's own pages on running the
  engine in a container, and what the well-known desktop containers do.

## Files you OWN

- `corpus/wiki/research-chromium-sandbox.md` (new), `corpus/index.md`, `corpus/log.md`
- `corpus/todos/what-the-wayland-walk-found.md`: its first two points get a link to the page
- `infrastructure/check-user-namespaces.sh` (new), and the seccomp profile of the trial beside it

## Files you must NOT touch

- `infrastructure/docker-compose.yml`, `infrastructure/Dockerfile`, `apps/`

## What to do

1. Show the fault: Chromium from the pane, in a container started as today's, ends at its start. Keep its message.
2. The first way: the smallest seccomp addition with which Chromium starts and says its sandbox is on. One call fewer
   has to fail. Then VSCodium the same way.
3. The second way: read whether Nix's Chromium can use a setuid helper at all, and try it only if it needs no
   capability. If it can't, say why in two sentences.
4. The third way, as the walk of brief 205 had it: only what the engine's page says is off.
5. What the first way opens, as the decision above says.
6. The script. Run it twice on this machine.
7. The page: one table, what each way opens, what others do, and the planner's recommendation with its reason.

## Acceptance

- The page has the table: the way, whether Chromium and VSCodium start, which of the engine's walls are up by its own
  page, what the way opens to other programs, what it needs from a host, and what would change in the repo.
- The smallest seccomp addition is in the page as a list of calls, with the run that fails with one fewer.
- The script prints the same answer twice here, and the lists of containers and images are the same before and after.
- Nothing under `apps/` and no compose or image file changed. `npm run check` exits 0. No deploy step.
- The outcome ends with the one question for the owner: which way, or none.

## Outcome (2026-12-27)

Measured, and nothing ships. [The page](../../wiki/research-chromium-sandbox.md) has the table, the runs and what others do. No deploy step.

- **The fault:** Chromium ends within a second, because the container refuses it a user namespace and its setuid helper isn't set up. VSCodium ends
  with the same message, which `codium` shows only with `--verbose`.
- **The first way works.** Four rules on top of Docker's default seccomp profile bring up both apps, and `chrome://sandbox` says "You are adequately
  sandboxed." They allow `clone` with the user namespace flag, with user, process and network together, and with process alone, and `unshare` with
  the user flag. Chromium was run without each one: three times it ended at its start, and once it ran without ever loading a page.
- **The second way wasn't tried,** since the helper needs `CAP_SYS_ADMIN`, by its source. VSCodium can't use one at all: it looks only beside its own
  program, in `/nix/store`, where no file can be setuid.
- **The third way:** Chromium starts and its page says that every wall is off. VSCodium wasn't run again with `--no-sandbox`, and the walk of
  [brief 205](../blocked/205-linux-apps-start-on-wayland.md) saw it start.
- **What the first way opens:** any program in the container can be root in a user namespace of its own, and own a network there. Mounting stays
  refused, and so does a mount namespace.
- **Firefox** is the same with the four rules as today. It gets namespaces only with more of them, and a profile that opens half of what it asks for
  leaves it without a single working page.
- **VSCodium has no page to read.** Its window's process stood in, by `/proc`: its own user, process and network namespace, an empty root folder, and
  one seccomp filter more than the container's first process. `Seccomp: 2` alone says nothing, since Docker's filter gives it to every process.
- **The script,** `infrastructure/check-user-namespaces.sh`, printed the same twice here: no under Docker's default profile, yes under the trial's. The
  lists of containers, images and volumes were the same before and after it. On the server it ran once on 2026-12-27 with the owner's yes: no under Docker's default profile, yes under the trial's, with rights
  inside, and the same containers before and after.
- **Not tried:** the apps as windows on the desktop with the four rules, either app in the production image or on the server, and a container
  under AppArmor.

**The question for the owner:** which way should Chromium and VSCodium get, the first (user namespaces by the four rules), the second (a setuid helper
with `CAP_SYS_ADMIN`), the third (`--no-sandbox`), or none?
