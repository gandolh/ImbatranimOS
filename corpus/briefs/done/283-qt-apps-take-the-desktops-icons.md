# Brief 283: Qt apps draw the desktop's icon set

**Depends on:** none. Not beside 205, 216 or 226, which change the environment of Linux apps too.

**Builder:** Opus: one variable changes how every Qt app looks, and only captures say what moved.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

GTK apps draw their buttons and file dialogs from the icon set chosen in Settings, and Qt apps keep Qt's own. This
tries the one way that touches nothing but Qt apps, and shows it before it is built.

Brief 192 tried a KDE session, which gave Qt the icons and changed its colours too, and left Qt alone
(`corpus/wiki/decisions-linux-apps-icons.md`, "Qt stays as it is"). Two ways were not tried. One is a KDE session with
a file that also holds our colours. The other is `QT_QPA_PLATFORMTHEME=gtk3`, whose plugin comes with the Qt we
install, and which reads the icon set from the file that GTK 3 apps read. Linux apps get their environment from
`terminalEnv` (`apps/backend/src/modules/pty/pty.constants.ts:143`).

## To draw first

FeatherPad and one Qt app with a toolbar, each with its main window, a menu, its file dialog and a "save changes?"
question: today and with the variable set, under our own set and Fluent, with the desktop in light and in dark. The
person sees that the file dialog becomes GTK's and that the fonts and colours may move, and says yes or no to the
whole.

## Decisions

All settled. None is open.

- **`QT_QPA_PLATFORMTHEME=gtk3`, not a KDE session.** Only Qt reads that variable. A KDE session's name is read by
  browsers and other programs too, and its way needs one more file in the person's home with every colour of ours in
  it.
- **It is set where `GSETTINGS_BACKEND` is set,** by `toolkitEnv`, and never over a value that is there already.
- **An app whose Qt has no such plugin must start as today.** That is part of the walk.
- **A no is a result.** Then the captures' findings go on the decisions page, the todo's line closes, and no code
  changes.
- **Stored data stays as it is:** no file is written in the home.

## Files you OWN

- `apps/backend/src/modules/linux-apps/toolkit-icons.ts`, `apps/backend/src/modules/linux-apps/toolkit-icons.spec.ts`
- `corpus/wiki/decisions-linux-apps-icons.md` (it has room)

## Files you must NOT touch

- `apps/backend/src/modules/pty/pty.constants.ts`, `infrastructure/`

## What to do

1. Take the captures with the variable set by hand in a Terminal. Write down each app's memory and start time in both
   runs: the plugin loads GTK 3 into every Qt app.
2. Show them and get the answer.
3. On a yes, set the variable and write the call on the decisions page, with what else moved.

## Acceptance

- The approved captures and the built ones show the same.
- A GTK 3 app, a GTK 4 app and Firefox look the same before and after.
- The tests of the three files in `apps/backend/src/modules/linux-apps/toolkit-icons.spec.ts` pass unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-25)

Closed on 2026-12-25 without a change of the code. The owner's answer to the drawing is no.

Tried with FeatherPad 1.6.4 and FocusWriter 1.9.1 on Qt 6.12.1, with `QT_QPA_PLATFORMTHEME=gtk3` set by hand. What was
found is on [the decisions page](../../wiki/decisions-linux-apps-icons.md).
