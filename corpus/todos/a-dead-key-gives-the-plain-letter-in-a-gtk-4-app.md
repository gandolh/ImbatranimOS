---
title: A dead key gives the plain letter in a GTK 4 app
created: 2026-12-26
status: promoted
tags: [linux-apps, input, gtk]
---

# A dead key gives the plain letter in a GTK 4 app

Promoted on 2026-12-27 to [brief 306](../briefs/done/306-a-dead-key-makes-its-letter-in-every-linux-app.md).

Found by the walk of [brief 271](../briefs/done/271-an-open-gtk-4-app-follows-a-new-icon-set.md), which changed
nothing about it: the build before that brief does the same.

With the Romanian layout, in GNOME Text Editor:

- `ă` on its own key arrives.
- AltGr with `e` gives `€`.
- AltGr with a digit that holds a dead accent, then `e`, gives `e`. It should give the accented letter, `é` for the
  acute.

In Chromium and VSCodium the same keys give `é`, on X11 and on Wayland (the walk of
[brief 205](../briefs/superseded/205-linux-apps-start-on-wayland.md)), so the layout and the host send the dead key.

Not tried: a GTK 3 app, a Qt app, an X11 app, the desktop's own apps, and a layout with dead keys on the first level,
such as the German or the French one.

A place to start, read in GTK 4.24.1's source and not tried: GTK's Wayland input method
(`gtk/gtkimcontextwayland.c`, around lines 952 to 976) leaves composing to the compositor once that offers the
text-input protocol. Our host offers it, for the phone's on-screen keyboard (`apps/wayland-host/src/session/text_input.rs`).

Done when a dead key followed by a letter gives the accented letter in a GTK 4, a GTK 3, a Qt and an X11 app, and the
phone's on-screen keyboard works as before.
