---
title: A second check's clone goes with the first install
created: 2026-12-27
status: promoted
tags: [marketplace, backend]
---

# A second check's clone goes with the first install

Promoted on 2026-12-27 to [brief 324](../briefs/done/324-an-accepted-installs-clone-stays-until-it-is-built.md).

The one path that the checked model of app installs still finds in the code. The config was `Installs.today-clone.cfg` (`Installs.no-kept-clone.cfg` since brief 324) in
[verify-app-installs](../../.claude/skills/verify-app-installs/SKILL.md), and the rule it breaks is `CloneStays`.

What a person does: check the same URL twice, in two tabs, and press Install in both. The second press has to come in
the moment after the first app is installed, while the folders of its older builds are being removed.

What a person sees: the app is installed from the first check, and its row says "Install failed: null is not a directory
in the repository". The words were read from the test, not seen on the screen. A new check of the URL installs the app
again and takes the line away.

Why: a check's clone is safe from the clean-up only until Install is pressed (`PendingInspections.holds`). After that it
waits in the queue as a build that no row names, and `removeBuilds` of the first install deletes it.

- `marketplace.replay.spec.ts` has the path as a test that is expected to fail ("the clean-up of one install leaves the
  clone of the next one that was accepted").
- With `KeepsQueuedClone = TRUE` every rule of the model holds: the clean-up leaves the clone of an install that was accepted
  and has not ended.

Done when that test passes as a plain `it`, and `KeepsQueuedClone` is `TRUE` in the configs that describe the code.
