# Brief 359: A notification that its app took back leaves the bell

**Depends on:** none

**Builder:** Sonnet: one field in a message that exists, and one look on the server.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

A Linux app can take its own notification back. When it does so while the page has no connection, the page never hears
of it, and the notification stays in the bell. A click on it then asks for something that the app no longer offers.

From the todo `a-notification-closed-while-the-page-was-offline-stays-in-the-bell`. Read in the code, not seen, and
older than brief 321.

`close` in `apps/backend/src/modules/linux-apps/session-bus.service.ts:203-206` sends `notification_close` once and
doesn't look whether anybody took it. When the page is back it says `notifications_ready`
(`apps/core/src/modules/linux-windows/linuxNotifications.ts:80`) and gets what waited. `takeKept` (line 85) only adds.

The server knows which notifications are still open: `NotificationsServer` keeps them in `open`
(`apps/backend/src/modules/linux-apps/dbus/notifications.ts:91`).

## Decisions

All settled. None is open.

- **The page says what it shows.** `notifications_ready` gets a field `shown` with the bus's ids of the notifications
  this page has in the bell. The server answers with `notification_close` for each one that the bus no longer has
  open. The page handles that message as it does today.
- **No list of closed ids on the server.** The todo thought of one. The question from the page needs no list, no limit
  and no clock.
- **The closes go out before what waited,** so the bell never shows an old and a new one side by side.
- **A notification that was replaced meanwhile is still open under its id,** so nothing closes, and the new text takes
  its place as today.
- **The field is left out when the page shows none,** and a page of an older version never sends it. Both are served
  as today.
- **A new session starts with none.** `forget()` runs before `ready()`
  (`apps/core/src/modules/linux-windows/connection.ts:606-610`), so an id that a new bus gave again is never taken for
  the old one.
- **Without a bus the server answers nothing,** because it can't tell what an app took back.
- **A page that was loaded anew names none.** Its older rows are history, and a click on one runs nothing today
  (`linuxNotifications.ts:125`).
- **The server takes at most 100 ids and only whole numbers that a bus can give.** 100 is what the bell holds
  (`apps/core/src/shared/store/notificationStore.ts:52`).
- **Stored data isn't touched.**

## Files you OWN

- `apps/core/src/modules/linux-windows/linuxNotifications.ts`,
  `apps/core/src/modules/linux-windows/linuxNotifications.test.ts`
- `apps/backend/src/modules/linux-apps/session-bus.service.ts`,
  `apps/backend/src/modules/linux-apps/session-bus.service.spec.ts`
- `apps/backend/src/modules/linux-apps/dbus/notifications.ts`,
  `apps/backend/src/modules/linux-apps/dbus/notifications.spec.ts`
- `apps/core/src/modules/linux-windows/connection.test.ts`: one test more

## Files you must NOT touch

- `apps/backend/src/modules/linux-apps/kept-notifications.ts`, `apps/backend/src/modules/wayland/`,
  `apps/core/src/modules/linux-windows/connection.ts`, `apps/core/src/shared/store/notificationStore.ts`

## What to do

1. Write the tests first and see them fail:
   - in `session-bus.service.spec.ts`, on the real bus: an app sends two, the tab goes, the app closes one, the tab
     says ready with both ids. It hears one close, for the right id, before the kept list.
   - the same with a notification that was replaced meanwhile: no close.
   - `shown` with text, a negative number, a very long list or no list at all: no error, and what is valid is
     answered.
   - in `linuxNotifications.test.ts`: `ready()` names what is shown, not what was removed or taken back, and nothing
     after `forget()`.
   - in `connection.test.ts`: the socket dies with one in the bell, the next one is resumed, the server says close,
     and the bell is empty.
2. A method of `NotificationsServer` that says which of some ids are no longer open.
3. The look in `tabMessage` of `session-bus.service.ts:87`, before the kept list answers.

## Acceptance

- The tests of step 1 pass. The tests that expect `notifications_ready` without a field pass unchanged.
- In the dev container a client of the session bus, such as `gdbus`, sends two notifications, and the page's
  connection is cut. The client closes one, the connection comes back, and the bell no longer has it. The other is
  still there, and a click on it still reaches its app.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

- Built as written. `notifications_ready` carries `shown`, and the server answers `notification_close` for each of the
  first 100 entries that is an id the session's bus no longer has open, before the kept list
  (`NotificationsServer.noLongerOpen`, `SessionBusService.closeTakenBack`).
- Walked at 1280x800 in Chrome, on the built desktop and backend run natively as an ordinary user, with the Wayland
  host built from this tree and `gdbus` as the client. It sent two notifications, the Linux windows connection was cut
  and held off, and it closed the first. The page then said `shown: [1,2]` and heard a close for 1. The bell kept only
  the second, and a click on it gave the client `ActionInvoked` for 2.
- Not checked here: the image and the dev container. After the `server` deploy, run the second point of Acceptance once.
- Checks run: the three backend specs of the bus, the notification service and the kept list (39 tests), the tests
  under `apps/core/src/modules/linux-windows` (240), `npm run check:fast`, Prettier on the changed files,
  `npm run check:conventions` and `corpus/lint.sh`. The full gate was the controller's.
- Deploy step: `server`, the owner's.
