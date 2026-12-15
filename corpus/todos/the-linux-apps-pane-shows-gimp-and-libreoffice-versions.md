---
title: The Linux apps pane shows GIMP's and LibreOffice's versions
created: 2026-12-14
status: promoted
tags: [linux-apps, nix]
---

# The Linux apps pane shows GIMP's and LibreOffice's versions

Promoted 2026-12-15 to [brief 172](../briefs/todo/172-the-linux-apps-pane-reads-every-apps-version.md).

The pane shows no version for GIMP or LibreOffice. `parseProfileList` in `linux-apps.service.ts` reads the version
from the first store path of each profile element. For these two apps that path is an extra output or a wrapper,
`gimp-3.0.8-man` and `libreoffice-25.8.5.2-wrapped`, so the `-(\d[^-]*)$` match finds nothing. Firefox's first path
is the package itself, which is why it shows a version.

Read the version from the store path whose name is the package's, or strip a known suffix (`-man`, `-wrapped`,
`-bin`, `-dev`) before matching. The Updates offer compares installed versions too, so it gains from the same fix.
Found on Brief 170's walk, 2026-12-14.
