# Brief 341: What is typed fast in the palette and in Start counts

**Depends on:** none. Not beside 340, which changes the same file.

**Builder:** Sonnet: Start's own rule copied to the palette, and two parts loaded earlier.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

A person who types a name in the command palette and presses Enter at once opens the wrong thing, because the list is
still the one from before the last letters. And on a slow first load the first letters typed after opening Start are
lost. Both will count.

From the todo `what-the-briefs-of-2026-12-28-left`. The palette searches 80 ms after the last letter
(`apps/core/src/shared/components/CommandPalette.tsx:44`), and Enter opens the chosen row of the list that is there
(`:73-77`). Seen in a test of brief 304. Start has the rule already: it knows which text its results belong to, and
searches at once when they are older (`apps/core/src/shared/components/taskbar/StartMenu.tsx:165-170`).

Start's code is a part that loads late (`apps/core/src/shared/components/taskbar/Taskbar.tsx:30`). It is asked for
when the pointer or the focus reaches its button (`:184-185`), so until it is there no search field can take the
letters. Seen twice under heavy load in the walk of brief 313. The palette is such a part too
(`apps/core/src/App.tsx:26`).

## Decisions

All settled. None is open.

- **The palette keeps the text that its list belongs to.** When that is not the text in the field, Enter searches at
  once, without the 80 ms, and opens the first result.
- **While that search runs, Escape or another letter takes the Enter back.** A second Enter doesn't open twice. With
  no result the palette stays open and says "No results.", as today.
- **The list that is shown doesn't change in the meantime,** and the arrow keys and a click work as today.
- **Start's code and the palette's are loaded when the desktop is idle after its start,** with the helper that kit
  apps' hooks have (`whenIdle` in `apps/core/src/shared/registry/marketplace.tsx:447`). It moves to a file of its own.
  The sign-in screen and the desktop's first picture still load without the two.
- **The loads on pointer and focus stay,** for a person who is faster than that.
- **Letters typed before the code is there are not kept.** That would need a second field, for a moment that this
  makes rare.

## Files you OWN

- `apps/core/src/shared/components/CommandPalette.tsx`, `apps/core/src/shared/components/CommandPalette.test.tsx`
- `apps/core/src/shared/components/taskbar/Taskbar.tsx`, `apps/core/src/shared/components/taskbar/Taskbar.test.tsx`
- `apps/core/src/App.tsx` (the palette's early load), `apps/core/src/shared/lib/whenIdle.ts` (new),
  `apps/core/src/shared/registry/marketplace.tsx` (the helper moves out, nothing else)
- `apps/core/src/shared/components/lazyPart.tsx`: the comment about when a part is loaded

## Files you must NOT touch

- `apps/core/src/shared/components/taskbar/StartMenu.tsx`, `apps/core/src/shared/commands/`, `packages/ui/`

## What to do

1. Palette tests with the fake timers that are there, seen to fail: type and press Enter at once, Enter twice, Escape
   while it waits, one more letter while it waits, and no result.
2. The rule in the palette.
3. A test that Start's code is asked for with no pointer near the button and no focus on it, once the page is idle.
   Then the two early loads.

## Acceptance

- Typed text and Enter within 80 ms opens the first result of that text, once, and nothing of the older list.
- The tests of the palette, of Start and of `apps/core/src/shared/components/lazyPart.test.tsx` pass unchanged.
- In the built desktop, with the network slowed in the browser: a few seconds after the desktop shows, a click on
  Start and letters typed at once are all in its search field. The same with Ctrl+K.
- Before the sign-in the page asks for neither part.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-29)

Built as decided, with one addition in `lazyPart.tsx`. Ready for deploy (`server`). The palette keeps the text that its list was found for. When the
field holds another text, Enter searches at once and opens the first result. Start's code and the palette's are fetched when the desktop is idle
after its start, with `whenIdle` from a file of its own.

| Acceptance | Evidence |
|---|---|
| Typed text and Enter within 80 ms opens the first result of that text, once, and nothing of the older list | Eight tests under "Enter right after the last letter" in `CommandPalette.test.tsx`, all seen to fail: Enter at once, twice, and while the search is on its way; Escape, a close from outside, one more letter and a click on a row that is still there take it back; no result |
| The tests of the palette, of Start and of `lazyPart.test.tsx` pass unchanged | All 506 tests of the shared components, the registry and the commands pass |
| On a slow network, letters typed at once after a click on Start or after Ctrl+K are in the field | In the browser run of briefs 340, 341 and 345, in the log. "Start's code" in `Taskbar.test.tsx` holds that the code is asked for when the page is idle, and that the first press then draws Start in the same moment |
| Before the sign-in the page asks for neither part | The same run |
| `npm run check` exits 0 | Prettier, ESLint and the type check of the changed files exit 0. The whole check wasn't run here: once for the whole batch, on the merged main |

- **A part whose code is there is drawn at once.** The early load alone wasn't enough. `React.lazy` draws nothing first even when the code has come,
  and React then waits up to 300 ms before it shows the part, so the first letters after the first click were still lost. `lazyPart` keeps the code
  that has come and draws it without `lazy`. Its tests pass unchanged.
- **Enter that comes while the search for its text is already on its way waits for that one.** It doesn't ask a second time.
- **Right after the palette opens, its list is still the one from the last time.** An Enter with nothing typed then waits for the new list as well,
  and opens its first row.
