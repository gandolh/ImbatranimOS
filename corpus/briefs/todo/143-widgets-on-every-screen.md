# Brief 143: Widgets keep the type floor, find a free place, and can be removed by touch

**Depends on:** brief 142 (the type rise covers the widgets' kit text).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: the widget layer's placement and its remove button.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S7 (rank 12 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

The three widgets (Calendar's agenda, System Monitor's stats, the clock) set their text at 9 and 10 px at every width:
Today, CPU, RAM, "collecting…", the clock's date. On a phone the three pile up 28 px apart, over each other and the
icons. Remove shows only on hover (`apps/core/src/shared/components/desktop/WidgetLayer.tsx`); the desktop menu still
turns a widget off, so touch has a way.

Shot: `shots/phone-390-dark/widgets.png`.

## Decisions

None of them is open.

- **Type:** the widgets' text sits at the house floor, 11 px and 12 on a coarse pointer.
- **A free place:** a new widget goes to the first place on the desktop that overlaps no other widget
  (`widgetGeometry.ts`), searched from the top left; widgets already placed keep theirs.
- **Remove at rest on touch:** on a touch-only screen the remove button shows without hover and is 44 px.

## Files you OWN

- `apps/core/src/shared/components/desktop/WidgetLayer.tsx`, `widgetGeometry.ts`, `shared/store/widgetStore.ts`, the
  three widgets' components in `calendar`, `clock` and `system-monitor`, their tests.
- Corpus: [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- Where widgets live on a phone beyond the free place (the walk raised it; it is not a fix the owner asked).
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. Tests: a third widget added beside two lands where it overlaps neither; the remove button is visible on touch.
2. Build them.
3. Walk with all three widgets at 390x844, 768x1024 and 1280x800.

## Acceptance

- [ ] No widget text under the floor at any viewport; three added widgets do not overlap.
- [ ] A widget is removed by touch.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark with three widgets, read, in a
      scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.
