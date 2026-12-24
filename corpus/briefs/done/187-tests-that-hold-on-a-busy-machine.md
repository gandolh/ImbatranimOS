# Brief 187: Tests that hold on a busy machine

**Depends on:** none.

**Builder:** Opus: each one waits for something else.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

The check passes on a busy laptop too. Today some tests fail when another job uses the processor.

Brief 179's `npm run check` failed four times that way, with other tests each time, and passed on a quiet machine. The
[todo](../../todos/tests-that-fail-when-the-machine-is-busy.md) names them:

- `apps/backend/src/modules/marketplace/marketplace-servers.spec.ts`, "restarts a crashed server": the server ends
  itself after 300 ms, sometimes before it was seen running, and the test waits a fixed 2.5 s.
- `apps/backend/src/modules/linux-apps/dbus/bus.integration.spec.ts`, `SettingChanged`: the listener also hears the
  bus's own `NameAcquired`.
- `apps/backend/test/local-identity.e2e-spec.ts` (two tests) and `apps/backend/test/browser.e2e-spec.ts`: real
  password hashing or a real proxy inside the default 5 s.
- `apps/core/src/shared/components/taskbar/WindowsButton.test.tsx`: failed once, cause unknown.

Two more failed that way in brief 194's checks, and passed alone:

- `apps/backend/src/modules/wayland/wayland.gateway.spec.ts`, "keeps a session through a reload…" and "ends the session
  once the grace period runs out".
- `apps/backend/src/modules/backup/backup.data-moves.spec.ts`, "writes the apps files from the restored tables and drops
  them, with no restart": a whole restore inside the default 5 s.

## Decisions

All settled. None is open.

- **Wait for the thing, not for a time.** The test tells the server when to crash and waits for its new port. The bus
  test filters by member.
- **A longer limit only where the work is real:** the hashing, the proxy and the restore, on those tests alone.
- **No retries and no weaker assertion.**
- **`WindowsButton`: up to an hour.** If the cause isn't found, the outcome note says what was tried.

## Files you OWN

- The seven test files

## Files you must NOT touch

- Product code, unless a test shows a real fault. That gets its own brief.

## What to do

1. Repeat each test with the processor kept busy and see it fail.
2. Repair it, and repeat.

## Acceptance

- Each of them passes ten times in a row beside a busy job.
- The backend's `test` and `test:e2e` pass three times in a row the same way. Run these last, once per suite at a
  time.

---

## Outcome (2026-12-24)

Built in one commit, "Seven tests wait for the thing and not for a time (brief 187)", 1.724.0. Seven test files, no
product code. Nothing to deploy.

**The busy job:** 16 processes that spin in the dev container, one for each processor, at nice 10. Beside it and at the
same priority only `WindowsButton` failed in 8 runs of each test, so the runs before and after the repair were made
at nice 19, about an eighth of a processor.

| Test | Beside the busy job, before | It waited for | It waits for now | After |
| --- | --- | --- | --- | --- |
| `marketplace-servers.spec.ts`, "restarts a crashed server" | Run 2: "The server exited with 1 before it was ready" | The server ended itself 300 ms after it listened, and the test slept 2.5 s | The test asks the server to crash, waits until the service says it starts again, then until its port answers, and checks that another process answers | 10 of 10 |
| `bus.integration.spec.ts`, both tests | Run 3: `NameAcquired` in the list before the two `SettingChanged` | Every signal the listener heard | The listener leaves out the bus's own `NameAcquired`; the rest is compared as before | 10 of 10 |
| `local-identity.e2e-spec.ts`, "slows down a guesser…" | Run 1: over Jest's 5 s (6.4 s) | Eight real password checks in 5 s, and the seventh try had to come within the real second of the wait | The clock is held from the setup on, as in the two tests after it; 20 s | 10 of 10, 15.6 s at most |
| The same file, "changing the password keeps this session…" | Not seen (3.4 s of 5) | Four real password checks in 5 s | 20 s | 10 of 10 |
| `browser.e2e-spec.ts` | Run 4: the `beforeAll` hook over 5 s | The app's start and two real password checks in the hook's 5 s | The hook has 20 s. The relay test has 20 s, and its loop counts 15 s on the monotonic clock, not 5 s on the wall clock | 10 of 10 |
| `WindowsButton.test.tsx`, "shows 0 with no windows…" | Run 2 at the same priority, run 1 at nice 19: "expected '0' to contain 'No windows are open.'" | `vi.waitFor`'s second also covered the first load of the sheet's code | The file loads the sheet's code before its tests; the click still goes through the lazy part | 10 of 10 |
| `wayland.gateway.spec.ts`, "keeps a session through a reload…" | Not seen in 34 runs. With a 200 ms stall put in by hand between the close and the reload the old test fails and the new one passes | The reload had to come within the 150 ms grace period | The grace period is a minute in this test | 10 of 10 |
| The same file, "ends the session once the grace period runs out" | Not seen in 34 runs | The check that the session is still there raced the 150 ms timer | `setTimeout` is the test's from before the close: the session is still there, then the test moves the clock by the grace period until the host is told to close it. Without that move the test fails | 10 of 10 |
| `backup.data-moves.spec.ts`, "writes the apps files…" | Not seen in 14 runs (4.5 s of 5 at most) | A whole restore in 5 s | 20 s | 10 of 10 |

**`WindowsButton`'s cause is found.** The windows sheet is a part that loads when it first shows. Its first import took
0.8 s on the busy machine and 1.7 s on the busier one, and `vi.waitFor` gives up after 1 s. When that test failed, the one
after it in the file failed too, since the sheet was left open.

**The suites, beside the same busy job at the same priority (load 20 to 28).** `test:e2e`: three runs, exit 0 each, 254
tests. `test`: run 1 exit 1, runs 2, 3 and 4 exit 0, 2,165 tests. Run 1 failed in `backup.cut-short.spec.ts` (two
tests, `ENOENT`) on a scratch file that the builder had put under `apps/backend/src` and taken away while the suite ran:
that spec compiles every source file it lists. It passed alone beside the busy job afterwards, and the fourth run was
added for it.

**Left as they are.** The other tests of `local-identity.e2e-spec.ts` (nine real password checks) and of
`backup.data-moves.spec.ts` (a whole restore each) keep Jest's 5 s: the brief names two tests and one. They passed in
every run here. `marketplace.e2e-spec.ts` (a 503 where a service app's server starts) and "lets a lease lapse" in
`marketplace-servers.spec.ts` failed for builders before this brief and passed in every suite run here, so the todo got
no new line.

`npm run check` exit 0 in the dev container; `bash corpus/lint.sh` OK. No image was built.

