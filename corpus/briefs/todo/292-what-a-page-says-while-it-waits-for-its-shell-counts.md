# Brief 292: What a page says while it waits for its shell counts

**Depends on:** [291](../done/291-two-tabs-that-ask-for-one-shell-both-get-an-answer.md): the same wait.

**Builder:** Sonnet: one function of the gateway, with the tests that are there already.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from [brief 180](180-a-checked-model-of-app-installs-and-terminal-sessions.md)'s model. Both paths were seen on the real gateway
(`pty.replay.spec.ts`).

## Context

A phone changes networks. Its old connection hangs, and the page asks for its shell on a new one. `PtyGateway.resume` pings
the old connection and waits up to 2 seconds before it gives the shell to the new one. For the page the new connection is
open: it sends what was typed while it was offline, its size, and `close` when the person closes the window. On the server
nobody listens to that connection before `attach`, so all of it is lost:

1. **A window closed in those 2 seconds leaves its shell running** for `DESKTOP_KEEP_HOURS`, 24 unless set. Its program
   runs on, and nobody knows.
2. **What was typed is gone,** though the Terminal showed no error.

## Decisions

All settled. None is open.

- **`resume` keeps the messages of a connection that waits,** and hands them to the session in their order once the shell is
  attached.
- **When the connection sent `close` and has ended, and the shell turns out to be free, the shell ends.** When another tab
  has the shell, the messages are dropped and nothing ends.
- **A duplicated tab counts as the tab itself** here, as it does today when it gets a free shell: both have the same names.
- **No limit of its own:** 2 seconds, and only a signed-in page.

The model passes this fix: `HearsAsker` in `Shells.fixed.cfg`.

## Files you OWN

- `apps/backend/src/modules/pty/pty.gateway.ts`, `pty-session.ts`, `pty.replay.spec.ts`
- `.claude/skills/verify-terminal-sessions/`, `corpus/log.md`

## Files you must NOT touch

- `RESUME_PROBE_MS`, the Terminal's own code

## What to do

1. The fix. Two tests in `pty.replay.spec.ts` go red, because they are expected to fail and now pass. Make them plain
   `it`s.
2. One more: a second tab asks, sends `close` and goes while the first tab answers. The first keeps its shell.
3. Follow "When you change the code" in the skill.

## Acceptance

- The two tests pass as plain `it`s, and fail with the fix taken out.
- `check-models.mjs run verify-terminal-sessions` gives the recorded results.
- `npm run check` exits 0. Deploy step: `server`.
