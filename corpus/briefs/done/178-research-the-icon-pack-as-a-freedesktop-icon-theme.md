# Brief 178: Research the icon pack as a freedesktop icon theme, and community themes in its place

**Depends on:** [brief 131](../done/131-an-icon-pack-for-the-built-in-apps.md) for the pack's drawings and its
[DESIGN.md](../../../design/icon-pack/DESIGN.md), which this research packages. **Runs after:** 131.

**Builder:** Opus: research across two specs, several themes and three parts of the OS, ending in a recommendation
the owner can accept or turn down.

**Before you start:** run `brief-board guide`, then read [research-app-icons.md](../../wiki/research-app-icons.md).

Filed 2026-12-20 at the owner's request. Research only: nothing is built.

## Context

The owner, 2026-12-20: "Could you also write a brief for researching how to make existing linux community icon-packs
compatible", and then: "in the research brief, our icon pack should have same format as unix style".

What the OS does today:

- **The built-in apps' icons are React components in the kit,** `packages/ui/src/appIcons/`, painted with `--k-icon-*`
  tokens from each theme-and-mode block of `apps/core/src/index.css`. Their drawings and tokens come from
  `design/icon-pack/tools/pack.mjs`. One drawing recolours with the theme and the mode.
- **A Linux app's icon** comes from its desktop entry's `Icon=` key. `LinuxAppsService.iconFile`
  (`apps/backend/src/modules/linux-apps/linux-apps.service.ts`) looks the name up only in the profile's `hicolor`
  theme, largest size first, then in `share/pixmaps`, and serves only files inside the Nix store. It doesn't follow an
  icon theme or its `Inherits=`.
- **Inside a Linux app's window,** GTK and Qt draw their own toolbar and file icons. The OS's settings portal serves only
  `org.freedesktop.appearance` (`color-scheme` and `accent-color`), so no icon theme is set for them.
- **The catalog's apps** (imbatranim-apps) name lucide icons in their descriptors (`"icon": "list-todo"`).
- **Files' folder and file-type icons** are lucide glyphs in the OS.

Linux desktops share one format for all of this: the freedesktop Icon Theme Specification (a theme folder with an
`index.theme`, sized and scalable directories, contexts such as `apps`, `places` and `mimetypes`, and `Inherits=` down
to `hicolor`) and the Icon Naming Specification (standard names such as `utilities-terminal`). Community themes
(Papirus, Adwaita, Breeze, Yaru, Tela and others) are all in that format, and nixpkgs packages most of them.

## Decisions

Settled by the owner on 2026-12-20:

- **Our pack takes the same format as a Unix icon theme.** The OS's own icons become a freedesktop icon theme, with an
  `index.theme`, the spec's directories and standard icon names, so a community theme and ours can stand in for each
  other. The research says how, and what it costs.
- **Research only.** The outcome is a wiki page and todos for the follow-up briefs. No code, token or kit change.

The research answers the open questions below. None of them is settled yet.

## Questions

1. **The two specs.** The `index.theme` keys (`Directories`, `Size`, `Scale`, `Type` Fixed, Scalable or Threshold,
   `Context`, `Inherits`), the lookup and fallback order, and `hicolor`'s role. The names the Icon Naming Spec gives
   the 17 built-in apps, and the names Linux apps actually use (reverse-DNS ids such as `org.gnome.Calculator`).
2. **Our pack in that format.** The folder layout and names, which sizes are needed beside `scalable/`, and the
   aliases (symlinks) a theme carries for one app's several names. The hard part: a freedesktop theme is static files,
   but our pack recolours with the theme and the mode. Weigh at least these options and measure each:
   - one theme per look, generated from `pack.mjs` (Papirus ships Papirus, Papirus-Dark and Papirus-Light this way);
   - one theme whose SVGs keep `var(--k-icon-*)` with fallback colours, recoloured only where the OS inlines them;
   - GTK's recolouring of `-symbolic` icons, which allows one colour only.

   Say which one keeps one source of truth for the drawings, and how the kit's components and the theme stay in step.
3. **How the OS would draw from a theme:** in the backend, a lookup that follows the active theme's `Inherits=` down to
   `hicolor`; in the web app, how a theme's SVG is drawn. An `<img>` is safe but can't recolour. Inlining can recolour
   but needs the SVG sanitised. A community theme's SVGs are untrusted input, so say what the OS must strip or refuse,
   and how the backend keeps serving only files inside the store or the user's icon folder.
4. **Community themes.** For each of Papirus, Adwaita, Breeze, Yaru, Tela, Numix Circle and Fluent, and any other
   widely used theme:
   - the licence, and whether the OS may ship or only download it;
   - the nixpkgs attribute, its store size measured with `nix path-info -S`, and its file count;
   - light and dark variants, and any recolouring tool (`papirus-folders`);
   - how many of the 17 built-in apps' names it covers, and how many of the catalog's Linux apps' `Icon=` names.
5. **How a theme arrives:** as a nixpkgs package installed into a profile, as a user's archive in
   `~/.local/share/icons`, or both. Weigh this against "lightweight is identity" and the image size.
6. **What a theme reaches:**
   - the launcher icons on the desktop, in Start, on the taskbar and in title bars;
   - Files' folder and file-type icons (`places`, `mimetypes`);
   - the icons inside Linux apps' windows: GTK 3 and 4 through `settings.ini`, xsettings or the settings portal, and
     Qt 6 through its platform theme, under this OS's Wayland host;
   - the catalog's apps, which name lucide glyphs: whether they map to standard names or stay as they are.
7. **The look.** A theme replaces the whole set, never one app at a time. How an app missing from a theme falls back
   (through `Inherits=` to `hicolor`, then to our pack?). Where the choice lives (Settings → Appearance), and how it sits
   with Apricot and Classic.
8. **Prior art.** How GNOME, KDE and XFCE pick the theme (`org.gnome.desktop.interface icon-theme`, `kdeglobals`
   `[Icons] Theme=`, xfconf `Net/IconThemeName`). Also whether any browser-based desktop (Puter, daedalOS, OS.js)
   takes freedesktop themes.

## Files you OWN

- `corpus/wiki/research-linux-icon-themes.md` (new)
- `corpus/todos/` (new todos, one per follow-up brief)
- [log.md](../../log.md), and `corpus/index.md` (regenerated)
- `design/icon-pack/sheets/` (new sheets from the prototype only)

## Files you must NOT touch

- All code: `apps/`, `packages/`, `index.css`, the kit's icons, the manifests.
- Brief 131's DESIGN.md and `design/icon-pack/tools/` (read them; a scratch copy may change).
- The sprite-gen install.

## Steps

1. **The specs**, read in full. specifications.freedesktop.org and gitlab.freedesktop.org may not be reachable from a
   cloud session, as gnome.org and kde.org were not on 2026-12-20. The specs' sources, nixpkgs and the themes are all on
   GitHub. The page says what was read in full and what only through a search summary.
2. **The names.** A table of the 17 built-in apps against the Icon Naming Spec and the names Papirus and Adwaita use.
3. **Our pack as a theme.** Generate scratch themes from a copy of `pack.mjs` for each colouring option in question 2,
   outside the repo. Check them against the spec, for example with `gtk4-icon-browser`, or a GTK app pointed at the
   theme, in the dev container if one is up. Measure their bytes.
4. **The survey** of question 4, as one table.
5. **A prototype, not committed:**
   - a scratch lookup that resolves the 17 and the catalog's Linux apps through Papirus and through our generated
     theme, with `hicolor` behind both;
   - a sheet of the result beside today's icons, in `design/icon-pack/sheets/`.
6. **Linux apps' windows:** how GTK and Qt apps under the Wayland host would pick up the theme, tried with one app
   (Firefox or a GTK app from the catalog) in the dev container.
7. **The page and the todos.** The wiki page gives:
   - the spec in one screen;
   - the three places a theme reaches;
   - the options with their costs;
   - a recommendation.

   File one todo per follow-up brief, add a log entry, and regenerate the index.

## Acceptance

- [ ] `corpus/wiki/research-linux-icon-themes.md` exists with `summary:` and `updated:`, under 200 body lines, and in
      the index.
- [ ] It names a concrete layout for our pack as a freedesktop theme (folder tree, `index.theme`, names and aliases)
      and a chosen way to keep the theme-and-mode colouring, with the rejected ways and why.
- [ ] Every licence and store size in the survey is measured or quoted from the theme's own repository, with the source.
- [ ] It has a coverage table for the 17 built-in apps and the catalog's Linux apps.
- [ ] It has a section on serving and drawing untrusted SVGs.
- [ ] The follow-up todos are filed. Nothing outside the corpus and the sheets changed. `bash corpus/lint.sh` passes.

## Owner steps

- None. A dev container helps steps 3, 5 and 6; if none runs, the page says which checks were skipped.

## Owner decisions

- Asked 2026-12-20 (owner): "Could you also write a brief for researching how to make existing linux community
  icon-packs compatible".
- Asked 2026-12-20 (owner): "in the research brief, our icon pack should have same format as unix style". Recorded
  as the first decision above.

## Outcome (2026-12-21)

Done in `95857c30` (1.668.0) and `b516f8ff` (1.669.0), research only, nothing to deploy. The page is
[research-linux-icon-themes.md](../../wiki/research-linux-icon-themes.md); the sheet is
`design/icon-pack/sheets/theme-lookup-2026-12-21.png`. The board ticket is Done with the owner's three questions on it.

- **Our pack** fits the spec as one static theme per look generated from `pack.mjs` (Classic dark links Classic):
  `index.theme`, `scalable/apps`, spec names plus role aliases as symlinks, 25 KB. `var()` fills (only the fallback
  shows in a file renderer) and GTK's symbolic icons (one-colour blobs) were measured and rejected.
- **The survey** measured ten nixpkgs themes at the pin `ff8c1669` through the binary cache, nothing installed in the
  dev store. Papirus, Tela, Numix Circle, Fluent and WhiteSur carry 14 of 17 built-ins by role name, 17 by borrowing
  KolourPaint's, Meld's and Builder's icons, and all 17 Linux app entries. Papirus's closure is 1 GB, Fluent's 35 MB,
  WhiteSur's 49 MB. Adwaita 51 has no colour app icons.
- **Run, not only read**: GTK 3.24.52 from the dev store mounted read-only, in throwaway containers rather than
  `infrastructure-dev-1`: lookups of every name, `gtk-update-icon-cache` build and validate, and a PyGObject probe on
  a session of the OS's own Wayland host with a fake backend, no session bus and no portal. Firefox itself was not
  run. GTK 4.24.1 and Qt 6.12.1 were read from source.
- **The sheet** shows Papirus (GPL-3.0) and Breeze (LGPL-3.0-or-later) icons beside ours, rendered from the pin's
  packages for comparison.
- **Follow-ups**: five todos, [the pack ships as a freedesktop icon theme](../../todos/the-pack-ships-as-a-freedesktop-icon-theme.md),
  [Linux apps follow the desktop's icon theme](../../todos/linux-apps-follow-the-desktops-icon-theme.md),
  [the backend looks icons up through a theme](../../todos/the-backend-looks-icons-up-through-a-theme.md),
  [Settings offers community icon themes](../../todos/settings-offers-community-icon-themes.md) and
  [Files draws places and file types from the icon theme](../../todos/files-draws-places-and-file-types-from-the-icon-theme.md).
- **Open with the owner** (board questions): what Paint, Diff and Code Editor show under a community theme; which
  themes Settings offers and the fallback; download from nixpkgs or ship in the image.
