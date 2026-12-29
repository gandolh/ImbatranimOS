---
title: A cut reply makes the Media Player call a film corrupt
created: 2026-12-27
status: promoted
tags: [media-player, network]
---

# A cut reply makes the Media Player call a film corrupt

Promoted to [brief 355](../briefs/todo/355-a-film-goes-on-after-a-cut-reply.md) on 2026-12-29.

Seen on 2026-12-27 while brief 334 was drawn: a tunnel cut replies in the middle (the browser reported
`ERR_CONTENT_LENGTH_MISMATCH`), and the Media Player said that an MKV film "is corrupt". It did not ask again. A weak
connection would probably do the same.

**Where.** `apps/add-ons/media-player/src/film/fileInRanges.ts`: `ask` retries a request that got no answer or a 5xx,
but `read` calls `arrayBuffer()` on the answer outside of it. A body that ends early rejects there, so the error is not
an `Unread` and counts as a decoding fault, not a network one.

**What a mend looks like.** Read the body inside the part that retries, so a cut body is asked for again with the same
waits, and a body that stays cut ends as `Unread`. The film then says what a film that can't be read says today. A
test cuts the body of one range once and expects the bytes; another cuts it every time and expects `Unread`.

Not run after the first sighting: only the code was read.
