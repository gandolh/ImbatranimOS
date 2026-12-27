---
title: A film with DTS or TrueHD sound plays silent
created: 2026-12-27
status: promoted
tags: [media-player, ui]
---

# A film with DTS or TrueHD sound plays silent

Promoted on 2026-12-27 to [brief 331](../briefs/done/331-a-film-plays-the-sound-track-the-browser-can.md) and [brief
332](../briefs/blocked/332-a-silent-film-says-why.md) (waits for its drawing).

Left by [brief 224](../briefs/done/224-the-media-player-opens-mkv-films.md). The Media Player decodes Dolby Digital sound (AC-3, E-AC-3) in the tab. DTS
(`A_DTS` in an MKV) and TrueHD (`A_TRUEHD`) are decoded by neither the browser nor us: `planSound` in
`apps/add-ons/media-player/src/film/openFilm.ts` (line 375) returns null, and the film plays without sound.

A person sees the picture, a volume control that works, and no word about why it is quiet. `<video>` did the same before.

A notice on a film that plays is a new place on the screen, so it is drawn first. Decoding either sound wasn't
looked into.

Done when such a film plays with its sound, or says why it has none.
