---
version: 1
name: ImbatranimOS app icons
description: >
  The icon pack for the 17 built-in apps. Every icon is the same three layers: a tile in the app's hue, one object in
  paper or as a dark screen, and marks in one colour on that object. The hue and the object tell the apps apart; the
  construction, the tone and the strokes keep them one family.
status: approved by the owner on 2026-12-20, with the tiles at mid tones; in the kit and the OS since then (brief 131)
source: tools/pack.mjs (drawings and tokens), tools/audit.mjs (contrast), tools/sheet.mjs (sheets)
grid:
  canvas: 24
  tile: { x: 0, y: 0, size: 24, corner: { apricot: 6, classic: 0 } }
  margin: 3
keylines:
  circle: { cx: 12, cy: 12, r: 8 }
  square: { x: 5, y: 5, w: 14, h: 14 }
  portrait: { x: 6, y: 4, w: 12, h: 16 }
  landscape: { x: 4, y: 6, w: 16, h: 12 }
  screen: { x: 3, y: 5, w: 18, h: 14, corner: 2 }
strokes:
  figure-line: 2.5
  mark: 2
  text-line: 1.5
  min-gap: 1.5
  caps: round
  joins: round
corners:
  paper: 1.5
  screen: 2
contrast:
  tile-on-surface: 3
  figure-on-tile: 3
  mark-on-figure: 4.5
colors:
  apricot-light:
    paper: "#fffdf9"
    screen: "#1a120e"
    apricot: { tile: "#a14b23", deep: "#a14b23", pastel: "#f2a97e" }
    rose: { tile: "#b23656", deep: "#b23656", pastel: "#eea6b5" }
    butter: { tile: "#7f5f1a", deep: "#7f5f1a", pastel: "#f3d27a" }
    sage: { tile: "#4e6c48", deep: "#4e6c48", pastel: "#a9c9a4" }
    sky: { tile: "#376890", deep: "#376890", pastel: "#a7c7e7" }
    graphite: { tile: "#726156", deep: "#726156", pastel: "#f2a97e" }
  apricot-dark:
    paper: "#fffdf9"
    screen: "#1a120e"
    apricot: { tile: "#ca7049", deep: "#a14b23", pastel: "#f2a97e" }
    rose: { tile: "#dd5d79", deep: "#b23656", pastel: "#eea6b5" }
    butter: { tile: "#a48342", deep: "#7f5f1a", pastel: "#f3d27a" }
    sage: { tile: "#71906b", deep: "#4e6c48", pastel: "#a9c9a4" }
    sky: { tile: "#5b8db8", deep: "#376890", pastel: "#a7c7e7" }
    graphite: { tile: "#978579", deep: "#726156", pastel: "#f2a97e" }
  classic:
    paper: "#ffffff"
    screen: "#16161a"
    apricot: { tile: "#ca5500", deep: "#b13e00", pastel: "#f9812d" }
    rose: { tile: "#dc3c53", deep: "#c21e3f", pastel: "#ff7785" }
    butter: { tile: "#967500", deep: "#805f00", pastel: "#c19e30" }
    sage: { tile: "#208a4c", deep: "#007437", pastel: "#52b574" }
    sky: { tile: "#3373ec", deep: "#1d5dd4", pastel: "#60a4ff" }
    graphite: { tile: "#787980", deep: "#63646b", pastel: "#f9812d" }
---

# ImbatranimOS app icons

## Overview

The icons are the first thing a user sees of the OS: the desktop, Start, the taskbar and every title bar show them.
This file is the rule book for the pack of the 17 built-in apps (brief 131). Draw a new icon to it, and check a changed
one against it.

It was written on 2026-12-20, after the owner looked at the first four icons (batch 1, 2026-12-17) and found them "too
different from each other", leaking personality, and short of contrast against the background in places. The owner
liked Terminal "because it looks very intuitively", and liked the ideas behind File Manager and Notepad. The research
behind the rules is in [corpus/wiki/research-app-icons.md](../../corpus/wiki/research-app-icons.md).

The pack in one sentence: **a coloured tile, one object in paper or a dark screen, and marks in one colour on the
object.** Each app keeps its own hue and its own object, which was the owner's first ask on 2026-12-02, when the
one-colour lucide glyphs were hard to tell apart.

## Principles

1. **One construction for every icon.** Every icon is tile, figure and marks, in that order, with the same margin, the
   same strokes and the same corners. Batch 1 used four constructions: a tile that is the object (Terminal), an object
   that fills the tile (File Manager), an object inset on the tile (Notepad), and an object on a tile of its own pastel
   (Logs). That was most of what made the set look like four sets. KDE builds every colourful icon from the same layers,
   and Papirus puts a foreground with its own outline on a shaped base. Yaru's contributors copy an existing icon's
   base and parts instead of drawing new versions of them.
2. **Vary the content, not the treatment.** Apps differ in their object, its silhouette and the tile's hue. Nothing
   else differs. GNOME asks for a unique silhouette per app. Material's keylines give every icon the same optical size.
3. **One object per icon, and as little of it as will read.** One figure, at most three kinds of mark on it, no scene.
   Yaru's rule is "draw as little as you can get away with". The Windows 7 guide allows three objects at most and
   prefers two, and wants detail removed at 16 px. Susan Kare: "the fewer details, the more universal something is."
4. **The familiar metaphor wins.** A prompt on a screen, a folder, a page with rings, a gear, a globe, a clock face.
   NN/g's testing shows that icons which look like the thing do best, and an abstract icon works only when it is
   already a convention. Terminal reads at once because the prompt is the convention. The scroll batch 1 drew for Logs
   is not one, so Logs becomes rows on a screen.
5. **Same tone, different hue.** In a look, every tile has the same luminance, so no app shouts and the pack reads as
   one family. The six hues tell the apps apart. Google's 2020 Workspace icons failed the other way: every app got all
   four colours, and in one survey 63.7% of users found them hard to recognise.
6. **Contrast is part of the construction.** The tile clears 3:1 on every surface it sits on. The figure clears 3:1 on
   the tile. A mark sits on the figure, never straight on the tile, and clears 4.5:1 there. This follows WCAG 1.4.11
   (3:1 for the parts of a graphic needed to understand it), Microsoft's rule that an app icon must read on light and
   dark themes, and Papirus's bounds on base colours. Batch 1 failed where a pastel tile met a light surface (1.1 to
   1.8:1) and where a paper page met the pastel sage tile (1.79:1).
7. **Flat and seen from the front.** No gradients, no light source, no inner shadow, no perspective, no text or letters.
   The host draws any shadow outside the tile, as GNOME's shell does. This drops batch 1's "light from the top left",
   which showed only as a second shade on File Manager and Logs and blurred under 20 px.
8. **The small sizes decide.** Most of the time an icon is 16 px or smaller. At 12 to 16 px the tile's hue and the
   figure's silhouette must name the app on their own; marks help from 16 px and carry the meaning from 22 px. GNOME
   dropped per-size hinting in 2018 for shapes simple enough to survive scaling, and this pack does the same.

## The three layers

| Layer | What it is | Colour |
|---|---|---|
| Tile | The full 24-unit square, the icon's ground | The hue's `tile` |
| Figure | The one object: paper (a page, a face, a folder, a glyph) or a screen (live output) | `paper`, or `screen` |
| Marks | What makes the object this app's: lines, dots, hands, a prompt | On paper: the hue's `deep`. On a screen: the hue's `pastel` for the mark that names the app, `paper` for text |

Three apps show live output and draw a screen: **Terminal, System Monitor and Logs.** Every other app draws in paper.

A mark stays 1.5 units inside its figure's edge. The one exception is a **cut**: a line across the whole figure that
splits it into parts you recognise, such as the front of a folder, a calendar's header, a globe's equator or a
sticky note's folded corner.

A **hole** through the figure shows the tile (Paint's bite). It counts as part of the silhouette, not as a mark.

## Grid and keylines

The canvas is 24 by 24 units and the tile fills it. Figures stay inside a 3-unit margin, so the live area is 18 by 18
units. Each figure starts from one keyline, so that a circle, a square and a page look the same size:

| Keyline | Box | For |
|---|---|---|
| Circle | centre 12,12, radius 8 | round objects: gear, palette, scissors, play, clock, globe |
| Square | 14 by 14 at 5,5 | square objects: calendar, sticky note, keypad |
| Portrait | 12 by 16 at 6,4 | a page |
| Landscape | 16 by 12 at 4,6 | wide objects: folder, photo, code, two panes |
| Screen | 18 by 14 at 3,5, corner 2 | the three live-output apps |

The screen is the one figure that reaches the margin, because a dark shape on a mid tile needs the room to read as a
screen rather than a dark blot, and its content needs the width at 16 px. A figure may go 1 unit past its keyline for
optical balance: a play triangle sits right of centre, ring bumps stand above a page.

## Colours

Six hue families: Apricot's five accents (apricot, rose, butter, sage, sky) and a warm graphite for the system apps.
Each family has three values per look, and each look adds paper and screen. The values are in the frontmatter and in
`tools/pack.mjs`.

- **`tile`** is the hue at one luminance per look, set by moving OKLCH lightness only, so the hue and chroma stay the
  accent's own:
  - Apricot light, relative luminance 0.127: dark enough for 3:1 on the light surfaces, light enough for a screen to
    clear 3:1 on it;
  - Apricot dark, 0.245: light enough for 3:1 on the dark surfaces, dark enough for paper to clear 3:1 on it;
  - Classic, 0.19, one set for both modes, Classic's own saturated fills at an even tone.
- **`deep`** is the mark colour on paper. In Apricot light it is the tile itself (the accent's deep shade, as before),
  so a mark on paper reads as a cut through to the tile. Apricot dark uses the same deep shades. Classic darkens each
  tile to luminance 0.127.
- **`pastel`** is the mark colour on a screen: Apricot's pastels, and in Classic the tile lifted to luminance 0.36.
  Graphite has no pastel of its own and borrows apricot's, so Terminal's prompt stays the OS's warm colour.
- **`paper`** is the light mode's surface-bright, Apricot's warm white and Classic's white. **`screen`** is a
  near-black, warm in Apricot and Classic's own ink in Classic. Both stay the same in light and dark: a page stays
  light and a screen stays dark.

The pack follows the theme and the mode, never the accent the owner picks.

Measured by `tools/audit.mjs` against the token blocks in `apps/core/src/index.css` (2026-12-20):

| Look | Tile on surfaces, worst | Paper on tile | Screen on tile | Deep on paper | Pastel on screen | Tile on wallpaper, worst |
|---|---|---|---|---|---|---|
| Apricot light | 4.17 | 5.80 | 3.12 | 5.80 | 9.46 | 2.25, hill-3 |
| Apricot dark | 3.11 | 3.48 | 5.19 | 5.80 | 9.46 | 2.79, hill-1 |
| Classic light | 3.27 | 4.33 | 4.13 | 5.88 | 7.05 | no wallpaper |
| Classic dark | 3.22 | 4.33 | 4.13 | 5.88 | 7.05 | no wallpaper |

The surfaces are every `--k-surface*` but the inverse ones: Start, the taskbar, title bars, menus and lists. The
wallpaper column is the default Sunset hills wallpaper's sky bands and hills. It is reported, not held to 3:1, for two
reasons. Sunset hills runs from a pale sky to mid-tone hills, wider than any one tile colour can clear. And the desktop
already draws its own raised shadow (Apricot) or outline (Classic) around a tile. Every other wallpaper is a surface,
plain or with dots or lines in an outline colour, so the surfaces column covers it. Classic has no scene wallpaper.

Hue spacing, OKLCH hue angle between neighbours: at least 34° in Apricot and 28° in Classic, where Classic's rose and
apricot were 16° apart and were moved apart.

## Shapes and strokes

- **Tile corner:** 6 units in Apricot, square in Classic, as the theme's other tiles are.
- **Figure corners:** 1.5 units on paper shapes, 2 on the screen. Everything else is round: caps and joins.
- **Strokes**, in grid units:
  - 2.5 for a figure drawn as lines (scissors, code brackets), so it carries about the weight of a solid figure;
  - 2 for a mark that names the app: the prompt, clock hands, a graph line, plus and minus;
  - 1.5 for text lines, fold lines and cuts, and for a mark on a part smaller than 8 units (Calculator's operators,
    on keys 6.75 units wide).
- **Smallest part and smallest gap:** 1.5 units, 1 px at 16 px.
- **No text or letters,** no outline around the figure, no second shade of a colour.

## The 17 icons

| App | Hue | Keyline | Figure | Marks |
|---|---|---|---|---|
| Terminal | graphite | screen | a screen | a prompt chevron in pastel, a cursor bar in paper |
| Settings | graphite | circle | a gear with 8 teeth | its centre in deep |
| File Manager | apricot | landscape | a folder with its tab | the front's top edge, a cut |
| Paint | apricot | circle | a palette with a thumb bite | three paint dots |
| Snipping Tool | apricot | circle | open scissors | none |
| Calendar | rose | square | a page with two ring bumps | the header cut, a 3 by 2 grid of days |
| Image Viewer | rose | landscape | a photo | hills and a sun |
| Media Player | rose | circle | a rounded play triangle | none |
| Sticky Notes | butter | square | a note with its corner folded | the fold, two lines |
| Clock | butter | circle | a face | two hands |
| Calculator | butter | square | four keys, 2 by 2 | plus, minus, times, equals |
| Notepad | sage | portrait | a page | four binding holes, three lines |
| System Monitor | sage | screen | a screen | a pulse graph in pastel |
| Code Editor | sage | landscape | `</>` as lines | none |
| Browser | sky | circle | a globe | a meridian and the equator |
| Logs | sky | screen | a screen | three rows: a pastel dot and a paper line |
| Diff | sky | landscape | two panes side by side | minus on the left, plus on the right |

No two apps share both a hue and a silhouette. The ones that share a silhouette are told apart by the hue: the three
screens (graphite, sage, sky), and the two discs, Clock (butter) and Browser (sky).

## Sizes

| Size | Where | What must read |
|---|---|---|
| 12, 13 px | Settings' lists | the tile's hue and the figure's silhouette |
| 14 px | a title bar | the same |
| 15, 16 px | Appearance, the marketplace, Start's rows, the taskbar | silhouette, and the marks that name the app (prompt, hands, plus and minus) |
| 20 px (taskbar on a phone), 22 px | Start's pins | everything |
| 40 px and up | the desktop tile | everything |

## The host

How the OS draws the pack (`DesktopIcon`, `StartMenu`, the title bar and the taskbar):

- Draw the icon as the tile itself, at the tile's size, not a small icon on a host tile of another colour.
- Don't tint it: the taskbar, title bar and Start stop colouring the glyph.
- On the desktop, keep the raised shadow (Apricot) or the outline (Classic) around the tile. It is what separates a
  tile from a busy wallpaper.
- Show focus and selection outside the tile, in the accent: a ring, an underline or a container behind it.

## Checks

Run from the repo root.

- `node design/icon-pack/tools/audit.mjs` measures every contrast pair above in all four looks and exits 1 when a
  hard floor fails.
- `node design/icon-pack/tools/sheet.mjs <tag>` draws `sheets/pack-<tag>-<look>.png` (DPR 2) and
  `sheets/pack-<tag>-pixels-dpr1.png`. It uses the repo's Playwright and its browser; `--chromium=<path>` names
  another Chromium build.

Then look at the sheets for what the numbers can't show:

- the "silhouette only" rows: each app still has its own shape and hue at 16 px with its marks taken away;
- the pixel strip at DPR 1: no icon turns to mush at 12 or 16 px;
- the whole row at 48 px: no figure looks heavier or lighter than its neighbours, and none looks like a different set.

## Do and don't

- **Do** start a new icon from a keyline and an existing icon's parts.
- **Do** pick the most familiar object for the app, even if it's plain.
- **Do** draw the mark on the figure.
- **Don't** add a second figure, a badge, a scene or a mascot.
- **Don't** draw a mark straight on the tile. In Apricot light the deep shade is the tile colour, and the mark
  disappears.
- **Don't** give one icon its own extra colour, such as batch 1's three window dots on Terminal.
- **Don't** use window chrome, letters or numbers to name an app.
- **Don't** take a tile below 3:1 on a surface to make it prettier: deepen it or move the hue instead.

## Adding an icon

1. Pick the object: the one a user would draw if asked to draw the app.
2. Pick the hue family. Its existing members must have different silhouettes from the new one. A new hue needs new
   tokens in all four looks and a pass of `audit.mjs`.
3. Draw it in `tools/pack.mjs` from the nearest keyline, with paper or a screen as the figure and the marks on it.
4. Run `audit.mjs` and `sheet.mjs`, and check the sheet as above.
5. Record any rule you had to bend under Known gaps, with the reason.

## What changed from batch 1

- **Terminal** keeps its idea, a prompt and a cursor on a dark screen. The screen now sits on a graphite tile, like
  the other screens, and the three window dots in rose, butter and sage are gone.
- **File Manager** keeps the folder with its tab. The folder is paper on the apricot tile, and the front is a cut line.
  The sheet peeking out is gone: it needed a third tone.
- **Notepad** keeps the page with its binding and lines. The page is paper on a sage tile deep enough to clear 5.8:1
  in Apricot light (batch 1: 1.79), and the rings are holes inside the page.
- **Logs** changes object, from a scroll to rows on a screen, because rows of output are what a log viewer shows and a
  scroll is not a convention.
- **Every tile** is a mid tone of its hue instead of a pastel, so it clears 3:1 on every surface.

## Known gaps

- **Brief 131's 2026-12-02 answer said each tile is the app's pastel.** These rules keep "the tile takes the app's
  colour" but move the tile from the pastel to a mid tone, because a pastel tile can't reach 3:1 on a light surface.
  The owner approved the mid tones on 2026-12-20.
- **Butter reads as ochre or mustard** at this tone. Yellow can't stay bright at a luminance that clears 3:1 on light
  surfaces.
- **The wallpaper is not held to 3:1.** See Colours. A user's own wallpaper image can't be held to anything.
- **The tile's corner** is CSS on the svg, `border-radius: var(--k-icon-corner)` (25% in Apricot, 0 in Classic), not
  `rx` on the tile, because an attribute can't follow the theme. Checked in Chromium; Safari on an iPhone is the
  owner's check.
- **Marks are lost at 12 px** by design. The hue and the silhouette carry the icon there.
- **The token names changed.** Batch 1's `--k-icon-<hue>-on` and `-mid` are gone; `apps/core/src/index.css` holds
  `--k-icon-<hue>`, `-deep`, `-pastel`, `--k-icon-paper`, `--k-icon-screen` and `--k-icon-corner`, and graphite
  replaces ink as the neutral tile. `apps/core/src/contrast.test.ts` holds the floors above in all four looks.
- **The Linux apps and the catalog's apps** keep their own icons, as brief 131 says.
