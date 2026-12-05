# The built-in apps' icon pack (brief 131)

The art folder for [brief 131](../../corpus/briefs/todo/131-an-icon-pack-for-the-built-in-apps.md): sprite-gen's
`pixel-draw` designs each app's icon as a study, and the shipped icons are SVGs redrawn from the chosen studies, in
`packages/ui/src/appIcons/`. Outside Prettier and the deploy mirror.

## Versions

- sprite-gen 4.3.0 (the owner's tools folder, `sprite-gen/.venv`). The commands for both batches are in the brief,
  under "Owner steps first".

## What is here

- `sheets/today-<look>.png` (2026-12-04, step 1, the "before"): today's 17 lucide glyphs at every size the OS draws
  them (12, 13, 14, 15 and 16 px, 16 px focused in the primary, 20 px on the desktop's 40 px tile and 22 px on Start's
  52 px tile), in Apricot light and dark and Classic light and dark, at DPR 2. Drawn in the dev desktop with the
  theme's own tokens (`--k-on-surface`, `--color-primary`, the tile's surface and shadow), so they match the OS.
- `pixel-draw/<app>/`: the owner's runs, one folder per app, once batch 1 has run. `report.json`'s `out_dir` is made
  relative before it is committed.

## Where it stands

1. Today's sheet: done.
2. Batch 1 (File Manager, Terminal, Notepad, Logs): waiting on the owner's run.
3. The study sheet and the owner's look approval, then batch 2 and the rest of the brief.

## Changes made in the redraw

None yet. Each icon's line here will name the candidate it came from and what the SVG changed.
