# Brief 337: The Media Player's line about blocked playback goes when the film plays

**Depends on:** none

**Builder:** Sonnet: one state split in two, and four apostrophes.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

When the browser refuses to start a film by itself, the Media Player says so over the whole picture. The line stays
after Play is pressed, so the film runs behind it. It will go as soon as the film plays.

From the todo `what-the-briefs-of-2026-12-28-left`. `play` sets the line in the same state as a real failure
(`apps/add-ons/media-player/src/components/TrackStage.tsx:306-311`). `handlePlay` (`:145`) never takes it back, and
the message covers the stage (`:528`). Every refusal is called a block, also the `AbortError` that comes when a person
pauses before the film has started. Read in the code by two builders and again for this brief, not run.

The same player writes "can't" with a curly apostrophe in two sentences
(`apps/add-ons/media-player/src/lib/mediaError.ts:13`, `:15`) and with a straight one in the others.

## Decisions

All settled. None is open.

- **"Blocked" is a state of its own.** The element's `play` event ends it, under the check that `handlePlay` has for
  an element that a failure left empty. Trying a film the other way (`openRewrapped`, `:186`) ends it too, as today.
- **A real failure stays,** and is shown rather than "blocked" when both are there.
- **Only a refusal named `NotAllowedError` is a block.** The HTML standard gives that name to a refused start.
  `AbortError` is a pause or an emptied element, and for `NotSupportedError` the element's own error event speaks.
- **The sentence, its look and its place stay as they are.** While it shows, the layout is the one a failure has
  today.
- **The straight apostrophe stays,** since `corpus/wiki/ai-tells.md` lists the curly one as a tell. The four strings
  that still have a curly one change: the two above, `apps/add-ons/notepad/src/components/NoteEditor.tsx:488` and
  `apps/add-ons/calculator/src/ScientificPad.tsx:90`.

## Files you OWN

- `apps/add-ons/media-player/src/components/TrackStage.tsx`, `apps/add-ons/media-player/src/MediaPlayer.test.tsx`
- `apps/add-ons/media-player/src/lib/mediaError.ts`, `apps/add-ons/media-player/src/lib/mediaError.test.ts`, and the
  same words in `apps/core/e2e/mediaPlayer.spec.ts`
- `apps/add-ons/notepad/src/components/NoteEditor.tsx` and `apps/add-ons/calculator/src/ScientificPad.tsx`: the one
  string in each

## Files you must NOT touch

- `apps/add-ons/media-player/src/film/`, `apps/add-ons/media-player/src/components/TransportBar.tsx`, `packages/ui/`

## What to do

1. Tests in `apps/add-ons/media-player/src/MediaPlayer.test.tsx`, seen to fail: a `play()` refused once with
   `NotAllowedError` and then taken, with its `play` event, and a `play()` refused with `AbortError`.
2. A test that a real failure stays after a `play` event, and that it wins over a block.
3. The state, then the four strings and the tests that quote them.

## Acceptance

- The line is there after the refusal and gone after the `play` event. The picture and the controls are then those of
  a playing film.
- After an `AbortError` nothing is said.
- No string in `apps/add-ons` or `packages/ui` that a person reads has a curly apostrophe.
- In a browser that refuses to start sound by itself: a film opened by a reload shows the line, and Play takes it
  away, at 1280x800 and 390x844.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-29)

Built as decided. Ready for deploy (`server`). `TrackStage.tsx` keeps "blocked" apart from what is wrong with a file. The element's `play` event ends it,
and so does trying the film the other way. Only a refusal named `NotAllowedError` sets it. The sentence, its look and its place are as they were.

| Acceptance | Evidence |
|---|---|
| There after the refusal, gone after the `play` event | "says so until it plays" in `MediaPlayer.test.tsx`: the sentence and its Download button are gone, and the button says Pause |
| Nothing is said after an `AbortError` | A test, and the same one for `NotSupportedError`. A film that the browser can't play is still told of by its own error event |
| A real failure stays and wins | A test with a block before the failure, one after it, and a `play` event at the end |
| Trying the other way ends it | A test with an MP4 that is blocked and then refused |
| No curly apostrophe in `apps/add-ons` or `packages/ui` that a person reads | The four strings changed. What a search still finds there is in names of tests |
| In a browser that refuses to start sound by itself, at both sizes | In [the log](../../log.md), in the entry about the browser run of briefs 337, 338 and 355 |
| `npm run check` exits 0 | Prettier, ESLint and the type check of the changed files exit 0. The whole check wasn't run here: once for the whole batch, on the merged main |

- **A reload alone doesn't show the line.** A window that comes back after a reload has its film paused and starts nothing (brief 218). The line comes when a
  film is chosen from the queue and the browser refuses it.
- **Three of the five new tests failed before the change:** the one with the `play` event and the two refusals that are no block. The other two hold what was right
  already: the failure wins, and the other way ends the block.
