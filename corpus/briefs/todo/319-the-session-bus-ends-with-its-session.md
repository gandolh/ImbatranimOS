# Brief 319: A session bus never outlives its session

**Depends on:** none. Not beside 321, which changes the same service.

**Builder:** Sonnet: one line moves, with a test on real processes.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Each desktop session starts a small helper process, the session bus. When the Wayland host can't start, that process
stays behind after the session, and another one is left at the next try. In production the container's stop ends them
all, so this is about development machines and test walks.

Seen in the walks of briefs 217 and 290. The cause was read in the code for this brief and not run:

- The bus is recorded with its session only when Node says that it has started
  (`apps/backend/src/modules/linux-apps/session-bus.service.ts:181-183`).
- When the host's program is missing, its error comes first in the same turn. The session ends there and then: `end`
  finds no group to stop and forgets the session (`apps/backend/src/modules/wayland/wayland.gateway.ts:448-461`). The
  bus is recorded after that, under a session that is gone, and nothing looks there again.
- A small script showed Node's order: a missing program's error is heard before the next program's start, while that
  program's pid is known at once.

## Decisions

All settled. None is open.

- **The bus is recorded right after `spawn`,** where its pid is known already. The end of the session then finds it
  and stops it, by the code that is there.
- **A backend that is asked to stop** ends every session, and with it every bus (`onModuleDestroy`,
  `apps/backend/src/modules/wayland/wayland.gateway.ts:149`). That works once the bus is counted.
- **`kill -9` isn't covered.** A killed backend can stop nothing. A search for leftovers at the next start could stop
  the bus of another backend on the same machine, and in production the container's stop does it.

## Files you OWN

- `apps/backend/src/modules/linux-apps/session-bus.service.ts`
- `apps/backend/src/modules/linux-apps/dbus/bus.integration.spec.ts`,
  `apps/backend/src/modules/linux-apps/session-bus.service.spec.ts`

## Files you must NOT touch

- `apps/backend/src/modules/wayland/`, `apps/wayland-host/`

## What to do

1. The test, on real processes: the real gateway and the real host service with a `WAYLAND_HOST_BIN` that doesn't
   exist, and a `dbus-daemon` that does. After the session's end no `dbus-daemon` with this test's address is alive.
   See it fail. If it passes on today's code, the cause is another one: stop and write what the walk shows.
2. Move the record. A bus that can't start at all still records nothing.

## Acceptance

- In the dev container, with a backend of your own whose `WAYLAND_HOST_BIN` names no file: sign in, reload twice, stop
  the backend with `SIGTERM`. `ps` shows none of its buses. Before the change it shows at least one.
- With the real host the bus runs as before: a notification from `notify-send` shows, and a GTK 4 app opens our file
  dialog.
- `apps/backend/src/modules/wayland/wayland.gateway.spec.ts` passes unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
