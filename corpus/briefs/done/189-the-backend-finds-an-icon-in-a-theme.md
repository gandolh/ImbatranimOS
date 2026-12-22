# Brief 189: The backend finds an icon in a theme

**Depends on:** none.

**Builder:** Opus: a file format from the internet, read safely, with symlinks everywhere.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22, after the owner answered its open questions the same day. Calls marked (planner) are Claude's. Line
numbers are from that day.

## Context

Linux icon themes, such as Fluent and WhiteSur, can restyle the desktop once the backend can find an icon in one. This
brief builds that lookup. Nothing on the screen changes yet.

Today `iconFile` in `apps/backend/src/modules/linux-apps/linux-apps.service.ts:710-738` reads only the profile's
`hicolor` folders and `share/pixmaps`. A theme is a folder with an `index.theme` file, parents to search next, and
thousands of links. Sections 1 and 4 of [the research](../../wiki/research-linux-icon-themes.md) have the rules and
the reasons.

## Decisions

All settled. None is open.

- **A missing icon is an answer** (owner, 2026-12-22). For a built-in app the lookup says "none", and never offers a
  category icon or a similar app's.
- **Two places hold themes** (planner): the profile's `share/icons` and `~/.local/share/icons`. A file is served only
  when its real path, links followed, is in the store or in that second folder.
- **A parent that isn't there is skipped** (planner). WhiteSur names `breeze` as a parent, and its package doesn't
  bring it.
- **The desktop says which theme it wants in each request** (planner). The backend stores no choice.
- **Built-in apps and file types never reach `hicolor`** (planner). There an installed app's icon could stand in for
  ours. Linux apps do, after the theme.
- **Answers are cached per theme and name, never a listing of the whole theme** (planner). WhiteSur holds 44,620 files
  and links. The key is the theme's real path, because every file in the store has the same date.
- **XPM stays unserved**, as today.

## Files you OWN

- `apps/backend/src/modules/linux-apps/`: a new file for the lookup and its spec, `linux-apps.service.ts`,
  `linux-apps.controller.ts` and their specs
- `corpus/wiki/decisions-linux-apps-input-files-look.md`, `corpus/todos/`

## Files you must NOT touch

- `apps/core/`, `packages/ui/`, `infrastructure/`

## What to do

1. Write the lookup after the specification: the theme, its parents depth first with a guard against circles, then for
   Linux apps `hicolor` and the unthemed folder. Take the exact size first, then the closest, with the two corrections
   the research names.
2. Bound what a theme can cost: 512 KB for `index.theme`, eight levels of parents, a fixed number of cached answers.
   Icon, theme and parent names match `^[A-Za-z0-9._+-]+$` and are never `.` or `..`.
3. Add two routes. One lists the installed themes by folder and `Name`, without the hidden ones and without `hicolor`.
   The other takes a theme and a list of names in order, and answers the first icon found, or 404.
4. Let the launcher list and the launcher icon route take a theme. Without one they answer what they answer today.
5. Give the new icon route the headers of the launcher icon route (`linux-apps.controller.ts:121-131`).

## Acceptance

- Specs cover: a parent that is missing, two themes that name each other, a link that leaves the store, a name with
  `..`, an oversized `index.theme`, an exact size, the closest size, and a name found only in a parent.
- With Fluent and WhiteSur installed in the dev container, each finds 14 of the 17 built-in apps by the names in
  section 2 of the research. Paint, Diff and Code Editor get 404.
- Without a theme, the launcher icons are byte for byte what they were.
- Both routes refuse a request with no session.
- `npm run check` exits 0.

## Outcome (2026-12-22)

Done in the commit ending in "(brief 189)", 1.678.0. Ready for deploy.

- **The lookup** is `linux-apps/icon-themes.ts`, as the specification has it, with the two corrections. It asks every
  theme for 128 px. The rules and their reasons are in
  [the decisions page](../../wiki/decisions-linux-apps-input-files-look.md).
- **`GET /api/linux-apps/icon-themes`** answers `[{ "id": "Fluent-dark", "name": "Fluent dark" }, …]`; `id` is the
  folder, which the other routes take as `theme`.
- **`GET /api/linux-apps/theme-icon?theme=Fluent&names=web-browser,internet-web-browser`** answers the first icon found,
  at most 20 names, or a 404 `No icon`. A malformed name or theme is a 404 too. The theme is in the query because a
  proxy can refuse a path that starts with a dot, and a theme's folder may.
- **`/launchers` and `/launchers/:id/icon`** take `theme`. With an unknown one they answer as without.
- **The gap between the check and the read:** the file is opened first, then its real path is read from the open file
  (`/proc/self/fd`), and the same open file is what gets sent. A spec swaps a folder for a link in between.
- **Found on the way:** on Node 26 an open file that nobody closes stops the whole backend when its memory is
  reclaimed. A browser that left early did that once in the dev container. The route now closes the file, a spec
  holds it, and 480 cut requests left none open.
- **Bounds beyond the brief's:** 16 themes in one lookup, 1,000 folders from one `index.theme`, 200 themes listed.
- **Outside the brief's list:** `groups` in `desktop-entry.ts` is exported, so `index.theme` has the same reader. The
  launcher spec reads the icon's content now, because `icon()` returns an open file.

**With the real themes in the dev container:** Fluent, WhiteSur and their light and dark variants each find 14 of 17,
13 by our file name and the Snipping Tool by its alias `accessories-screenshot`; Paint, Diff and Code Editor get 404.
All 21 folder and file names are there. In WhiteSur, on a busy laptop, a first lookup took about 5 ms, one that finds
nothing 32 to 50 ms, and a kept answer about 1 ms. The launcher icons without a theme have the same bytes and headers
as before.

**For the next briefs:**

- `nix profile add` refuses the second theme: both packages carry `hicolor/index.theme`. One of them needs another
  `--priority`, and the install job gives none. Brief 191 may not touch the backend, so it needs a ruling first.
- The light and dark variants draw all 14 app icons from the same files.
- A `+` in a name has to be sent as `%2B`.
- `application-pdf` finds an app's icon in both themes, whose app folders come before their file types (brief 193).

**Checks run:** `npm run check` in the dev container (exit 0; the backend's tests went from 1192 to 1223, its e2e stayed
at 226), each rule of the lookup broken once to see its spec fail, `bash corpus/lint.sh` (exit 0). **Checks skipped:**
the image build and its health check, the controller's step. **Owner step:** from the vps-deploy checkout,
`node cli.ts imbatranim-os server`.
