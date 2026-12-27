---
title: The Media Player at phone width
created: 2026-12-27
status: promoted
tags: [media-player, phone, ui]
---

# The Media Player at phone width

Promoted on 2026-12-27 to [brief 334](../briefs/blocked/334-the-media-player-fits-a-phone.md) (waits for its drawing).

Seen in the walk of [brief 224](../briefs/done/224-the-media-player-opens-mkv-films.md), and older than it. At 390x844 with a folder open:

- The queue stands beside the film at a fixed width (`w-52` in `Playlist.tsx`) and takes 170 of the 390 px.
- The transport row doesn't fit what is left. It is cut off through the next button, and what follows it (shuffle, repeat,
  speed, volume) is out of sight.

A new layout is drawn first.

Done when every control can be reached at 390 px and the film has the window's width.
