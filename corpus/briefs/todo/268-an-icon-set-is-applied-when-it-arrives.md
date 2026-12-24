# Brief 268: An icon set is applied when it arrives, with Settings open or closed

**Depends on:** none.

**Builder:** Sonnet: one hook's state moves out of the component, with the tests it has.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Pick Fluent or WhiteSur, close Settings while it downloads, and nothing happens: the set is on the machine and the
icons stay as they were. The row says "The icons change when it is here." After this that is true with Settings closed
too.

The running download is state of the Settings pane: `useIconSets()`
(`apps/core/src/modules/settings/AppearanceSettings.tsx:285`) keeps it in `useState` at `:289`, polls the job from
there and applies the set in an effect (`:322-340`). When the window closes, all of it goes. Seen by the builder of
brief 191.

## Decisions

All settled. None is open.

- **The download moves into a small store of the tab.** It holds which set, the job's number, the last line of its log
  and the reason of a failure. It asks for the job once a second while a download runs, whether Settings is open or
  not, and stops with it.
- **The pane only shows that store,** in the words and places it has now. When Settings is opened again during a
  download the row says so, and a failure that came meanwhile is shown where it is shown today.
- **A choice whose set was removed elsewhere still goes back to our own icons,** as the pane does today. That part
  stays in the pane, because it is about jobs it didn't start.
- **A reload of the page ends the wait, as today.** The set is installed, and the next click on its card applies it at
  once.
- **What is stored doesn't change:** the choice is written by `setIcons`, as now, and only when the set has arrived.

## Files you OWN

- `apps/core/src/modules/settings/AppearanceSettings.tsx`,
  `apps/core/src/modules/settings/AppearanceSettings.test.tsx`
- A new store file with its test in the same folder

## Files you must NOT touch

- `apps/core/src/shared/store/appearanceStore.ts`, `apps/core/src/modules/settings/LinuxAppsSettings.tsx`,
  `apps/backend/`

## What to do

1. Show it first: start a download in the test, take the pane down, let the job end, and expect the set to be chosen.
2. Move the state and the poll. Keep the refresh of the Linux apps list and of the store's size.
3. Test the same for a failure: the pane opened again shows the sentence it shows today.

## Acceptance

- The tests that `apps/core/src/modules/settings/AppearanceSettings.test.tsx` has today pass unchanged, those about a
  download among them.
- In the dev container: click a set that isn't installed, close Settings at once, and watch the desktop's icons change
  when the job ends.
- No request for the job is sent once no download runs and Settings is closed.
- `npm run check` exits 0.
