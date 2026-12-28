# Brief 307: Search doesn't list a launcher that the desktop hides

**Depends on:** none.

**Builder:** Sonnet: one shared rule and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A launcher whose app was removed stays in the Desktop folder, and the desktop hides it. Start's search and the command
palette still list it, as a file called `linux-gimp.desktop` that opens nothing useful.

Seen by the builder of brief 259. `desktopItems` leaves out a launcher whose app isn't there or is turned off
(`apps/core/src/shared/components/desktop/desktopFolder.ts:185-189`). `filesSource.search` lists every hit the server
sends (`apps/core/src/shared/commands/filesSource.ts:43-59`), and both searches read it. The empty icon of the row was
mended in brief 280.

## Decisions

All settled. None is open.

- **Search hides what the desktop hides,** by one exported rule in `desktopFolder.ts` that `desktopItems` uses too.
  Today's two reasons count: the launcher names no app, or names one that isn't among the enabled apps.
- **Only for files that lie straight in the Desktop folder.** A `.desktop` file anywhere else is a file like any
  other.
- **While the folder hasn't been read, or a launcher's text couldn't be read, the result stays.** A missing answer
  hides nothing.
- **Files still shows the file,** and its search does too. The launcher of an app that is installed stays in the
  results.
- **Stored data stays as it is:** no file in the home is removed, renamed or written.

## Files you OWN

- `apps/core/src/shared/components/desktop/desktopFolder.ts`,
  `apps/core/src/shared/components/desktop/desktopFolder.test.ts`
- `apps/core/src/shared/commands/filesSource.ts`, and a new test file beside it
- `corpus/wiki/decisions-desktop.md` (half a line, where it says that such a launcher is hidden)

## Files you must NOT touch

- `apps/backend/`, `apps/core/src/shared/components/taskbar/StartMenu.tsx`

## What to do

1. Tests first: a launcher of a removed app, of an app that is turned off, of an installed app, one with no app in it,
   one in a folder under Desktop, one outside Desktop, and a folder that wasn't read yet.
2. Move the rule out of `desktopItems` and filter the hits by it.

## Acceptance

- In the dev container, on a throwaway home: install a small Linux app, remove it, and search its name in Start and in
  the palette. No row for its launcher. In Files the launcher is there, with the same bytes and the same date.
- Turned off in Settings and on again, a built-in's launcher leaves the results and comes back.
- The tests of `desktopItems` that are there today pass unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`). The rule is `launcherApp` in `apps/core/src/shared/components/desktop/desktopFolder.ts`: the app a launcher
opens, or nothing when it names none of the enabled apps. `desktopItems` uses it, and so does `filesSource`, which both searches read.

- **How search knows the file:** the desktop keeps the launchers it has read by their path, and it reads only those that lie straight in its folder. So
  a file in a folder of the Desktop, one outside it, and one whose text wasn't read are never left out.
- **Tests:** a new `filesSource.test.ts`, over the backend's answers. Three of its four cases failed before: a removed app with a launcher that names
  none, an app turned off and on again, and the two other places. The fourth holds that a missing answer hides nothing. The tests of `desktopItems`
  pass without a change.

The walk with a Linux app that was installed and removed is in [the log](../../log.md), in the entry about the walk of briefs 295 to 333. The full
`npm run check` runs once, on the merged main.
