---
title: Files can keep an error after an ended sign-in
created: 2026-12-27
status: promoted
tags: [files, sessions]
---

# Files can keep an error after an ended sign-in

Sorted on 2026-12-29 against that day's code and promoted to [brief 358](../briefs/done/358-the-licences-folder-has-every-text.md), [brief 365](../briefs/done/365-windows-read-again-after-a-new-sign-in.md), [brief 370](../briefs/blocked/370-files-counts-what-it-shows.md) (waits for its drawing).

Seen once in two tries on 2026-12-27, in a walk of the production build.

**Steps.** A Files window is open. The sign-in ends while the folder reloads (the cookie is gone), and the person signs
in again.

**Seen.** "Could not load this folder." stays above the rows, which are listed, for well over half a minute. It went
away when the window was next brought to the front.

**Expected.** The error leaves when the folder loads after the new sign-in.

Two smaller things from the same walk:

- Files' count includes hidden folders: "9 items" under 7 rows.
- `/licenses/` answers 200 with the desktop's page for a file name that isn't there, so a check of the licence texts
  ([brief 303](../briefs/done/303-the-web-build-lists-the-licences-of-its-packages.md)) has to look at the content type too. Brief 358 made it a 404 on 2026-12-30.
