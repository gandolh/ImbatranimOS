# Brief 255: Three pages say what the code does today

**Depends on:** none. Not beside 206, 209, 210, 211 or 212, which add rows to the same protocol page.

**Builder:** Sonnet: words only.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Three texts are behind the code. A builder who follows them writes a call that doesn't exist, or misses when a message
is sent. One comment also names an address that the published reference then prints.

- `corpus/wiki/ui-conventions.md`, rules 28, 29 and 30, show `useSaveHotkey(windowId, onSave)` and
  `useUnsavedGuard(windowId, dirty, name)` with two files that are gone. Today both are in
  `packages/ui/src/hooks/systemHooks.tsx`: `useSaveHotkey(onSave)` at `:9`, and `useUnsavedGuard(isDirty, title,
  onSave?)` at `:29`, which gives back a dialog that the app has to render.
- `apps/wayland-host/PROTOCOL.md:67` says `toplevel_visible` is sent for a minimised window or another workspace.
  Since brief 208 the tab also sends it for a window wholly behind others and for the look of the idle check. An empty
  line at `:62` also cuts that table in two, so the rows below it have no heading.
- The class comment in `apps/backend/src/modules/identity/identity.guard.ts:26` gives the address the estate is served
  from, and the generated reference prints class comments.

## Decisions

All settled. None is open.

- **The conventions page is edited in place.** It has 200 body lines, which is the lint's limit, so no line is added.
  Rule 30 names the two hooks without repeating their arguments.
- **The guard's comment says "the estate's shared address".** Nothing else in it changes, and no code does.
- **The protocol's row says what the message means, then the cases:** nobody can see the window, because it is
  minimised, on another workspace or wholly behind others; it is also sent to show such a window for a moment.

## Files you OWN

- `corpus/wiki/ui-conventions.md`, `apps/wayland-host/PROTOCOL.md`
- `apps/backend/src/modules/identity/identity.guard.ts` (the comment only)

## Files you must NOT touch

- `packages/ui/`, the rest of the guard

## What to do

1. Open the two hooks and write the rules from them.
2. Edit the other two.
3. Read the whole of rules 28 to 30 again against one app that uses both hooks, such as Notepad.

## Acceptance

- The corpus lint passes and the conventions page still has at most 200 body lines.
- The built reference page of the guard has no address in it.
- The protocol's table shows as one table on a Markdown preview.
- `npm run check` exits 0.
