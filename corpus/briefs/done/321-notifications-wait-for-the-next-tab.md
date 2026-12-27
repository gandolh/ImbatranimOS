# Brief 321: A notification sent while no tab shows the desktop is in the next tab's bell

**Depends on:** none. Not beside briefs 221 and 223, which change the same gateway and `connection.ts`.

**Builder:** Sonnet: one list on the server, two messages and one way into the bell.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A desktop runs on for 24 hours after its tab closed, so a Terminal's job can end in that time. A notification that it
sends then is lost, and the next tab opens to an empty bell. After this brief the server keeps the last 50 for the
next tab.

A Linux app's notification reaches the server over the desktop's D-Bus bus. `SessionBusService` hands it to the tab at
once (`apps/backend/src/modules/linux-apps/session-bus.service.ts:198-199`). `sendToTab`
(`apps/backend/src/modules/wayland/wayland.gateway.ts:144`) ends in `safeSend` (line 398 of the same file), which does
nothing without an open socket. The line "was stopped" for an app that ran out of memory goes the same way
(`apps/backend/src/modules/linux-apps/linux-apps.service.ts:885`). Seen by the builder of brief 216; the path was read
in the code.

A socket can also look open while nobody is there: a laptop that went to sleep, or a phone that changed networks. What
is sent into it is lost too. Read in the code, not run.

In the tab, `LinuxNotifications.show` (`apps/core/src/modules/linux-windows/linuxNotifications.ts:46`) calls `notify`
of the store, which adds the item and shows a toast (`apps/core/src/shared/store/notificationStore.ts:88`). The store
has no way to add an item without a toast. No notification makes a sound today.

`docs/architecture.md:107` says that a click on such a notification does nothing yet. That is out of date: a click
runs the app's `default` action.

## Decisions

All settled. None is open.

- **The last 50 are kept, for as long as the desktop lives** (the owner, 2026-12-27). The next tab has them in the
  bell as unread, with no toast and no sound.
- **In memory only.** The list ends with its desktop, with a log off and with a restart of the server, as the
  desktop's programs do. No table, no file, no row in the database, and nothing in a backup.
- **The list is by desktop and not by bus or socket,** beside `SessionBusService`, which hears the tab's messages
  already. It is dropped when `DesktopSessions` says that the desktop ended.
- **What the page has confirmed is delivered, nothing else.** After the `session` message the page says that it takes
  kept notifications. The server sends the list, and from then on each notification carries a number of the list's
  own. The page answers with that number, and the item leaves the list. So what went into a dead socket is there at
  the next connection. The bus's own ids can't serve, because they start at 1 again with each bus.
- **A page of an older version never says so, and is served as today:** what its socket took counts as delivered. It
  never gets one twice.
- **A page skips a number that it has.** So a reload in the wrong moment shows no doubles.
- **A kept item carries its age, not its time.** The server measures it on the monotonic clock, and the tab subtracts
  it from its own time. Two clocks that differ then can't put it in the wrong place.
- **The bell keeps its order.** Kept items are put in by their time, unread, and the store's limit of 100 stays.
- **A replacement replaces the kept one, and one that its app closes leaves the list.** A click on a kept item runs
  its `default` action as today, and removing it tells the app as today.
- **"Was stopped" is kept as well,** in the words that it has.
- **The bell's look, the toasts of an open tab and Do Not Disturb don't change.**
- **Stored data stays as it is.** The bell's history in the browser gets items added and none rewritten.

## Files you OWN

- `apps/backend/src/modules/linux-apps/session-bus.service.ts` and its spec, a new file beside it for the list with
  its spec, and in `apps/backend/src/modules/linux-apps/linux-apps.service.ts` the one call at the "was stopped" line
- `apps/backend/src/modules/wayland/wayland.gateway.ts`: only that `sendToTab` says whether a socket took the message
- `apps/core/src/modules/linux-windows/linuxNotifications.ts` and its test, and the lines for notifications in
  `apps/core/src/modules/linux-windows/connection.ts`
- `apps/core/src/shared/store/notificationStore.ts` and its test
- `docs/architecture.md`: a line under "After the tab is closed", and the stale one at line 107
- `corpus/wiki/decisions-sessions-and-weight.md` (it has room), under "How a left desktop is kept"

## Files you must NOT touch

- `apps/wayland-host/`, `apps/backend/src/modules/pty/`, `apps/core/src/shared/components/notifications/`,
  `apps/backend/src/db/`

## What to do

1. The list and its spec: 51 items leave the newest 50, a replacement, a close, the end of the desktop, an item that
   was sent and not confirmed.
2. The store's way in without a toast, with its test: unread, in the order of time, none twice.
3. The two sides of the messages. One test has a page that never says it is ready.
4. The docs and the wiki.

## Acceptance

- In the dev container, in Chromium: a Terminal runs `sleep 20`, then `gdbus call` on
  `org.freedesktop.Notifications.Notify`. The tab is closed before the 20 seconds are over. A new tab takes the
  desktop: the bell has it unread, with the time at which it was sent, and no toast came. A capture of the bell.
- The same with the browser's network cut for a minute and not with a closed tab: it is in the bell once.
- With a tab open a notification is a toast at once, as before, and after a reload it isn't there twice.
- The existing tests of `apps/core/src/modules/linux-windows/linuxNotifications.test.ts` and
  `apps/backend/src/modules/linux-apps/dbus/bus.integration.spec.ts` pass unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`).

`KeptNotifications` (`apps/backend/src/modules/linux-apps/kept-notifications.ts`) has a list for each desktop and is told of
its tabs and of its end by `DesktopSessions`. Every notification goes through it, "was stopped" too. After the `session`
message a page sends `notifications_ready` and gets `kept_notifications`, each item with its `number` and its `age`. It
answers with `notifications_taken` and the numbers, for those and for each one that comes later.

- **The numbers start at a random place.** A page keeps the number with the item in the bell, so that a reload shows no
  doubles. From 1 at each start of the server, a new notification could have the number of an old one and be skipped.
- **A new bus takes the ids off the older items.** They stay in the list with their text, and a click on one does nothing,
  because their app can't be reached any more.
- **The 24 hours end the list with a clock of its own.** `DesktopSessions` tells its listeners of a log off, of a desktop
  that made room and of a password change. It tells nobody when the time runs out, so the list counts from the moment the
  tab goes, with the same `keepMs`.
- **`LinuxAppsModule` connects the two,** since `bus.integration.spec.ts` builds the service by hand and had to pass
  unchanged. Three specs that build `LinuxAppsService` give it one argument more.
- **Not covered:** when an app closes a notification while the page's connection is dead, and the page had it already, it
  stays in the bell. That is as before.

| Acceptance | Evidence |
|---|---|
| The Terminal's job, a closed tab, the next tab's bell | [The log](../../log.md), the walk of 2026-12-27 |
| The same with the network cut | The same walk; `kept-notifications.spec.ts` for what a dead socket took |
| With a tab open a toast at once, and once after a reload | The same walk; `linuxNotifications.test.ts` |
| The existing tests pass unchanged | `bus.integration.spec.ts` untouched; `linuxNotifications.test.ts` has tests added and none changed |
| `npm run check` exits 0 | Once for the whole batch, after brief 325 |
