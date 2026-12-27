---
title: An app from a URL with a damaged record isn't listed
created: 2026-12-27
status: promoted
tags: [marketplace, backend]
---

# An app from a URL with a damaged record isn't listed

Promoted on 2026-12-27 to [brief 327](../briefs/blocked/327-a-failed-install-with-a-damaged-record-can-be-cleared.md)
(waits for its drawing).

Left by [brief 290](../briefs/done/290-an-install-that-a-restart-cut-off-says-so.md). An accepted install of an app from a URL is
listed after a restart from its row in `marketplace_installs`: the source, the trust and the manifest. A row that no longer
reads is skipped (`readAcceptedUrlInstall` in `url-app-record.ts`). The rest of the list is as it was, the person sees nothing of
that app, and the row stays.

It takes a hand edit, a damaged backup, or a later version whose rules refuse a manifest that was fine before. An
**installed** app with such a record has a line of its own today: "installed from a URL, but its stored manifest is
damaged. Uninstall it". A failed install has nothing to uninstall, so it needs words of its own and a way to clear it.

Done when such a row is named in the Marketplace and can be cleared, or goes by itself at a start and the system log says so.
