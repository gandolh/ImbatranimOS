# Brief 291: Two tabs that ask for one shell both get an answer

**Depends on:** [180](../todo/180-a-checked-model-of-app-installs-and-terminal-sessions.md).

**Builder:** Sonnet: one method, with the tests that are there already.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from [brief 180](180-a-checked-model-of-app-installs-and-terminal-sessions.md)'s model. Both paths were seen on the real gateway
(`pty.replay.spec.ts`).

## Context

A duplicated tab asks for the shell of the tab it was made from. `PtyGateway.resume` then pings the tab that shows the shell
and waits up to 2 seconds (`PtySession.probe`). When it answers, the duplicate is told "This shell is open in another tab"
and starts its own.

A second duplicate within those 2 seconds starts a second ping, and `settleProbe` holds one promise only. The answer settles
the second. The first one's timer runs on, and after 2 seconds it drops the tab that answered:

1. **The tab that was in use** says "Disconnected…" and comes back a second later. With `DESKTOP_KEEP_HOURS=0` its shell has
   30 seconds for that.
2. **The first duplicate** never gets an answer. It shows an empty Terminal that takes no keys until it is reloaded.

A browser that opens again with a tab and its two duplicates does this.

## Decisions

All settled. None is open.

- **One ping at a time.** `probe` answers a second caller with the promise that is there. Everybody who asked gets the same
  answer, and there is one timer.
- **When the old tab doesn't answer, the first one that asked gets the shell.** `attach` refuses the others already, and
  `resume` tells them that another tab has it.

The model passes this fix: `Shells.shared-ping.cfg`.

## Files you OWN

- `apps/backend/src/modules/pty/pty-session.ts`, `pty-session.spec.ts`, `pty.replay.spec.ts`
- `.claude/skills/verify-terminal-sessions/`, `corpus/log.md`

## Files you must NOT touch

- `RESUME_PROBE_MS`, `pty.gateway.ts`, the Terminal's own code

## What to do

1. The fix. Two tests in `pty.replay.spec.ts` go red, because they are expected to fail and now pass. Make them plain
   `it`s.
2. One more: two tabs ask, the old one is silent, one of the two gets the shell and the other is refused.
3. Follow "When you change the code" in the skill.

## Acceptance

- The two tests pass as plain `it`s, and fail with the fix taken out.
- `check-models.mjs run verify-terminal-sessions` gives the recorded results.
- `npm run check` exits 0. Deploy step: `server`.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`).

`PtySession.probe` keeps the promise of the ping that is on its way and gives it to everybody who asks before the answer. One ping, one timer. A tab
that answers keeps its shell, and the others are told that another tab has it. When it doesn't, the first one that asked gets the shell. The gateway
did not change for this.

- **The two paths** are plain tests. Each failed for its own reason before the fix, and both fail again with the fix taken out.
- **Three tests more:** a silent tab and two that ask, on the real gateway. One ping for two in `pty-session.spec.ts`. And two tabs that ask, of
  which one is signed out while it waits: that one is told so, and the other gets the shell. The look at the sign-in after the ping came on the same
  day with [brief 216](216-a-desktop-keeps-running-when-its-tab-goes.md), and no test had both.
- **The model:** `SharesProbe` is a rule the code has. `Shells.shared-ping.cfg`, which this brief names, became `Shells.today.cfg`. The two old paths
  are `Shells.no-shared-ping.cfg` and `Shells.no-shared-ping-asker.cfg`.

| Acceptance | Evidence |
|---|---|
| The two tests pass as plain `it`s and fail with the fix taken out | Held by `pty.replay.spec.ts`; the fix was taken out once |
| `check-models.mjs run verify-terminal-sessions` gives the recorded results | Run and recorded, eleven configs with those of [292](../todo/292-what-a-page-says-while-it-waits-for-its-shell-counts.md) and 180 |
| `npm run check` exits 0 | Not run here: once for the whole batch, on the merged main |

**Walked** in Chromium at 1280x800, on the built server and client. Two duplicates of a tab asked 25 ms apart, while its answer took 1.4 seconds. The
first tab kept its shell, and both duplicates said "This shell is open in another tab; starting a new one." With the first tab gone without a word, the
first duplicate that asked had its shell and the other a new one. On the server without the fix the same walk cut the first tab off and left one
duplicate with an empty Terminal. Nothing on the screen changed, so there are no pictures of a phone or of dark mode.
