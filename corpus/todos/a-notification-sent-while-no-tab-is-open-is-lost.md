---
title: A notification sent while no tab is open is lost
created: 2026-12-27
status: promoted
tags: [notifications, linux-apps, sessions]
---

# A notification sent while no tab is open is lost

Promoted on 2026-12-27 to [brief 321](../briefs/done/321-notifications-wait-for-the-next-tab.md).

Noticed by the builder of [brief 216](../briefs/done/216-a-desktop-keeps-running-when-its-tab-goes.md). Since that brief a
desktop runs on for 24 hours after its tab closed, and a Terminal's job may finish in that time.

- **What a person sees:** a job that ends with a notification (`notify-send`, or an app's own) while no tab shows the
  desktop leaves nothing behind. The next tab opens to an empty bell.
- **Why:** a notification goes to the tab that is open and is kept nowhere on the server.

Keeping notifications for the next tab is a new behaviour with questions of its own: how many, for how long, and
whether they sound when the tab opens. So it is a brief with the owner's answers, not a mend.

Done when a notification sent to a left desktop is in the bell of the next tab that takes it, or the owner has said
that it stays as it is.
