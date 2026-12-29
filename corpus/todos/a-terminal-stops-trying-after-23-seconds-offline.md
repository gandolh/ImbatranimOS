---
title: A Terminal stops trying after 23 seconds offline
created: 2026-12-27
status: promoted
tags: [terminal, network]
---

# A Terminal stops trying after 23 seconds offline

Promoted to [brief 360](../briefs/todo/360-a-terminal-comes-back-when-the-network-does.md) on 2026-12-29.

Noticed on 2026-12-27 by the builder of [brief 328](../briefs/done/328-a-terminal-closed-while-offline-ends-its-shell.md).
Read in the code, and seen in the walk of that brief.

A Terminal that loses its connection tries again 5 times, about 23 seconds in all (`MAX_RETRIES` in
`apps/add-ons/repl-interpreter/src/lib/closeReason.ts`). After that it waits for a press on Reconnect, even when the
network comes back a minute later. The shell is still there, so nothing is lost, but the person has to press.

A mend could try once more when the browser says it is online again (the `online` event), or when the tab is shown
again. Whether the Terminal should come back by itself is a choice about what a person sees, so it is asked first.
