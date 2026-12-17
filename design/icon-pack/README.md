# The built-in apps' icon pack (brief 131)

The art folder for [brief 131](../../corpus/briefs/todo/131-an-icon-pack-for-the-built-in-apps.md): sprite-gen's
`pixel-draw` designs each app's icon as a study, and the shipped icons are SVGs redrawn from the chosen studies, in
`packages/ui/src/appIcons/`. Outside Prettier and the deploy mirror.

## Versions

- sprite-gen 4.3.0 (the owner's tools folder, `sprite-gen/.venv`), model `claude-opus-5-5`, on the owner's Claude login.
  The commands for both batches are in the brief, under "Owner steps first".

## What is here

- `sheets/today-<look>.png` (2026-12-04, step 1, the "before"): today's 17 lucide glyphs at every size the OS draws
  them (12, 13, 14, 15 and 16 px, 16 px focused in the primary, 20 px on the desktop's 40 px tile and 22 px on Start's
  52 px tile), in Apricot light and dark and Classic light and dark, at DPR 2. Drawn in the dev desktop with the
  theme's own tokens (`--k-on-surface`, `--color-primary`, the tile's surface and shadow), so they match the OS.
- `pixel-draw/<app>/`: the sprite-gen runs, one folder per app, as sprite-gen wrote them. The only change is
  `report.json`'s `out_dir`, which held the absolute checkout path and is now relative to this folder.

## Batch 1 (2026-12-17)

Run from the repo root with the brief's four commands, one after the other. Each run drew two candidates at 32 px and
let sprite-gen's vision pick choose; every run exited 0 with both candidates shippable or touch-up.

| App | Run | sprite-gen's pick | Taken |
|---|---|---|---|
| File Manager | 44 s | c1 | c1 |
| Terminal | 38 s | c2 | c2 |
| Notepad | 38 s | c1 | c1 |
| Logs | 38 s | c2 | c2 |

The batch took 2 min 38 s in all.

## The tokens

Every colour is a `--k-icon-*` token in each theme-and-mode block of `apps/core/src/index.css`, so the pack follows
the theme and the mode and never the accent. Per hue: the tile (`--k-icon-apricot`), the main shape on that tile
(`-on`), a second tone on it (`-mid`), the hue as a bright mark on a dark tile (`-pastel`) and the hue as a dark mark on
paper (`-deep`). Ink and paper are hues too, and keep their own colours in both modes: a screen stays dark and a page
stays light. Apricot light uses the brief's palette; Apricot dark puts each hue on a muted dark tile with a pale shape;
Classic fills the tiles with its own colours (apricot is Signal Orange, sky is Cobalt) and draws in white and greys.

## Changes made in the redraw

The pixel studies were drawn with no tile behind them, so each object changes its tones to sit on a tile of its own
hue. All four are on a 24-unit grid with a full-bleed tile (corner 6) and the drawing inside a 2-unit margin.

- **File Manager** (c1): on the apricot tile a pastel front would vanish, so the front takes the deep shade and the
  back with its tab a darker brown (light from the top left: the inside is in shadow). The sheet of paper keeps paper
  with two grey lines. A tile-coloured edge on the front's top keeps it apart from the sheet where both are light (the
  dark and Classic looks). The folder spans the grid to the 2-unit margin.
- **Terminal** (c2): the ink screen is the tile itself. The grey title band crosses its top with the three dots in
  rose, butter and sage. The chevron is one tone, the pastel apricot: the pixel one's deep lower arm read as a smudge
  at 16 px. The cursor bar is paper.
- **Notepad** (c1): the page is the tile itself, in paper. The cream band across the top is the binding strip, with
  five deep-sky rings on it (the pixel rings' pale lit side is gone: it blurred under 20 px), and three ink lines
  below, the last one short.
- **Logs** (c2): on the sky tile the scroll's body and rollers take the deep shade, with a lighter line along each
  roller. The rows are cut out in the tile's colour: three rows of a dot and a dash, where the pixel study had four,
  since three still part at 16 px.

## Where it stands

1. Today's sheet: done.
2. Batch 1 (File Manager, Terminal, Notepad, Logs): run and redrawn.
3. The study sheet and the owner's look approval, then batch 2 and the rest of the brief.
