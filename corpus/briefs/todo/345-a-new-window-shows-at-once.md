# Brief 345: A window shows at once on a busy machine

**Depends on:** none. Not beside 340, which changes the same file.

**Builder:** Sonnet: one condition in two places, after a test that shows the cause.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

On a busy laptop a window of Files stayed invisible for about three seconds after it was opened. It was there and
could be used, but it was fully transparent. A window will show at once, and fade in only when the code that fades it
has arrived.

From the todo `what-the-briefs-of-2026-12-28-left`. Seen once on each of two builds. The likely cause was read in the
code and not run: the animation code is a part of its own that loads after the page (`apps/core/src/main.tsx:15`,
`apps/core/src/lib/motionFeatures.ts`). A window starts at `opacity: 0`
(`apps/core/src/shared/components/window/Window.tsx:363`), and only that code takes it to 1. If the part never came,
no window would ever show. Start's menu begins the same way
(`apps/core/src/shared/components/taskbar/StartMenu.tsx:255`).

## Decisions

All settled. None is open.

- **No fade before the code is there.** Until then a window and Start begin as they end, which is what a person who
  asked for less motion has today.
- **It is decided once, when the window opens.** A window that is open when the code arrives doesn't move or fade
  then.
- **A small file of our own says whether the code is there:** it holds the import that `apps/core/src/main.tsx` hands
  to `LazyMotion` and remembers that it ended well. framer-motion 12 doesn't export the context that knows it. The
  import stays dynamic, so the first page load doesn't grow.
- **Once the code is there, nothing changes:** the same fade and zoom, the fade alone beside a Linux app, and nothing
  for less motion.
- **If the test of step 1 passes on today's code, stop** and write into the outcome what was found. Then the cause is
  another one.

## Files you OWN

- `apps/core/src/lib/motionReady.ts` (new), `apps/core/src/main.tsx`
- `apps/core/src/shared/components/window/Window.tsx`, `apps/core/src/shared/components/window/Window.test.tsx`
- `apps/core/src/shared/components/taskbar/StartMenu.tsx`,
  `apps/core/src/shared/components/taskbar/StartMenu.test.tsx`

## Files you must NOT touch

- `apps/core/src/shared/components/desktop/`, `packages/ui/`, `package.json`

## What to do

1. A test that renders a window inside a `LazyMotion` whose code never comes, and sees that its opacity is 1. The same
   for Start's menu. See both fail.
2. A test that a window opened after the code has come begins at 0 and ends at 1, and that one opened before it stays
   at 1 when the code comes.
3. The file, its use in `apps/core/src/main.tsx`, and the condition in the two components.

## Acceptance

- The new tests pass, and those of the two components that are there pass unchanged.
- In the built desktop, with the request for the animation code held back in the browser: a window of Files, one of
  Notepad and Start show at once and can be used and closed. When the request is let through, nothing on the screen
  jumps, and the next window fades in as today.
- With less motion asked for, everything is as today.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
