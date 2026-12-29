---
title: A notification closed while the page was offline stays in the bell
created: 2026-12-27
status: promoted
tags: [notifications, linux-apps]
---

# A notification closed while the page was offline stays in the bell

Promoted to [brief 359](../briefs/todo/359-a-notification-its-app-closed-leaves-the-bell.md) on 2026-12-29.

Noticed on 2026-12-27 by the builder of [brief 321](../briefs/done/321-notifications-wait-for-the-next-tab.md).
It was so before that brief. Read in the code, not seen.

When a Linux app closes its own notification while the page has no connection, the page never hears of it, and its
copy stays in the bell. A click on it then runs an action on a notification that the app has taken back.

A mend sends the ids that were closed meanwhile along with the kept notifications when the page says it is ready, and
the page drops them from the bell.
