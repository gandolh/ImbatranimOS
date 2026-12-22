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
