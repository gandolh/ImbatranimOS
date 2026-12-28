---
title: A removed Linux app leaves its launcher behind
created: 2026-12-26
status: promoted
tags: [linux-apps, desktop, search]
---

# A removed Linux app leaves its launcher behind

Promoted on 2026-12-27 to [brief 307](../briefs/done/307-search-hides-the-launchers-the-desktop-hides.md).

Seen by the builder of [brief 259](../briefs/done/259-the-script-tests-run-in-the-gate.md) on 2026-12-25. After a Linux app is removed, its launcher
`linux-<app>.desktop` stays in `~/Desktop`. The desktop hides it, but Start's search lists it as a file, with an empty icon
and a name that says nothing to a person.

To settle first: does the launcher go with the app, or does the search hide what the desktop hides? The first deletes a file
in the person's home, and a person may have renamed it or changed it.
[Brief 280](../briefs/done/280-search-results-in-start-have-their-icon.md) gives the row an icon either way (built 2026-12-26): the plain file's.
