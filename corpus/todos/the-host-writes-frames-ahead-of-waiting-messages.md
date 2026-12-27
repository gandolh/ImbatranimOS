---
title: The host writes frames ahead of waiting messages
created: 2026-12-27
status: promoted
tags: [linux-apps, wayland-host]
---

# The host writes frames ahead of waiting messages

Promoted on 2026-12-27 to [brief 308](../briefs/todo/308-a-linux-window-is-announced-before-its-first-picture.md).

Read in the code by the builder of [brief 216](../briefs/done/216-a-desktop-keeps-running-when-its-tab-goes.md), and not
seen happen.

- **What a person would see:** a Linux app that is drawing while the page reloads comes back as an empty window, until
  its next frame.
- **Where:** `tick` in `apps/wayland-host/src/main.rs` writes frames before the messages that still wait in the
  outbox. A picture can then leave before the message that announces its window, and the tab drops a picture for a
  window it doesn't know.
- **What brief 216 did mend:** the gateway's own order on a comeback (the host hears `output`, `resync`, then
  `freeze: false`), which took 8 blank comebacks of 550 to 0.

Done when `tick` sends the outbox first, with a host test in which a frame and its window's message are due in the
same tick, or this page says why that can't happen.
