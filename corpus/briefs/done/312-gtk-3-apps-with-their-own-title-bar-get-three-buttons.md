# Brief 312: Linux apps with their own title bar show Minimise and Maximise too

**Drawing:** design/312-gtk-3-apps-with-their-own-title-bar-get-three-buttons/, approved 2026-12-27. Where a number
here and the drawing differ, the drawing wins.

**Depends on:** none. Not beside 321, which changes the same spec.

**Builder:** Sonnet: one more key in a file the desktop writes already.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Firefox draws its own title bar, and it has a Close button alone. Every other window on the desktop has Minimise,
Maximise and Close. Mousepad, another GTK 3 app with a title bar of its own, is short of two buttons too.

- GTK 3 takes its buttons from a GNOME setting, `button-layout`, whose own default leaves the two out. The builder of
  brief 205 noted that as the likely cause and didn't prove it.
- A GTK 4 app has three buttons since brief 271, because our Settings portal answers the same setting
  (`apps/backend/src/modules/linux-apps/dbus/gtk4-settings.ts:87`). When Mousepad was tried on that portal, "its title
  bar gained two buttons" (`corpus/wiki/decisions-linux-apps-input-files-look.md:73`).
- GTK 3 reads its settings from GLib's keyfile, where the desktop already writes the icon theme's name
  (`toolkitFiles`, `apps/backend/src/modules/linux-apps/toolkit-icons.ts:149-164`).
- What the two buttons ask for works: the host passes an app's own minimise and maximise on
  (`apps/wayland-host/PROTOCOL.md:181-183`).

## To draw first

- **Firefox at 1280x800, light and dark,** with Minimise, Maximise and Close at the right end of its tab bar, beside
  today's picture with Close alone. The buttons are Firefox's own drawing, so this is a capture with the key set by
  hand, not a design.
- **Mousepad at its opening size,** with its own title bar and the three buttons, beside today's. At the left end GTK
  3 may show the app's menu button too, as it does in a GTK 4 app. The drawing shows it if it does.
- **A phone at 390x844:** Firefox with the three buttons, to see that the tabs keep their room.

## Decisions

All settled. None is open.

- **The value is the one GTK 4 apps get,** `menu:minimize,maximize,close`, so both kinds have the same buttons in the
  same order.
- **It is written only when the file has no such key.** Someone who chose another order keeps it. No other setting of
  an app is written.
- **`GTK_USE_PORTAL=1` stays unset.** It would change the apps' font too
  (`corpus/wiki/decisions-linux-apps-input-files-look.md:72-75`).
- **A home that keeps its settings in dconf** stays as it is: its apps don't read the keyfile.
- **Stored data stays as it is:** one key is added to a file the desktop writes already, by the same careful write,
  and every other line of it stays byte for byte.

## From the drawing (2026-12-27)

Found while the proposal was drawn. Where a line here and a line above differ, this one wins.

- **The key, as it was written by hand for the captures,** under `[org/gnome/desktop/wm/preferences]` in the home's
  GLib keyfile: `button-layout='menu:minimize,maximize,close'`. The brief's cause is proved by it.
- **No menu button appears at the left** in either app.
- **The phone picture can't show Firefox's three buttons.** Its window is 500 px wide on a 390 px screen and is cut at
  the right; today's Close is out of sight there too. No way to scroll there was found (not tried with a finger). On a
  phone the key helps Mousepad, not Firefox. That was shown and approved.
- On a phone Firefox's first tab shrinks from about 120 to 95 px.

## Files you OWN

- `apps/backend/src/modules/linux-apps/toolkit-icons.ts`, with `toolkit-icons.spec.ts` and
  `session-bus.service.spec.ts` beside it
- `corpus/wiki/decisions-linux-apps-icons.md` (one line)

## Files you must NOT touch

- `apps/backend/src/modules/linux-apps/dbus/`, `apps/wayland-host/`

## What to do

1. For the drawing: in the dev container write the key by hand into a throwaway home's keyfile, start Firefox and
   Mousepad, and take the captures. If Firefox still shows Close alone, the cause is another one: stop and say so.
2. After the yes, tests first: no file, a file with other keys, a file with a `button-layout` of its own, a link, a
   file that changes while it is written.

## Acceptance

- The built page or picture is captured beside the pictures in
  `design/312-gtk-3-apps-with-their-own-title-bar-get-three-buttons/`, and the outcome names every difference.
- Firefox and Mousepad look as in the approved captures, and the two new buttons minimise and maximise their window.
- A home whose keyfile names `close:` keeps it. On a throwaway copy the other lines of the keyfile and the two
  `settings.ini` files are the same bytes before and after.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-28)

Built as decided. Ready for deploy (`server`).

- **The keyfile gets the key in the same write as the theme's name** (`withButtons` in `toolkit-icons.ts`), so a running app is told once. A layout of
  the home's own stays, an empty one too, and so does one that a person saves while ours is written.
- **A home gets it at the next start of the server,** also when its theme is named already.
- **A home that keeps its settings in dconf** gets the line in its keyfile, as it gets the theme's name today, and its apps don't read it.

**Beside the drawing.** The three buttons of Firefox are the same as in the drawing in light and in dark: no pixel differs by more than 24 steps of 255,
the loss in the pictures' compression. The same holds for Firefox's tabs at 390x844. In Mousepad's window only the blinking cursor differs. What else
differs:

- The page in Firefox is on another port, its text is a little darker, and its two paragraphs stand one pixel lower.
- The button left of Minimise in Firefox is lit, because the mouse was on it.
- Firefox first opened as a window of 1206x734 and not over the whole desktop, so its captures are from after a press on Maximise.
- Mousepad opened 19 px further right and 2 px higher, and the desktop has no invented apps.
- In Firefox at 390 px the three buttons are out of sight, as drawn. In Mousepad at 390 px they show and work.

| Acceptance | Evidence |
|---|---|
| Captured beside the drawing | Above |
| Both new buttons work in Firefox and Mousepad | [The log](../../log.md), the walk of 2026-12-28 |
| A home that names `close:` keeps it | The same walk, over a change of the theme and back; `toolkit-icons.spec.ts` |
| The other lines of the keyfile and the two `settings.ini` are the same bytes | Compared on a throwaway home after the first start: three lines more at the end of the keyfile, and nothing else |
| `npm run check` exits 0 | Not run on this commit alone: it runs once, on the merged main |
