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

## Outcome (2026-12-26)

Built, 1.796.0. Words only: the code is as it was. Ready for deploy (`all`), though nothing on a screen changes; the pages
of the docs site come from the wiki.

- **The conventions page, rules 28 to 30,** name today's calls: `useSaveHotkey(onSave)`, and `useUnsavedGuard(isDirty, title,
  onSave?)`, which gives back a dialog the app has to render. Rule 30 only names the two. Read again against Notepad and the
  Code Editor, the three rules held more names that are gone, and those were put right in place: the calculator's own
  `useTopWindowKeydown.ts` (it is in the kit now), the Markdown editor's file, `fetchFileBytes` and `uploadFileBytes` (an
  app goes through `system.fs`), `useOpenIntent(windowId)` and `createOpenedFileStore()`. The page has 200 body lines, as
  before.
- **The protocol's row** for `toplevel_visible` says what the message means and then the cases. The empty line is gone. The
  table had a second cut that the brief doesn't name: the sentence on session ids stood in its middle, and every row under it
  showed as plain text. It stands below the table now. Rendered as GitHub's Markdown, the table went from 4 rows to all 22.
- **The guard's comment was left as it is.** Since this brief was filed, 3b20a66f had already taken the address out of it: it
  says that the desktop has a host of its own. "The estate's shared address" would be wrong today. The built page of the
  guard holds no address; the check is in the outcome of brief 256, whose docs build it is.

The full `npm run check` runs once for briefs 263, 261, 262, 255 and 256 together; its result is in the outcome of [brief
256](../todo/256-the-docs-path-check-sees-three-more-shapes.md).
