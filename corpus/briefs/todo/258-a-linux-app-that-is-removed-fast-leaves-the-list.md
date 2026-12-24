# Brief 258: A Linux app that is removed quickly leaves the list

**Depends on:** none.

**Builder:** Sonnet: the same few lines in two panes.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Removing a Linux app can take less than a tenth of a second. Settings then never sees the job run, keeps the removed
app in its list, and Start keeps its entry. After this both are read again after every job.

`apps/core/src/modules/settings/LinuxAppsSettings.tsx:109-120` refreshes the list, the store's size and Start only for
a job it saw running before. The button's `start()` (`:127`) throws the answer of its request away, although that
answer is the job. A removal of 88 ms left its row in the list for the three minutes a walk watched it (seen by the
builder of brief 191). `apps/core/src/modules/settings/UpdatesSettings.tsx:166-179` has the same lines, so a check
that fails at once shows old offers.

## Decisions

All settled. None is open.

- **The answer to the button's request goes into the shared job entry,** as the Icons row does it
  (`apps/core/src/modules/settings/AppearanceSettings.tsx:354`). The pane has then seen the job run, however short it
  was.
- **A job with another number than the last one seen counts as news too,** so one that another tab started and ended
  is not missed.
- **The first job seen after the pane opens is not news.** The lists are being read at that same moment, and reading
  them twice would run Nix twice.
- **Both panes get the same rule from one small hook,** because two copies of it are how the second one kept the
  fault.

## Files you OWN

- `apps/core/src/modules/settings/LinuxAppsSettings.tsx`, `apps/core/src/modules/settings/UpdatesSettings.tsx`,
  `apps/core/src/modules/settings/UpdatesSettings.test.tsx`
- A new hook file in the same folder, and a new test file for the Linux apps pane

## Files you must NOT touch

- `apps/core/src/modules/settings/AppearanceSettings.tsx`, `apps/backend/`

## What to do

1. Show it first: a test whose first look at the job already says "done". The removed app is still listed today.
2. Write the hook and use it in both panes. What each pane reads again after a job stays its own.

## Acceptance

- The tests that `apps/core/src/modules/settings/hiddenPolls.test.tsx` and
  `apps/core/src/modules/settings/UpdatesSettings.test.tsx` have today pass unchanged.
- In the dev container: remove a small Linux app. Its row and its entry in Start are gone within two seconds, with no
  reload.
- Opening Settings asks for the list of installed apps once, by the browser's network log.
- `npm run check` exits 0.
