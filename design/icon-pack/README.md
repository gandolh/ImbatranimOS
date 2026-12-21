# The built-in apps' icon pack (brief 131)

The art folder for [brief 131](../../corpus/briefs/done/131-an-icon-pack-for-the-built-in-apps.md): sprite-gen's
`pixel-draw` designs each app's icon as a study, and the shipped icons are SVGs redrawn from the chosen studies, in
`packages/ui/src/appIcons/`. Outside Prettier and the deploy mirror.

Since 2026-12-20 the pack is drawn to [DESIGN.md](DESIGN.md), the rules every icon follows, after the owner found batch
1's four too different from each other. The 17 drawings and their tokens are in `tools/pack.mjs`, and the kit's
components are ported from it; the sections below on batch 1 are its history.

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
- `sheets/study-batch-1.png` (2026-12-17, step 3) at DPR 2, and `study-batch-1-dpr1.png`, the same sheet at DPR 1:
  sprite-gen's four picks at 1x and 4x, then in each of the four looks today's glyph (16 px, and 20 px on today's
  desktop tile) beside the SVG at 12, 13, 14, 15 and 16 px, at 20 px on the desktop's 40 px tile over the default
  wallpaper, at 22 px on Start's 52 px tile and at 48 px to show the drawing. The last row in each look is the other way
  for Notepad, the page as the tile itself in paper, drawn only for the sheet. Drawn by a scratch page in the dev
  desktop that imports the desktop's stylesheet and the kit's icons, so every colour is the theme's own token.
- `sheets/desktop-batch-1-1280x800-apricot-light.png` (DPR 1) and `desktop-batch-1-390x844-apricot-dark.png` (a phone
  at DPR 2.625): the dev desktop with the four in place on their own tiles, among today's glyphs. The files on it are
  the dev container's made-up test files.

- `tools/` (2026-12-20): `pack.mjs` holds the 17 drawings and the tokens of the four looks, `audit.mjs` measures
  DESIGN.md's contrast floors against `apps/core/src/index.css` and exits 1 on a failure, and `sheet.mjs` draws the
  sheets with the repo's Playwright. `grounds.mjs` reads the surfaces and the wallpaper colours from `index.css`.
  How to run them is in DESIGN.md, under Checks.
- `sheets/pack-v2-<look>.png` (2026-12-20, DPR 2): the 17 drawn to DESIGN.md at 12, 14, 16 and 22 px on the surfaces
  that size sits on, at 40 px on the desktop's ground with its shadow or outline (in Apricot, on the wallpaper's sky
  and on its darkest hill), at 48 px, and as silhouettes only at 16 and 40 px. `pack-v2-pixels-dpr1.png`: all 17 at 16
  and 12 px in the four looks at DPR 1. Drawn by `tools/sheet.mjs`.
- `sheets/after-<screen>-<size>-<look>.png` (2026-12-20, step 7, the "after"): the dev desktop with all 17 in place,
  each showing the taskbar. The desktop at 1280x800 in Apricot light and Classic dark and at 390x844 in Apricot dark,
  and Start open at 1280x800 in Apricot light and 390x844 in Apricot dark. 1280x800 is at DPR 1 and 390x844 at DPR
  2.625. The launchers are made up and the API is mocked.
- `sheets/compare-batch-1-v2.png` (2026-12-20, DPR 2): batch 1's four from the kit beside the same four drawn to
  DESIGN.md, at 96, 40 (on the desktop ground) and 16 px (on the taskbar's surface), in the four looks. Drawn by a
  scratch page that reads the kit's components and `tools/pack.mjs`.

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

## The tokens (batch 1)

DESIGN.md replaced these on 2026-12-20: `index.css` now holds `--k-icon-<hue>`, `-deep`, `-pastel`,
`--k-icon-paper`, `--k-icon-screen` and `--k-icon-corner`. As built for batch 1: every colour is a `--k-icon-*` token in each theme-and-mode block of `apps/core/src/index.css`, so the pack follows
the theme and the mode and never the accent. Per hue, as far as batch 1 needs it: the tile (`--k-icon-apricot`), the
main shape on that tile (`-on`), a second tone on it (`-mid`), the hue as a bright mark on a dark tile (`-pastel`) and
the hue as a dark mark on paper (`-deep`). Batch 1 paints with apricot, sky, sage, ink and paper, and with rose, butter
and sage as pastels. Ink and paper are hues too, and keep their own colours in both modes: a screen stays dark and a
page stays light. Apricot light uses the brief's palette; Apricot dark puts each hue on a muted dark tile with a pale
shape; Classic fills the tiles with its own colours (apricot is Signal Orange, sky is Cobalt, sage is Emerald) and
draws in white and greys.

## Changes made in batch 1's redraw

The pixel studies were drawn with no tile behind them, so each object changes its tones to sit on a tile of its own
hue. All four are on a 24-unit grid with a full-bleed tile (corner 6) and the drawing inside a 2-unit margin.

- **File Manager** (c1): on the apricot tile a pastel front would vanish, so the front takes the deep shade and the
  back with its tab a darker brown (light from the top left: the inside is in shadow). The sheet of paper keeps paper
  with two grey lines. A tile-coloured edge on the front's top keeps it apart from the sheet where both are light (the
  dark and Classic looks). The folder spans the grid to the 2-unit margin.
- **Terminal** (c2): the ink screen is the tile itself, with the three window dots in rose, butter and sage at its
  top left. The pixel study's grey title band is gone: running to the tile's edge, it left two grey caps on the
  rounded desktop tile. The chevron is one tone, the pastel apricot: the pixel one's deep lower arm read as a smudge
  at 16 px. The cursor bar is pale.
- **Notepad** (c1): a paper page inset on a **sage** tile, with four deep-sage rings crossing its top edge (the pixel
  study has five, and their pale lit side is gone: it blurred under 20 px) and three ink lines, the last one short.
  The brief's prompt draws a cream page with a sky binding, so the tile would be paper or sky. Paper is under 1.5:1
  on every light ground, and on sky Notepad read too close to Logs in Apricot dark and both Classic looks at 12 to
  16 px, where both are a pale shape on a blue tile; sage is the swap. The cream binding strip is gone too:
  drawn to the tile's edge, it left the same caps as Terminal's band.
- **Logs** (c2): on the sky tile the scroll's body and rollers take the deep shade, with a lighter line along each
  roller. The rows are cut out in the tile's colour: three rows of a dot and a dash, where the pixel study had four,
  since three still part at 16 px.

## Measured (batch 1)

The main shape on its tile is at 3:1 or more in every look but one: File Manager's front 3.05 (Apricot light) to 7.96
(Apricot dark), Terminal's chevron 3.33 (Classic dark) to 7.63, Logs' scroll 3.37 to 7.41. Notepad's page on the sage
tile is 8.35 (Apricot dark), 5.41 (Classic light) and 4.83 (Classic dark), but **1.79 in Apricot light**, where both are
pale; what carries it there is the ink lines on the page (11.80 to 18.04 across the looks) and the deep-sage rings
(3.25 on the tile, 5.80 on the page).

A tile against the ground behind it, as the brief's step 5 test will measure it, is short of 1.5:1 in places. The
grounds below are the default wallpaper's three sky stops (top, middle, bottom), the Plain wallpaper and the Soft dots
wallpaper's surface; Classic's is its surface, under the Dots wallpaper.

| Look | Tile | Sky top | Sky middle | Sky bottom | Plain | Soft dots |
|---|---|---|---|---|---|---|
| Apricot light | apricot `#f2a97e` | 1.66 | 1.43 | 1.20 | 1.53 | 1.78 |
| Apricot light | sky `#a7c7e7` | 1.49 | 1.28 | 1.08 | 1.37 | 1.60 |
| Apricot light | sage `#a9c9a4` | 1.54 | 1.33 | 1.11 | 1.42 | 1.65 |
| Apricot light | paper `#fffdf9` (the other way only) | 1.16 | 1.35 | 1.60 | 1.26 | 1.08 |
| Apricot light | ink `#33241b` | 12.65 | 10.90 | 9.16 | 11.64 | 13.56 |
| Apricot dark | apricot `#5e3725` | 1.61 | 1.37 | 1.15 | 1.24 | 1.75 |
| Apricot dark | sky `#2c4866` | 1.75 | 1.49 | 1.25 | 1.35 | 1.90 |
| Apricot dark | sage `#2f4430` | 1.56 | 1.33 | 1.12 | 1.21 | 1.70 |
| Apricot dark | ink `#4e3f35` | 1.64 | 1.40 | 1.17 | 1.27 | 1.78 |
| Apricot dark | paper `#efe3d6` (the other way only) | 13.06 | 11.12 | 9.35 | 10.09 | 14.17 |

Classic: Signal Orange 4.15 (light) and 4.21 (dark), Cobalt 5.16 and 3.39, Emerald 4.87 and 3.59, ink 16.24 and 1.72,
paper 1.11 (light, white on the light surface) and 17.32.

The brief's Apricot light pastels can't reach 1.5:1 on the lower half of the default sky, and butter (batch 2) tops out
at 1.34 on every ground. The dark tiles were picked to clear the sky's top and the surface: the sky, sage and ink tiles
are lighter than the accent picker's dark shades. The paper tile is under 1.5:1 on every light ground but the sky's
bottom, which is why Notepad's page sits on a tile of its own. Which ground the step 5 test measures, or whether the
light tiles deepen, is the owner's call at the look stop.

## Where it stands

1. Today's sheet: done.
2. Batch 1 (File Manager, Terminal, Notepad, Logs): run and redrawn.
3. The study sheet and the desktop shots: done. The owner's answer of 2026-12-20 asked for one family and more
   contrast.
4. DESIGN.md, and all 17 drawn to it with their sheets (2026-12-20): approved by the owner the same day. Batch 2's
   sprite-gen runs were not made, since the 13 were already drawn.
5. Wired in (2026-12-20): the 17 are in the kit (`packages/ui/src/appIcons/`), every manifest names its own, the
   tokens are in `index.css`, the desktop and Start draw each as its own tile, and `contrast.test.ts` holds
   DESIGN.md's floors. The after shots are in `sheets/`. The brief is closed; its outcome lists the bytes and the hue
   swaps.
