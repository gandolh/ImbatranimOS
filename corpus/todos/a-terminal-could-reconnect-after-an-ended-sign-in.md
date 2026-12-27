---
title: A Terminal could reconnect after an ended sign-in
created: 2026-12-27
status: promoted
tags: [terminal, ui]
---

# A Terminal could reconnect after an ended sign-in

Promoted on 2026-12-27 to [brief 329](../briefs/blocked/329-a-terminal-reconnects-after-an-ended-sign-in.md) (waits
for its drawing).

From the builder of [brief 216](../briefs/done/216-a-desktop-keeps-running-when-its-tab-goes.md). Since that brief a shell
waits for the next sign-in, so the Terminal's text after an ended sign-in reads "Session ended. Sign in again, then
reload the page to come back to this shell."

- **What would be better:** a Reconnect button in that state, as the Terminal has after a lost connection, so nobody
  has to reload the page.
- **Why it wasn't built:** it puts a control where there is none today, which the owner sees drawn first. It also
  changes a rule that a test holds on purpose: a manual retry is offered for every close but a revoked session
  (`apps/add-ons/repl-interpreter/src/lib/closeReason.ts`, and "is false ONLY for a revoked session" in
  `terminal.test.ts`).

Done when the owner has said yes or no to the button. With a yes, the Terminal asks for the same shell again after
the next sign-in, and the test names the new rule.
