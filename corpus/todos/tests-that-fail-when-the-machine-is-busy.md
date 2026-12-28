---
title: Some tests fail when the machine is busy
created: 2026-12-22
status: promoted
tags: [tests, backend]
---

# Some tests fail when the machine is busy

Promoted on 2026-12-24 to [brief 261](../briefs/done/261-a-clock-that-steps-changes-no-wait.md) and [brief
262](../briefs/done/262-tests-wait-for-the-thing-on-a-busy-machine.md).

Promoted to [brief 187](../briefs/done/187-tests-that-hold-on-a-busy-machine.md) on 2026-12-22, which repaired the tests
named here on 2026-12-24. The last section is what is still open.

Brief 179's `npm run check` failed four times on a loaded laptop, on a different set of tests each time, then passed in
one run on a quiet one. Nothing was wrong with the code. These tests lean on fixed waits or on Jest's 5 s default:

- `apps/backend/src/modules/marketplace/marketplace-servers.spec.ts`, "restarts a crashed server": the server exits
  300 ms after it starts listening, which can come before the readiness check, and the test then waits a fixed 2.5 s
  for the restart. Let the test tell the server when to crash, and wait for the new port.
- `apps/backend/src/modules/linux-apps/dbus/bus.integration.spec.ts`, the `SettingChanged` test: the listener also
  hears the bus's own `NameAcquired`. Filter the signals by member.
- `apps/backend/test/local-identity.e2e-spec.ts` ("slows down a guesser", "changing the password keeps this session")
  and `apps/backend/test/browser.e2e-spec.ts`: real password hashing or a real proxy inside the 5 s default. Give those
  tests a timeout that fits their work.
- `apps/core/src/shared/components/taskbar/WindowsButton.test.tsx`: failed once in a serial run, never alone. Find out
  what it waits for.

Done when the backend's `test` and `test:e2e` pass three times in a row with the CPU kept busy by another job, and no
assertion got weaker.

## Seen after brief 187 (2026-12-24)

One more test of the same kind failed once, in a full `npm run check` at a load of 35 on 16 processors, while `test` and
`test:e2e` ran side by side. It passed alone (0.8 s) and in four runs of `test:e2e` beside 16 spinning processes:

- `apps/backend/test/local-identity.e2e-spec.ts`, "slows down guesses at the current password too, with Retry-After":
  over Jest's 5 s. It makes nine real password checks.

Two kinds of neighbours do as much inside the same 5 s and did not fail here: "checks six of 60 guesses sent together…"
in that file, and the five other tests of `apps/backend/src/modules/backup/backup.data-moves.spec.ts`, which run a whole
restore each.

A second one failed once the same day, in a full `npm run check` while two other checks ran on the machine. It passed
in the forced run of every suite straight after:

- `apps/core/src/modules/marketplace/KitAppHost.test.tsx`, "renders a service kit app without taking a lease": its
  `settle()` waits 20 times 10 ms and then expects the app's element. Wait for the element.

A third failed once on 2026-12-24, in a full `npm run check` with the machine's load at 24. It passed in the forced
run of every suite straight after:

- `apps/add-ons/file-manager/src/components/EntryIcon.test.tsx`, "asks for each icon of 2,000 files once, and draws
  every one when it is here": it draws 2,000 rows inside the default limit of a test. Give it a limit that fits
  2,000 rows, or count the questions on fewer rows and keep one test for the 2,000.

A fourth failed once the same evening, in a full `npm run check` with the load at 30. It passed in the forced run of every
suite straight after:

- `apps/core/src/modules/linux-windows/connection.test.ts`, "connects again without VP8, and its windows come back where
  they were": it waits one second, the default of `vi.waitFor`, for the tab to give VP8 up. Two things can stop that: the
  load, or a clock that steps, because `fail` in `apps/core/src/modules/linux-windows/frames.ts` counts the failures of
  the last ten seconds with `Date.now()`. A step of more than ten seconds between two of them makes the tab forget the
  first, in the test and for a person. `performance.now()` doesn't step.

A fifth failed once on 2026-12-25, in the forced run of every suite. It passed in eight runs alone and in the whole
backend suite straight after:

- `apps/backend/src/modules/marketplace/marketplace-servers.spec.ts`, "lets a lease lapse when it is not renewed": "The
  server did not answer /health within 30 s", though the whole file is done in seconds. The first of the two things below
  explains it: a step of the clock ended the wait. Not proved. [Brief 261](../briefs/done/261-a-clock-that-steps-changes-no-wait.md)
  mends that wait.

A sixth failed once on 2026-12-26, in the test step of `npm run check`. It passed in the forced run of every suite
straight after and in twelve runs alone:

- `apps/backend/src/modules/marketplace/marketplace-servers.spec.ts`, one of the three cases of "go on past a port another
  program holds": "The server exited with 1 before it was ready" for the first of the two apps. `takePort` in
  `marketplace-servers.service.ts` looks whether a port is free and lets it go before the app's server binds it, so a
  program outside the backend can take the port in between. Which program did wasn't found, and the test doesn't keep
  what the server wrote as it ended. Not proved.

A seventh failed once on 2026-12-27, in the test step of `npm run check` beside two other heavy jobs (lint took 110 s
against 49 s alone). It passed in six runs alone on the same tree:

- `apps/backend/src/modules/marketplace/marketplace-servers.spec.ts`, "when the wall clock is set three minutes forward
  between any two looks at it", the case "lets a server that is told to stop finish its work": "The server exited with 1
  before it was ready". The same words as the sixth, in a case that takes no port from another program, and the commit
  under test changed nothing in the backend. So the cause is likely the start of the app's server under load and not
  the port. The test still doesn't keep what the server wrote as it ended. Not proved.

Two things beside them, not tests:

- `apps/backend/src/modules/marketplace/marketplace-servers.service.ts` measures how long it waits for a server's health
  with `Date.now()`. A clock that steps can end that wait early or late; the monotonic clock can't.
- When "shows 0 with no windows" in `WindowsButton.test.tsx` fails, the next test in the file fails with it.

Done when those tests have a limit that fits their work or wait for the thing, as the ones beside them got in brief
187.

## Seen on 2026-12-28

Two full checks of one commit, at a load of about 17 and about 36 on 16 processors, each stopped on tests that ran into
their five seconds. Every file passed alone, three times of three, and none was touched by the day's briefs:

- `packages/ui`: nine tests in `BottomSheet.test.tsx`, `ConfirmDialog.test.tsx`, `ContextMenu.test.tsx`,
  `Dialog.test.tsx` and `RadioGroup.test.tsx`. Turbo then cut the backend's and the shell's tests short, so the check
  said nothing about them until it ran again with `--continue`.
- `apps/backend/src/modules/files/files.names.spec.ts`: "an upload with its path twice is refused, and leaves nothing
  behind", and the same for its root.
- `apps/backend/src/modules/backup/backup.brief80.spec.ts:486` and `backup.links.spec.ts:579`, at a load of about 25.

