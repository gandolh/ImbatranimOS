---
title: The session bus outlives a server without a Wayland host
created: 2026-12-27
status: promoted
tags: [linux-apps, backend]
---

# The session bus outlives a server without a Wayland host

Promoted on 2026-12-27 to [brief 319](../briefs/todo/319-the-session-bus-ends-with-its-session.md).

Seen twice in the walk of [brief 217](../briefs/done/217-the-next-tab-continues-your-desktop.md), and once more in the
walk of [brief 290](../briefs/done/290-an-install-that-a-restart-cut-off-says-so.md).

- **What happens:** when the backend stops and no Wayland host is running, the `dbus-daemon` processes it started stay
  behind (`apps/backend/src/modules/linux-apps/session-bus.service.ts:149`). A backend that is ended with `kill -9`
  leaves them too, and the installed apps' servers with them.
- **Who it reaches:** nobody in production, where the container stops with the backend. A development machine and a
  walk that restarts the backend collect one bus per start.

Done when a stopped backend leaves no bus of its own behind, with a test, or this page says why the container's stop
is the only case that counts.
