---
title: The Update and Upgrade rows read "from" off the installed versions
created: 2026-12-16
status: promoted
tags: [linux-apps, updates]
---

# The Update and Upgrade rows read "from" off the installed versions

Promoted 2026-12-20 to [brief 176](../briefs/done/176-update-and-upgrade-count-from-the-installed-versions.md): one source for "from" (the installed version), the job titles in the pane's words, and the Rebuild deletes a generation Go back can't use.

Seen while building [brief 173](../briefs/done/173-updates-rebuilds-the-apps-a-newer-image-pin-left-behind.md).

- **The rows understate a change.** Since 173 the Rebuild offer lists each app from the version installed now, but the
  Update and Upgrade offers still take "from" off the current pin's package list
  (`apps/backend/src/modules/linux-apps/linux-app-updates.service.ts`, `offer()`). Beside a Rebuild, an app built on an
  older pin shows a smaller change than the one it will get.
- **The job title shows the raw snapshot.** A finished Rebuild reads "Rebuilt on nixos-26.11.2320…", where the rest of
  the pane says "NixOS 26.11, build 2320" (`apps/core/src/modules/settings/UpdatesSettings.tsx`, the job title).
- **Go back's generation stays.** When the previous pin is older than the image's, Go back isn't offered, but the
  Rebuild's clean-up still keeps that generation until Free space.

## To decide

Whether Update and Upgrade should list from the installed version too (one source for all three offers), and whether
the kept generation should go when Go back can't use it.
