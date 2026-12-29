# Brief 340: An open Terminal follows the desktop's mode

**Depends on:** none

**Builder:** Sonnet: one call moves to the place where the mode changes.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

When the desktop goes from light to dark, a Terminal that is open keeps its light text area, and the reverse. Only a
Terminal opened after the change has the right colours. An open one will take them at the same moment as the rest of
the desktop.

From the todo `what-the-briefs-of-2026-12-28-left`. The Terminal reads the page's colours in an effect after the mode
has changed (`apps/add-ons/repl-interpreter/src/Terminal.tsx:283-292`). The desktop writes those colours to the page
in an effect of `App`, which is above it (`apps/core/src/App.tsx:41-43`). React runs a child's effects before its
parent's, so the Terminal reads the old colours. Seen in the walk of brief 329.

## Decisions

All settled. None is open.

- **The page gets its colours where the mode changes, not in a component.** `applyAppearance`
  (`apps/core/src/shared/store/appearanceStore.ts:308`) runs from a subscription to the store. It is made in
  `apps/core/src/main.tsx`, where the page is painted for the first time (`:13`), so it comes before every component's
  subscription and before any render. A layout effect in `App` would mend the Terminal only, and not a part that reads
  the colours in a layout effect of its own.
- **One small function in the store's file does both:** paint now, then on every change. It returns what ends the
  subscription, for the tests. The effect in `App` goes.
- **It covers theme, mode and accent,** as the effect did, and a change that comes from the System preference, which
  goes through the store too (`watchSystemMode`, `:206`).
- **No new look.** A Terminal that is opened after the change has these colours today.
- **Code Editor waits one frame for the same reason** (`apps/add-ons/code-editor/src/lib/useOsMonacoTheme.ts:15`).
  That still works, and stays.

## Files you OWN

- `apps/core/src/shared/store/appearanceStore.ts`, `apps/core/src/shared/store/appearanceOnPage.test.tsx` (new)
- `apps/core/src/main.tsx`, `apps/core/src/App.tsx` (the effect and what only it used)

## Files you must NOT touch

- `apps/add-ons/`, `packages/ui/`, `apps/core/src/index.css`

## What to do

1. The test: a component that uses the store's mode and reads `data-theme` and `--accent` from the page in an effect,
   and another that does so in a layout effect. After a change of mode, of theme and of accent both read the new ones.
   See it fail with the write in a parent's effect.
2. The function, then its call in `apps/core/src/main.tsx`, then the effect in `App` goes.

## Acceptance

- The new test passes. The tests of `apps/core/src/shared/store/appearanceStore.test.ts` pass unchanged.
- In the built desktop at 1280x800 and 390x844: a Terminal with text in it is open while the mode goes from light to
  dark and back in Settings. Its ground and its text are each time those of a Terminal opened after the change. The
  same with the System mode when the browser's preference changes.
- The first paint of a page in dark mode shows no light flash, as today.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-29)

Built as decided. Ready for deploy (`server`). `keepAppearanceOnPage` in `appearanceStore.ts` paints the page, then paints it again on every change of
theme, mode or accent. `main.tsx` calls it before the first render, and the effect in `App` is gone.

| Acceptance | Evidence |
|---|---|
| The new test passes | Both tests of `appearanceOnPage.test.tsx`: a change of mode, of theme and of accent, and one of the device's colour scheme under System. With the write in a parent's effect both failed: after a change to dark, both kinds of effect read light's colours |
| The tests of `appearanceStore.test.ts` pass unchanged | All 277 tests of the store's folder pass |
| An open Terminal has the colours of a new one, on two screens and under System | In the browser run of briefs 340, 341 and 345, in the log |
| No light flash on the first paint in dark mode | The same run. The page is painted at the same line of `main.tsx` as before |
| `npm run check` exits 0 | Prettier, ESLint and the type check of the changed files exit 0. The whole check wasn't run here: once for the whole batch, on the merged main |

- **The sign-in screen follows a change too now,** since the subscription starts before the desktop does. Nothing on that screen changes the look, and
  the device's colour scheme is still watched by the desktop alone.
