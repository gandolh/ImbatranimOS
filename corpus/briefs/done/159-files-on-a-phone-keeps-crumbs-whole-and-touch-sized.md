# Brief 159: Files on a phone: whole crumbs, 44 px crumbs and search, and the open folder in the Places sheet

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: three narrow fixes in the file manager, with a browser spec.

Filed 2026-12-11 from the "Files on a phone" item of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md).

## Context

1. **The crumbs and the search field are under 44 px on touch.** `Breadcrumb.tsx` crumbs are `py-0.5` buttons (23 px
   tall at 360 px) and `SearchBox.tsx`'s field and its "search inside files" toggle (22 px) have no touch size.
2. **At 360 px the crumbs truncate to a stub.** The crumb row is `overflow-hidden` with `truncate` buttons, and the
   search box beside it is 176 px wide, so the three-level path "Home > zz… > Quarterly…" shows as "H > z… > Qua…" and
   the current folder is not readable.
3. **The Places sheet does not show the open folder.** `FolderTree.tsx` expands the open path, but the sheet opens at
   the top; a folder low in a long list is below the fold. Measured on 1.582 (360x800 and 390x844, Apricot dark).

## Decisions

All settled, none open. The controller's calls (2026-12-11):

- 1: on touch-only screens the crumbs and the search field (and its toggle, which sits in the same row) reach the 44 px
  touch floor, through the file manager's own `useMedia(TOUCH_ONLY)` (`hooks/useMedia.ts`); no new copy of the query.
  Mouse sizes stay as today.
- 2: crumbs never truncate. The crumb row scrolls sideways (scrollbar hidden; touch scrolling and the wheel both move
  it) with every name whole, and after each navigation it is scrolled to its end so the current folder shows, as
  Android's Files does. This applies at every width (invisible when the crumbs fit). No collapse menu.
- 3: when the Places sheet opens, the open folder's row is scrolled into view with `scrollIntoView({ block: "nearest" })`
  (instant, so reduced motion needs no extra case).
- Tests that fail on today's code: `apps/core/e2e/files.spec.ts` at 360x800 (crumbs whole and the last one visible;
  measured heights; the open row inside the sheet's scroller).

## Steps

1. Write the spec, see it fail, then change `Breadcrumb.tsx`, `SearchBox.tsx`, `FolderTree.tsx`.
2. Walk 360x800 and 390x844 Apricot dark before and after (a folder three levels deep, and the Places sheet with a
   folder low in the list), plus one 1280x800 after shot of the desktop toolbar.

## Files you OWN

- `apps/add-ons/file-manager/src/components/Breadcrumb.tsx`, `SearchBox.tsx`, `FolderTree.tsx`.
- `apps/core/e2e/files.spec.ts`.
- Corpus: the todo above, [log.md](../../log.md).

## Acceptance

- [ ] On a phone every crumb's text is whole and the last crumb is inside the row; crumbs, the search field and its
      toggle are at least 44 px tall.
- [ ] The Places sheet opens with the open folder's row inside the list's visible area.
- [ ] The desktop toolbar at 1280x800 is unchanged.
- [ ] The new e2e fails before and passes after.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- imbatranim-apps must be pushed to afd1bcc first (main pins it), the `kit:sync` from brief 157 (d14d7f5e) done if not
  yet, then `node cli.ts imbatranim-os server` from vps-deploy. This brief changes no kit code.

## Outcome (2026-12-11, 1.585.0, ready for deploy)

The crumb row is an `overflow-x-auto` strip with no scrollbar, names `whitespace-nowrap`, a wheel handler that maps
vertical wheel to sideways, and a layout effect that scrolls it to its end after each path change. On touch-only
screens (the file manager's `useMedia(TOUCH_ONLY)`) crumbs are `min-h-target`, the search input is `min-h-target` and
its toggle `size-target`. `FolderTree`'s active row scrolls into view (`block: "nearest"`, instant) when it mounts in
the roomy tree. `e2e/files.spec.ts` (phone-360) failed 3 of 3 on the old code (crumb "Home" cut, 23 px crumbs, open row
outside the list) and passes. Walks 360x800 and 390x844 Apricot dark before/after, and the 1280x800 toolbar after (no
hover:none there, so unchanged); I looked at them. At 360 px the first crumb of a long path sits off to the left,
scrolled away, with the current folder shown whole. Shots: `os-briefs-2026-12-08/files-phone/shots/{before,after}/`.
Owner steps: push imbatranim-apps to afd1bcc; `kit:sync` to d14d7f5e (brief 157) if not done; then
`node cli.ts imbatranim-os server` from vps-deploy. No kit code changed.
