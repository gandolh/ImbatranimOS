---
title: A film that names no colour matrix has slightly wrong colours
created: 2026-12-27
status: promoted
tags: [media-player]
---

# A film that names no colour matrix has slightly wrong colours

Promoted on 2026-12-27 to [brief 330](../briefs/done/330-a-film-without-a-colour-matrix-has-the-right-colours.md).

Left by [brief 224](../briefs/done/224-the-media-player-opens-mkv-films.md), seen in its trial. A film can say which matrix its colours were made with, and
some don't. In a rewrapped one pure green came out as 0,216,2, where `<video>` shows 0,255,2 for the same MKV and
its MP4; red was 255,24,0 and not 254,0,0. It looks like a BT.601 picture drawn as BT.709.

Mediabunny writes "unspecified" into the MP4 pieces (`colr nclx` 2/2/2/0). Leaving `colorSpace` out of the decoder's
configuration changed nothing. Not tried: naming BT.601 for a small picture and BT.709 for a large one when the film is silent
about it, a common guess.

Done when a rewrapped film without a matrix shows the colours `<video>` shows.
