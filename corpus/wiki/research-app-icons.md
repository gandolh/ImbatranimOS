---
summary: How the Unix desktops, the big platforms and working icon designers keep an app icon set one family while each app stays easy to tell apart, researched 2026-12-20 after the owner found brief 131's first four icons too different from each other and short of contrast in places. The rules it led to are in design/icon-pack/DESIGN.md.
updated: 2026-12-20
---

# App icon sets: one family, each app distinct (2026-12-20)

Asked by the owner on 2026-12-20, after seeing brief 131's first four icons: "too different from each other and they
leak personality", with Terminal liked "because it looks very intuitively" and File Manager's and Notepad's ideas liked
but short of contrast against the background in places. The question: what makes a set of app icons read as one family
while every app stays recognisable, at 12 to 48 px, in light and dark? The rules drawn from it are in
[design/icon-pack/DESIGN.md](../../design/icon-pack/DESIGN.md).

## How this was read

This session's network reaches GitHub but not gnome.org, kde.org, material.io, learn.microsoft.com or w3.org, so:

- **Read in full** (from their GitHub sources): Papirus's design notes, Yaru's contributor wiki and one of its icon
  issues, Microsoft's Windows 7 UX guide on icons, and WCAG 2.1's Understanding page for non-text contrast.
- **Read through search summaries** (the search tool quotes the pages): the GNOME HIG on app icons, Tango, KDE's
  colorful-icon HIG, elementary's HIG, Haiku's icon guidelines, Material's product icon keylines, Apple's HIG on app
  icons, Microsoft's app icon design for Windows 11, NN/g on icon usability, interviews with Susan Kare, and the press
  on Google's 2020 Workspace icons.

The search-summary items should be checked against the pages before anything rests on a single phrase from them.

## What the sources agree on

**One construction for the whole set.**

- KDE: application icons "should be distinct from one another, all icons should be unified with the same design
  style."
- Every colorful KDE icon is built from the same four layers: foreground, foreground shadow, base, base shadow.
- Papirus: "Most Papirus icons have a shaped base or background", and foreground elements "need their own distinctive
  outline within the base shape".
- Yaru's "golden rule" is "to draw as little as you can get away with". Contributors copy an existing icon's baseplate
  and elements, not redraw "slightly different versions of the same objects" (yaru issue 1951).
- The Windows 7 guide asks for icons that "work well together in many contexts and themes".

**Vary the content, not the treatment.** Each app is told apart by its metaphor, its silhouette and its colour. The
stroke, corners, light, layers and palette stay the same for all.

- GNOME: "each application icon should have a unique silhouette to aid recognition", with moderate aspect ratios.
- Material: keyline shapes (circle, square, portrait and landscape rectangles) give every icon the same optical size
  and placement.
- Dribbble's and Lucide's guides say the same in small: one stroke width, one corner radius, one join style across a
  set.

**One idea per icon, little detail.**

- Apple: "find a concept or element that captures the essence of your app … make it the focus point of the icon, and
  express it in a simple, unique way."
- The Windows 7 guide: "no more than three objects in an icon (two is preferred)"; at 16 px, remove objects or
  simplify; "attributes and colors should be exaggerated … to emphasize the key forms."
- Susan Kare: "the fewer details, the more universal something is."
- GNOME discourages mascots and characters and asks for "a simple, recognizable metaphor".

**Familiar metaphors beat clever ones.** NN/g separates recognising the shape from understanding the meaning.
Resemblance icons (they look like the thing) usually do best, and an arbitrary icon works only when it is already a
convention. That is why the terminal prompt reads at once and a scroll for logs does not.

**Contrast against the background is part of the design.**

- WCAG 1.4.11 asks 3:1 for graphical objects needed to understand the content. "For simple graphics such as
  single-color icons the entire image is a graphical object."
- Microsoft asks that at least half of an app icon pass 3:1 against both the light and the dark theme.
- Papirus bounds every base colour between `#e4e4e4` and `#4f4f4f`: lighter bases "disappear into white backgrounds",
  darker ones are "difficult to make out against a black background".
- Papirus puts pure white foregrounds on vibrant bases and checks base against foreground with a WCAG checker.
- The Windows 7 guide: "test sizes on different background colors."

**Light and depth are one convention for the set.**

- Tango, Haiku and Windows 7 light from the top left.
- GNOME lights from straight above and keeps shadows inside the silhouette, since the shell draws the outer ones.
- Windows 7 draws 16 px icons straight-on even when the large size is in perspective.
- Flat sets keep depth to one layer step: Papirus layers dark to light, and Fluent's layers are "flat and perpendicular
  to the viewing angle".

**Small sizes.** GNOME's 2018 style dropped per-size hinting: geometric shapes simple enough to survive scaling replace
seven hand-drawn sizes. Papirus still pixel-aligns each size. Both remove detail at 16 px.

## The other way to fail: too alike

Google's 2020 Workspace icons gave every app the same four colours. Critics said they "don't really have colors,
since they all have all the colors, which makes them harder to tell apart at a glance". In one survey, 63.7% found the
new icons hard to recognise. By 2026 Google had dropped the four-colour rule for nearly every app.

This is brief 131's starting point: on 2026-12-02 the owner found the one-colour lucide glyphs hard to tell apart. A
family needs one construction and one tone, and still a hue and a shape of its own per app.

## What it means for the pack

1. **One structure.** Tile, then one figure (paper, or an ink screen for the apps that show live output), then details
   in one colour. Brief 131's first four mixed four structures: a tile that is the object, an object filling the tile,
   an object inset on the tile, and an object on a tile of its own pastel.
2. **One tone for every tile** in a look, so no app shouts. The hue tells the apps apart, the tone keeps them a family.
3. **Contrast by construction.**
   - The tile clears 3:1 on every surface it sits on.
   - The figure clears 3:1 on the tile.
   - Details sit on the figure, never straight on the tile, so their contrast doesn't depend on the tile.
   - The first four broke this where a pastel tile met a light surface, and where a paper page met a pastel tile.
4. **Recognised metaphors, one per app**: the prompt, the folder, the page with rings, the gear, the globe.

## Sources

- [Papirus design notes](https://github.com/PapirusDevelopmentTeam/papirus-icon-theme/blob/master/tools/work/DESIGN.md)
  (read in full)
- [Yaru wiki, help for creating icons](https://github.com/ubuntu/yaru/wiki/%234-Help-for-creating-yaru-icons) and
  [workflow and guidelines](https://github.com/ubuntu/yaru/wiki/%233-Yaru-theme-suite-workflow-and-guidelines), and
  [yaru issue 1951](https://github.com/ubuntu/yaru/issues/1951) (read in full)
- [Windows 7 UX guide, icons](https://github.com/MicrosoftDocs/win32/blob/docs/desktop-src/uxguide/vis-icons.md)
  (read in full)
- [WCAG 2.1, Understanding non-text contrast](https://github.com/w3c/wcag/blob/main/understanding/21/non-text-contrast.html)
  (read in full)
- [GNOME HIG, app icons](https://developer.gnome.org/hig/guidelines/app-icons.html),
  [GNOME's new app icons drop pixel-precision and hinting](https://blog.elementary.io/gnomes-new-app-icons-drop-pixel-precision-and-hinting/)
- [Tango, via the Fedora Echo guidelines and the GNOME HIG](https://fedoraproject.org/wiki/Artwork/EchoIconGuidelines)
- [KDE HIG, colorful icons](https://develop.kde.org/hig/icons/colorful) and
  [application icons](https://develop.kde.org/hig/icons/colorful/application)
- [elementary HIG, iconography](https://docs.elementary.io/hig/reference/iconography)
- [Haiku icon guidelines](https://www.haiku-os.org/development/icon-guidelines)
- [Material product icons](https://m2.material.io/design/iconography)
- [Apple HIG, app icons](https://developer.apple.com/design/human-interface-guidelines/app-icons)
- [Microsoft, app icon design](https://learn.microsoft.com/windows/apps/design/iconography/app-icon-design)
- [NN/g, icon usability](https://www.nngroup.com/articles/icon-usability/) and
  [classifying icons](https://www.nngroup.com/articles/classifying-icons/)
- [Susan Kare, Smithsonian interview](https://www.smithsonianmag.com/innovation/how-susan-kare-designed-user-friendly-icons-for-first-macintosh-180973286/)
- [TechCrunch, "Google's new logos are bad"](https://techcrunch.com/2020/10/06/googles-new-logos-are-bad/) and
  [Creative Bloq on the Workspace icons](https://www.creativebloq.com/news/google-logos)
- [Dribbble, what makes a great icon set](https://dribbble.com/stories/2025/03/24/what-makes-a-great-icon-set),
  [Lucide design principles](https://lucide.dev/contribute/icons/design-principles)
