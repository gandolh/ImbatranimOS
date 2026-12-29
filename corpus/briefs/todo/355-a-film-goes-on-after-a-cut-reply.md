# Brief 355: A film goes on after a cut reply

**Depends on:** none

**Builder:** Sonnet: one function that also reads the body, and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

When a connection cuts a reply in the middle, the Media Player says that an MKV film "is corrupt", and stops. The film
is fine. The player should ask for that part again, as it does when no reply comes at all.

From the todo `a-cut-reply-makes-the-media-player-call-a-film-corrupt`.

`ask` in `apps/add-ons/media-player/src/film/fileInRanges.ts:18-31` tries a range four times when no answer comes or
when the server answers with a 5xx. `read` takes the body outside of it, at line 38. A body that ends early rejects
there, so nobody asks again. The error isn't an `Unread`, and `fail` in
`apps/add-ons/media-player/src/film/openFilm.ts:288` therefore calls it "decode". The person reads "This file is
corrupt or uses an encoding this browser can't decode." (`apps/add-ons/media-player/src/lib/mediaError.ts:13`).

Seen on 2026-12-27 through a tunnel, where the browser reported `ERR_CONTENT_LENGTH_MISMATCH`. After that only the
code was read.

## Decisions

All settled. None is open.

- **The body is read inside the part that tries again.** `ask` returns the bytes and the `Content-Range` header,
  because both of its callers need one of them. A cut body counts as no answer: the same four tries and the same
  waits.
- **A body shorter than its `Content-Range` says is a cut one too.** Some proxies end a cut reply without an error,
  and the film's reader would call that corrupt as well.
- **A body that stays cut ends as `Unread`.** The person then reads "A network error interrupted playback.", which the
  app has for this case already (`apps/add-ons/media-player/src/lib/mediaError.ts:11`). No new words.
- **A film that is closed while a body is read stops at once,** as today: the abort is thrown and nothing is asked
  again.
- **The start of a film keeps its own way.** When a film can't be opened at all,
  `apps/add-ons/media-player/src/components/TrackStage.tsx:199` hands the file to the browser's own player. That
  stays. It now comes after the four tries for a cut body too.
- **Stored data isn't touched.**

## Files you OWN

- `apps/add-ons/media-player/src/film/fileInRanges.ts`
- `apps/add-ons/media-player/src/film/testFilm.ts` (the stand-in server),
  `apps/add-ons/media-player/src/film/openFilm.test.ts`

## Files you must NOT touch

- `apps/add-ons/media-player/src/film/openFilm.ts`, `apps/add-ons/media-player/src/lib/`,
  `apps/add-ons/media-player/src/components/`, `apps/backend/`, `packages/ui/`

## What to do

1. Teach `serve` in `testFilm.ts` (line 116) to cut the body of a range: once, or every time. A `Response` over a
   stream that gives some bytes and then an error does it. Add a kind that ends early without an error.
2. Write the tests beside "tells once that the file can't be read any more" (`openFilm.test.ts:107`) and see them
   fail:
   - a range cut once: the film holds what it should, and `onFailed` isn't called
   - a range cut every time: `onFailed` is called once, with "network"
   - a short body without an error, once: as the first
   - a film that is closed while a body is cut: no further request
3. Move the reading of the body into `ask`.

## Acceptance

- The four tests pass, and the first three failed on the old code.
- The other tests of `apps/add-ons/media-player/src/film/` pass unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
