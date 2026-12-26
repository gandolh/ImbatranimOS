# Brief 270: A Linux app's setting survives a change of the desktop's look

**Depends on:** none. Not beside 271, which edits a neighbour of this file.

**Builder:** Opus: two programs write one file of the user, and a mistake loses a setting.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

The desktop writes the name of its icon set into the file where GTK 3 apps keep their settings. If an app saves a
setting in the same instant, that setting is lost. It is very unlikely, and the file is the person's own.

`writeIconTheme` (`apps/backend/src/modules/linux-apps/toolkit-icons.ts:179-206`) reads the file, sets one line,
writes a copy beside it and renames the copy over the file. GLib replaces the whole file the same way when an app
saves. What GLib writes between the read at `:189` and the rename at `:199` is gone. Read in the code by the builder
of brief 192, never seen.

## Decisions

All settled. None is open.

- **Look again just before the rename.** When the file's text isn't the one that was read, throw the copy away and
  start over from the new text. After three rounds give up and report it as the function reports any failure today.
  The next change of the look writes the name.
- **No lock.** GLib takes none, so ours would hold nobody back. What is left is the time between a read and a rename
  that follow each other at once.
- **A file that wasn't there and is there now counts as changed.**
- **Stored data stays as it is:** one key is written in each file, and every other line comes back byte for byte, as
  today.

## Files you OWN

- `apps/backend/src/modules/linux-apps/toolkit-icons.ts`, `apps/backend/src/modules/linux-apps/toolkit-icons.spec.ts`

## Files you must NOT touch

- `apps/backend/src/modules/linux-apps/session-bus.service.ts`, `apps/backend/src/modules/pty/`

## What to do

1. Show it first: a spec on a throwaway folder in which another writer replaces the file while ours writes its copy.
   The other writer's line is lost today. If you can't force that, stop, write why, and change nothing.
2. Add the second look. Spec: changed once, changed every time, made in between, and unchanged with one read more and
   no other work.

## Acceptance

- The tests that `apps/backend/src/modules/linux-apps/toolkit-icons.spec.ts` has today pass unchanged.
- On a throwaway home with invented settings, every line but the one key is byte for byte the same after ten changes
  of the look, and nothing is left beside the files.
- In the dev container a GTK 3 app that is open still follows a change of the icon set at once.
- `npm run check` exits 0.

## Outcome (2026-12-26)

Built as written, 1.798.0. A deploy brings it to the server.

- **Forced first.** In the spec another writer replaces the file, as GLib does, right after our copy beside it is written.
  On the old code that writer's `show-hidden=true` is gone, and so is a file it makes where there was none.
- **`setKeyInFile`** holds one file's work: read, write the copy, look again, rename. The look compares the text, the place a
  link points at and the permissions, so an empty file that an app has just made counts as changed too. After three rounds it
  gives up, and `writeIconTheme` answers that file with the reason, as for any other failure.
- **Tests.** Five new ones; the 22 that were there pass unchanged. Four failed on the old code: a save while the name is
  written, a file made in between, a file that changes every time, and one more read. The fifth, ten changes of the look byte
  for byte, holds what was true before. Each rule was broken once: no look at the text, no look at a file that is there now,
  four rounds, and a copy that stays. Each break failed at least one test.
- **What is left, measured.** A second process saved about 2,600 times a second while the look changed without a pause. Of the
  changes, 24 in 100 lost a save on the old code and 20 in 100 on the new one. The gap can't be closed without a lock that
  GLib would honour. For one save of one app it is about 65 microseconds now, and was about 125: the copy is written before
  the second look.
- **In the dev container,** on a home of its own with invented settings: an open Mousepad (GTK 3) changed its close button
  when the set changed, and looks as before after eleven changes. Every line but the one key has the same checksum, the
  permissions are the same, and nothing is beside the files.
- With it, what brief 255 left: the conventions page named the removed Markdown editor on five lines and spoke of office
  editors that live in another repo, and a todo still listed a fault that 255 had repaired.

The full `npm run check` ran once for briefs 270, 269 and 266 together; its result is in the outcome of [brief
266](266-the-idle-cover-asks-every-covered-linux-window.md).
