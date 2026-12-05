---
summary: The rule brief 129 wrote for a phone's on-screen keyboard (2026-12-04), split out of research-phone-and-small-screens.md — the viewport tag takes `interactive-widget=resizes-content` so a maximised window ends at the keyboard's top, as Android's adjustResize does, and the taskbar hides while the keyboard is up on a touch-only phone; the VirtualKeyboard API is not used; support as MDN read it that day; the owner's check on the Android phone goes in brief 137, which builds it.
updated: 2026-12-04
---

# The on-screen keyboard on a phone: the rule (2026-12-04)

Part of brief 129's walk, [research-phone-and-small-screens.md](research-phone-and-small-screens.md) (fix S5, built
by [brief 137](../briefs/todo/137-the-phones-keyboard-resizes-the-desktop.md)).

**The viewport tag takes `interactive-widget=resizes-content`, and on a touch-only phone the taskbar hides while the
keyboard is up.** A maximised window then ends at the keyboard's top edge, as an Android app does with
`adjustResize`.

- **Today (`resizes-visual`, Chrome on Android's default since Chrome 108):** the keyboard shrinks only the visual
  viewport. `innerHeight` and `h-dvh` keep their size, so a maximised window stays as tall as the screen with its
  lower part under the keyboard. Chrome pans the page to the focused field, which pushes the title band off the top,
  and a window's own scroller never shrinks, so a Save or Send button low in it stays under the keyboard.
- **With `resizes-content`:** the layout viewport shrinks with the keyboard; `innerHeight` and `h-dvh` follow. The
  desktop already listens: `App.tsx` calls `reflowToViewport()` on `resize` (200 ms debounce), which fits every
  maximised window to `innerHeight - taskbarHeight()` (`windowStore.ts`). Dialogs, toasts and the Alt+Tab layer are
  fixed, so they centre in the smaller box. The Linux connection sends a `viewport` message on the same `resize`
  (`connection.ts`), so a Linux window lays out again each time the keyboard opens: the cost, and why the check below
  takes one.
- **The taskbar while typing:** 56 px of the roughly 400 px left above a keyboard is too much, and Android apps hide
  their bottom bars while it is up. Keyboard up means touch-only, an editable element focused, and `innerHeight` more
  than 150 px under the tallest seen at this width; `taskbarHeight()` answers 0 meanwhile. The bar returns when the
  field loses focus or the height comes back.
- **Support (MDN's compatibility data, read 2026-12-04):** Chrome on Android 108+, Samsung Internet 21+ and Firefox
  on Android 133+; Safari on iOS adds it in 27.3, in beta that day. Desktop browsers and today's iPhones ignore the
  key and keep today's behaviour, so nothing gets worse there.
- **The VirtualKeyboard API is not used.** It is experimental, Chromium-only (Chrome 94+, Samsung Internet 17+; no
  Safari, no Firefox) and needs HTTPS. Its one lever, `navigator.virtualKeyboard.overlaysContent = true`, makes the
  keyboard cover the page and leaves the layout to `keyboard-inset-*` and `geometrychange`: the opposite of resizing,
  and more code for one engine.
- **The owner's check, in the brief that builds it (the Android phone):** Notepad maximised, tap low in the text:
  the window ends above the keyboard with the caret in view and no taskbar; hide the keyboard: the taskbar is back.
  The same in Terminal and in the palette's field, and XTerm redraws once per open. Emulation shows no keyboard, so
  only the phone can pass this. The Linux apps' own keyboard gap is the todo
  [linux-apps-take-the-phones-keyboard](../todos/linux-apps-take-the-phones-keyboard.md).

Sources: Chrome for Developers, "Prepare for viewport resize behavior changes coming to Chrome on Android" (Chrome
108); MDN, "VirtualKeyboard API" and the `<meta name="viewport">` reference, with their compatibility tables.

