# Brief 153: The add-ons' text reaches 11 px

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: a density change across 35 add-on files, judged on rendered screens.

Filed 2026-12-05 from owner call 8 in [ai-tells.md](../../wiki/ai-tells.md), which the owner approved with its
recommendation as part of [the unslop pass](../done/152-unslop-the-ui-text-and-look.md): leave the add-ons' small text
to a brief that runs them in the dev container.

## Context

The board set an 11 px floor for the shell's text (`text-label`). The add-ons use `text-micro` and `text-tiny` (9 and
10 px) on 72 lines in 35 files. Raising them changes every add-on's density, so each screen has to be looked at.

## Decisions

All settled.

- **The floor is 11 px everywhere:** `text-micro` and `text-tiny` give way to `text-label` in the add-ons, unless a
  rendered screen shows a row that no longer fits; such a row is fixed by its layout, not by keeping the small size.
- **The two tokens stay defined** while any marketplace app may still use them; a later brief can drop them.

## Files you OWN

- The add-on files that use `text-micro` or `text-tiny` (`grep -rn "text-micro\|text-tiny" apps/add-ons`), and their
  tests.
- Corpus: [ai-tells.md](../../wiki/ai-tells.md), [ui-conventions.md](../../wiki/ui-conventions.md),
  [log.md](../../log.md).

## Files you must NOT touch

- `vendor/house-style/`, the shell (`apps/core`), the kit (`packages/ui`), the theme tokens.

## Steps

1. Screenshot every add-on that uses the small sizes in the dev container, in each look, at 1280×800 and on a phone.
2. Move the sizes, then screenshot the same screens and compare.
3. Fix each row that no longer fits by its layout.

## Acceptance

- [ ] No add-on uses `text-micro` or `text-tiny`.
- [ ] Before and after screenshots of each changed add-on show nothing clipped or wrapped badly.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Outcome (2026-12-10, 1.572.0, ready for deploy)

`text-micro` and `text-tiny` became `text-label` on 63 lines in 30 files across 12 add-ons (Calculator, Calendar,
Clock, File Manager, Media Player, Notepad, Paint, Snipping Tool, Sticky Notes, System Log, System Monitor; the
brief's count of 72 in 35 was taken before the widgets and System Monitor's sparkline moved in brief 143). `grep -rn
"text-micro\|text-tiny" apps/add-ons` now finds nothing; the tokens stay defined in the kit for marketplace apps. On a
desktop the add-ons' smallest text went from 9 or 10 px to 11 in every screen walked; a touch screen already drew all
four sizes at 12 (`index.css`), so there the change is only `text-label`'s 16 px line height.

Two rows were fixed by their layout rather than by keeping the small size. The media player's time labels were `w-9`
(29.25 px) and "12:34" is 30.2 px at 11 px (27.5 at 10), so they take `min-w-9`; an hour-long "1:02:03" (36 px at 10)
already overflowed before. Clock's tab badge (a running timer's count) was `h-3.5` (11.4 px) with `leading-none`, and
on touch its 12 px digit already overflowed it by 2 px, so it takes `min-h-3.5` and grows with its digit.

Walked in a cloud session (backend and Vite on the host) with seeded data (six calendar events today, one all day; a
Markdown note with headings and an external image; a running timer), every screen that held the small sizes, at
1280x800 in Apricot light and 390x844 in Apricot dark, after also in Classic dark at 1280: Notepad (start, editor with
the root badge and status bar, find bar, outline and preview with the blocked image chip), System Monitor (overview,
processes), Snipping Tool, Clock (clock, alarms with the weekday buttons, timer, the tab badge), System Log, Paint,
Calculator (Basic with the rounded line and the tape, Sci, Conv), Media Player, Calendar (month with "+3 more", week
with the all-day row, agenda) and Sticky Notes. A detector listed every text box whose content overflows it, before
and after: no new entry at 1280; at 390 the week view's day numbers (`text-control` in an `h-5` box, which this brief
did not change) overflow by 2 px. Read side by side, nothing is clipped or wrapped badly: rows gain about a pixel (a
month row's event chips, the status bars), and Calendar's 48 px week gutter holds "ALL DAY" at 11 px with 3 px to
spare. Not walked: File Manager's Open With dialog and Calendar's recurrence fields (both short labels in wide rows),
and the media player's transport, which shows only with a file open (measured instead). One reading to know about: on
touch the walk's minimum read 11 px in two of Notepad's states, where a direct probe of the same element reads 12; it
came from the walk, not the page. Shots: `/tmp/claude-0/s/062583162090/scratchpad/shots/153/before/` and
`.../153/after/` (`<screen>__<viewport>__<look>.png`), with side-by-side sheets `.../153/sheet-a.png` to `sheet-d.png`.
brief-board was not updated: it is not installed in this session. Owner step: `node cli.ts imbatranim-os server` from
vps-deploy.
