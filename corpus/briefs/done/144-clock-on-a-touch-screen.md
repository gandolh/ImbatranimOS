# Brief 144: Clock's Remove shows on a touch screen

**Depends on:** brief 142 (the tabs' and weekday toggles' sizes).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: two buttons' visibility in one add-on.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix A6 (rank 13 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

In Clock (`apps/add-ons/clock/src/`) removing a world clock (`tabs/ClockTab.tsx`) or an alarm (`tabs/Alarms.tsx`)
is a button that shows only on hover (`opacity-0 group-hover:opacity-100`), so a finger cannot find it.

Shot: `shots/phone-390-dark/app-clock.png`.

## Decisions

None of them is open.

- **At rest on touch:** on a touch-only screen both Remove buttons show without hover and are 44 px; with a mouse they
  behave as today.

## Files you OWN

- `apps/add-ons/clock/src/tabs/ClockTab.tsx`, `tabs/Alarms.tsx` and their tests.
- Corpus: [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The tabs and the weekday toggles (brief 142).
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. A test that fails today: on a touch-only screen the Remove buttons are visible.
2. Build it.
3. Walk at 390x844 by touch: add a city and an alarm, remove both.

## Acceptance

- [ ] A city and an alarm are removed by touch at 390x844 and 768x1024.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of Clock with a city and an alarm,
      read, in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.

## Outcome (2026-12-10, 1.560.0, ready for deploy)

Both Remove buttons take one class string, `REMOVE_BUTTON` in `src/components/removeButton.ts`: on hover and keyboard
focus with a mouse, as before; on a touch-only screen (`[@media(hover:none)_and_(pointer:coarse)]`, the form the
add-ons use, since the `touch:` variant is core's) at rest and `size-target` (44 px). The new
`tabs/removeOnTouch.test.tsx` failed without the touch classes, then passed; Clock took `vitest` as a dev dependency
for it, as Paint did, and knip ignores its `react-dom`.

Walked in a cloud session (backend and Vite on the host), with Tokyo and a 07:30 alarm made through the API: before,
both buttons were 19x19 at opacity 0 at every viewport; after, 44x44 at rest at 390x844 and 768x1024, and a tap
removed the city and the alarm at both, in Apricot dark, Apricot light and Classic dark; at 1280x800 with a mouse they
are 19x19 and hidden until hover, as before. Shots: `/tmp/claude-0/s/062583162090/scratchpad/shots/144/before/` and
`.../144/after/` (`clock__` and `alarms__<viewport>__<look>.png`). brief-board was not updated: it is not installed in
this session. Owner step: `node cli.ts imbatranim-os server` from vps-deploy.
