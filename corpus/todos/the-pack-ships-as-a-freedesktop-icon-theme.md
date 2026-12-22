---
title: The pack ships as a freedesktop icon theme
created: 2026-12-21
status: promoted
tags: [icons, design, linux-apps]
---

# The pack ships as a freedesktop icon theme

Promoted to [brief 190](../briefs/todo/190-our-icons-ship-as-a-linux-icon-theme.md) on 2026-12-22.

From [brief 178's research](../wiki/research-linux-icon-themes.md), section 3 and the first recommendation.

A build step reads `design/icon-pack/tools/pack.mjs` and writes three themes into the image: `ImbatranimOS-Apricot-Light`,
`ImbatranimOS-Apricot-Dark` and `ImbatranimOS-Classic`, plus `ImbatranimOS-Classic-Dark` whose `scalable` folder links
Classic's (the Classic look has no dark colours of its own). Each holds an `index.theme` (`Inherits=hicolor`, one
`scalable/apps` folder, `Type=Scalable`, sizes 8 to 512) and the 17 SVGs under the file names in the page's names
table, with a relative symlink per alias. Colours are baked in per look; the tile's corner is `rx`. About 25 KB.

Part of the work: a check that the kit's `packages/ui/src/appIcons/*Icon.tsx` and `pack.mjs` draw the same shapes, since
brief 131 ported one from the other by hand. Paint, Diff and Code Editor keep `imbatranim-*` names. Verify with
`gtk-update-icon-cache --validate` on the output and a GTK lookup of every name, as the research did.
