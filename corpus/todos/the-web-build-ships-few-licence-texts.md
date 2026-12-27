---
title: The web build ships few licence texts
created: 2026-12-27
status: promoted
tags: [build, licences]
---

# The web build ships few licence texts

Promoted on 2026-12-27 to [brief 303](../briefs/done/303-the-web-build-lists-the-licences-of-its-packages.md).

Found by [brief 224](../briefs/done/224-the-media-player-opens-mkv-films.md), and older than it. The production build of the desktop drops the licence comments
of the packages it bundles, and has no file that lists them. MIT, the Apache License and others ask that their notice goes along
with a copy of the code.

Since brief 224 `apps/core/public/licenses/` holds the texts and a notice for the Media Player's two packages alone. That notice is
written by hand, so a new version of either means editing it.

Done when the build writes the notices of every package it bundles into the desktop's files, and the hand-written one is made
the same way or checked against the installed versions.
