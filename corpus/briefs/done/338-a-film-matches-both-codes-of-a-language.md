# Brief 338: A film finds its other sound track under both codes of a language

**Depends on:** none

**Builder:** Sonnet: one comparison, with tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

A film whose main sound can't be played takes the next track in the same language. Twenty languages have two codes,
such as `ron` and `rum` for Romanian, and a film that uses both stays silent. The two will count as one language.

From the todo `what-the-briefs-of-2026-12-28-left`. `chooseSound` compares the codes as the file has them
(`apps/add-ons/media-player/src/film/openFilm.ts:381-383`). Mediabunny hands on what the file says: three letters, or
the first part of a language tag, such as `ro`. The codes with two forms are those of ISO 639-2, Romanian, German,
French, Dutch and Greek among them. Read in the code, and named as left in brief 331's outcome.

## Decisions

All settled. None is open.

- **The browser's own table decides:** both codes go through `Intl.getCanonicalLocales` before they are compared. It
  gives `ro` for `ron`, `rum` and `ro`. All twenty pairs were tried in Node on 2026-12-29 and each came out as one. So
  no table of ours is needed, and every browser the desktop runs in has the call.
- **A code that the call refuses is compared as it is written.** It throws a `RangeError` for something that is no
  language.
- **"Unknown" stays as it is:** `und` equals `und` and nothing else.
- **The choice itself doesn't change.** The main track comes first, then the order of the file, and commentaries and
  tracks for people who can't hear or see well are left out. A film still never changes its language.
- **Nothing else reads the code,** so nothing is shown or stored differently.

## Files you OWN

- `apps/add-ons/media-player/src/film/openFilm.ts`, `apps/add-ons/media-player/src/film/openFilm.test.ts`
- `corpus/wiki/decisions-sessions-and-weight.md`: one clause at the line about the next sound track

## Files you must NOT touch

- `apps/add-ons/media-player/src/components/`, `apps/add-ons/media-player/src/film/dolby.ts`, `package.json`

## What to do

1. Tests in "a film with more than one sound track", seen to fail: a DTS track marked `ron` with an AAC one marked
   `rum`, and the reverse.
2. Tests for what stays: `ron` with `eng` is silent, and so is `und` with `ron`.
3. The comparison, in a small function of its own.

## Acceptance

- The two films with both codes play their second track. The other tests of the file pass unchanged.
- With ffmpeg, an MKV with a DTS track marked `ron` and an AC-3 track marked `rum`. `ffprobe` shows the two codes as
  written. In the built desktop in Chromium the AC-3 track is heard, read with an `AnalyserNode` as in brief 331.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-29)

Built as decided. Ready for deploy (`server`). `chooseSound` in `apps/add-ons/media-player/src/film/openFilm.ts` puts both codes through
`Intl.getCanonicalLocales` before it compares them. A code that the call refuses is compared as the file has it. Which track comes first and which are left out is as it was.

| Acceptance | Evidence |
|---|---|
| The two films with both codes play their second track | "counts the two codes and the tag of a language as one" in `openFilm.test.ts`: `ron` with `rum`, `rum` with `ron`, and `rum` with a tag that begins with `ro`. It failed before the change |
| The other tests of the file pass unchanged | All 29 pass. The two helpers `open` and `heard` have one more argument, which no older test gives |
| An MKV from ffmpeg with both codes, heard in the built desktop | In [the log](../../log.md), in the entry about the browser run of briefs 337, 338 and 355 |
| `npm run check` exits 0 | Prettier, ESLint and the type check of the changed files exit 0. The whole check wasn't run here: once for the whole batch, on the merged main |

- **Two more tests hold what stays,** and passed before the change too: an unknown language is the same as no other, and a tag that names no language (`x-a`)
  is compared as it is written.
- **Only a tag can be refused.** Mediabunny turns a code of the wrong shape into "unknown" by itself, but hands on the first part of a tag whatever it is.
