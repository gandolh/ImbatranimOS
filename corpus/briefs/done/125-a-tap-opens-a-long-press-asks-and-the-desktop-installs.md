# Brief 125: On a phone a tap opens a desktop icon, a long press opens its menu, and the desktop installs as an app

**Depends on:** nothing.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: shell-level touch handling, one kit hook and a web app manifest.

Filed 2026-12-02 from the owner's ask on phones and small screens. This brief takes the shell problems the code
already shows. Brief 129 walks everything else and files what it finds.

## Context

The owner, 2026-12-02: "For imbatranimOS could you take a look on responsiveness of the layout so that it can be used
on mobile or small devices too?"

Most of the phone layout is built and live since the 2026-11-20 rollout. Brief 21 fitted Settings to a phone. Brief 88
added the phone layout under 600 px: windows open maximised, the taskbar is 56 px with 48 px targets, Start is a sheet
and the desktop grid scrolls. Briefs 91 and 96 handled motion, 44 px menu rows and menus that scroll. See
[ui-desktop-layer.md](../../wiki/ui-desktop-layer.md), "The desktop icons and the phone taskbar". What the code still
does on a touch phone:

1. **A tap only selects an icon.** [DesktopIcon.tsx](../../../apps/core/src/shared/components/desktop/DesktopIcon.tsx)
   selects on `onClick` and opens on `onDoubleClick`, so a phone needs a double tap.
2. **iPhone has no context menus.** A menu opens only on the `contextmenu` event: the desktop background and icons
   ([Desktop.tsx](../../../apps/core/src/shared/components/desktop/Desktop.tsx)), the task buttons
   ([Taskbar.tsx](../../../apps/core/src/shared/components/taskbar/Taskbar.tsx)), the phone workspace button
   ([WorkspacePips.tsx](../../../apps/core/src/shared/components/taskbar/WorkspacePips.tsx)) and Start's app rows
   ([StartMenu.tsx](../../../apps/core/src/shared/components/taskbar/StartMenu.tsx)). Android Chrome sends
   `contextmenu` on a long press, and the wiki already counts on it for Start. iOS Safari never sends it.
3. **Swipes may not scroll the phone grid.** Each icon is a framer-motion `m.div` with `drag`, and framer-motion sets
   `touch-action: none` on a draggable element. A swipe that starts on an icon may not scroll the phone grid, and icons
   fill most of it. Measure this in step 1.
4. **The desktop runs under Android's address bar.** The app root is `h-screen` (`100vh`) in
   [App.tsx](../../../apps/core/src/App.tsx) and
   [AuthShell.tsx](../../../apps/core/src/modules/auth/AuthShell.tsx). On Android Chrome, `100vh` is the height with the
   address bar hidden, while `window.innerHeight`, which the window store sizes windows from, is the visible height. The
   taskbar is `fixed bottom-0` and stays in view, but the desktop layer reaches below the visible screen by the height
   of the address bar.
5. **The desktop can't be installed.** [index.html](../../../apps/core/index.html) has a favicon and no web app
   manifest. Android's "Add to Home screen" opens it in a tab, with the browser's bars.

## Decisions

All settled. None of them is open.

- **Touch-only means `(hover: none) and (pointer: coarse)`.** That covers phones and tablets without a mouse. A laptop
  with a touchscreen keeps the mouse behaviour.
- **On a touch-only device, a tap opens a desktop icon.** This copies Android's launcher and the tablet modes of GNOME
  and KDE. With a mouse, a click still selects and a double-click opens. The marquee stays a mouse gesture.
- **A long press opens the same menu a right-click opens.** The new kit hook is `useLongPress` in `packages/ui`:
  - A touch pointer held for 500 ms, moving no more than 10 px, calls the right-click handler at the touch point and
    swallows the click that follows.
  - It does nothing when the browser has sent its own `contextmenu` for that press, as Android Chrome does, so a menu
    never opens twice.
  - It goes on the desktop background, desktop icons, task buttons, the phone workspace button and Start's app rows.
    Those places also get `-webkit-touch-callout: none`, so iOS shows no image callout over a Linux app's icon.
  - The export is additive, so `SHARED_KIT_VERSION` stays 1, by brief 96's ruling on additive props.
- **On a touch-only device, desktop icons don't drag.** The desktop lays out the phone grid, and a drag there fights the
  scroll. Icons there take `touch-action: pan-y`. A phone moves an icon into a folder from the icon's menu (brief 128).
- **`h-dvh` replaces `h-screen` on both roots.** The dynamic viewport is the visible height as the browser's bars come
  and go. Windows already follow `window.innerHeight`, and `reflowToViewport` runs on resize.
- **A web app manifest, so the desktop installs as an app.** Controller's call (owner may overrule): nobody asked for
  an installable desktop, but on Android it is the one way to lose the browser's bars, and it costs a JSON file and
  three PNGs. Alternative: no manifest, and the phone keeps the browser's bars.
  - The file is `apps/core/public/manifest.webmanifest`. It holds `name` "ImbatranimOS", `short_name` "Imbatranim",
    `start_url` and `scope` "/", and `display` "standalone". Its `background_color` and `theme_color` are Apricot
    light's surface, `#fbf3ea`.
  - Its icons are PNGs at 192 and 512 px plus a maskable 512, rendered once from the hourglass mark
    ([Logo.tsx](../../../apps/core/src/shared/components/brand/Logo.tsx)) on that surface, and committed in `public/`.
  - `index.html` gets `<link rel="manifest">` and `<meta name="theme-color">`.
  - No service worker. Chrome has offered "Install app" without one since version 108 on Android and 112 on desktop,
    and the OS has no offline mode to give.
  - A browser fetches a manifest without cookies, so the manifest and its icons are public static files, as
    `favicon.svg` is. They hold nothing private, so the auth rule is unchanged.
- **Installed, the desktop opens in a window of its own.** On Android that window has no browser bars. In desktop
  Chromium it is an app window, which reserves no keyboard shortcut; brief 130 records that.

## Files you OWN

- [App.tsx](../../../apps/core/src/App.tsx) (the root's class only), [AuthShell.tsx](../../../apps/core/src/modules/auth/AuthShell.tsx)
- [DesktopIcon.tsx](../../../apps/core/src/shared/components/desktop/DesktopIcon.tsx), [Desktop.tsx](../../../apps/core/src/shared/components/desktop/Desktop.tsx)
  (the long press only), [Taskbar.tsx](../../../apps/core/src/shared/components/taskbar/Taskbar.tsx),
  [WorkspacePips.tsx](../../../apps/core/src/shared/components/taskbar/WorkspacePips.tsx), [StartMenu.tsx](../../../apps/core/src/shared/components/taskbar/StartMenu.tsx)
  (the app rows' long press only)
- `packages/ui/src/hooks/useLongPress.ts` (new) and its export, with tests
- [index.html](../../../apps/core/index.html), `apps/core/public/` (the manifest and its icons)
- Corpus: [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md), [status.md](../../wiki/status.md), [log.md](../../log.md)

## Files you must NOT touch

- The window store's placement rules, the add-ons, `apps/backend/`, the Wayland host, other repos.

## Steps

1. Before shots of the desktop: 1280x800 Apricot light and 390x844 Apricot dark, in the dev container (reused, as
   [CLAUDE.md](../../../CLAUDE.md) says). With Chromium's Pixel 7 emulation (touch, Android user agent), read an icon's
   computed `touch-action`, and note `100vh` against `innerHeight`.
2. `useLongPress` with tests on fake timers: it fires at 500 ms; a 10 px move cancels it; a native `contextmenu`
   cancels it; the click after it is swallowed; a mouse never triggers it.
3. Wire the long press into the five places. Tap to open and no drag on touch-only devices, with tests that stub
   `matchMedia`.
4. `h-dvh` on both roots.
5. The manifest, its icons and the head tags. Check that the backend's static serving returns
   `/manifest.webmanifest` and the icons without a session, with a type Chrome accepts (`application/manifest+json` or
   `application/json`).
6. Walk at 390x844 with touch emulation. Send pointer events with `pointerType: "touch"`, since Playwright's touchscreen
   has no long press. Check that:
   - a tap opens Notepad;
   - a long press opens the desktop menu, an icon's menu and a task's menu, each once;
   - a swipe that starts on an icon scrolls the grid.

   Then at 1280x800 with a mouse, check that a click selects, a double-click opens and a drag moves an icon, as before.
7. After shots, the same two.

## Acceptance

- [ ] On touch-only emulation: a tap opens an icon; a long press opens the desktop, icon, task and workspace menus once
      each; a swipe from an icon scrolls the phone grid.
- [ ] With a mouse at 1280x800, a click selects, a double-click opens and a drag moves an icon, as today.
- [ ] `/manifest.webmanifest` and its icons load without a session; the manifest parses with the fields above.
- [ ] The hook's tests and the changed components' tests pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.
- [ ] Before and after shots are read and named in the outcome.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy (the image builds the desktop).
- On the Android phone, in Chrome:
  - check that the menu offers "Install app";
  - once it is installed, check that the desktop opens with no browser bars and the taskbar on the bottom edge;
  - a long press on the desktop opens its menu, and a tap opens an icon.
- On an iPhone, in Safari: a long press on the desktop opens its menu.

## Owner decisions

- Asked 2026-12-02 (owner): "could you take a look on responsiveness of the layout so that it can be used on mobile or
  small devices too?" Every call above is the controller's, from the code and from Android's, GNOME's and KDE's touch
  behaviour.

## Outcome (2026-12-04)

Built in `427cd576` (1.495.0). Kit `useLongPress` (`packages/ui/src/hooks/useLongPress.ts`, 9 tests on fake timers) and
`isTouchOnly()` (`apps/core/src/shared/lib/touchOnly.ts`). Wired into the desktop background, icons, task buttons (one
instance on the task strip, read through `data-task-id`), the phone workspace button and Start's app rows (one instance,
`data-start-entry`). Icons open on a tap, take `touch-pan-y` and do not drag on touch-only devices
(`DesktopIcon.test.tsx`). `h-dvh` on both roots. `manifest.webmanifest` plus three PNGs, head tags. `npm run check` and
`bash corpus/lint.sh` exit 0.

Findings the brief did not name:

- **A menu that just opened closes on the finger's lift.** Base UI takes the lift's pointer and mouse events for a press
  outside. The hook therefore eats `pointerup`, `mousedown`, `mouseup` and `click` on the window, from the long press
  until the lift plus 350 ms. Without it every long press showed the menu for 200 ms.
- **The kit's shared global lists every export** (`apps/core/src/modules/marketplace/sharedKit.ts`), so the new hook is
  there too; the test that checks it caught the gap. `SHARED_KIT_VERSION` stays 1.
- Chrome's touch targeting snaps a touch near an icon to the icon, so the walk's "background" press lands in a gap of
  at least 40 px.

Walk (Playwright, Chromium, 390x844 touch emulation with an Android user agent; real touch events through CDP):

- Before: icon `touch-action: none`; `100vh` = `innerHeight` = 844 (emulation has no address bar, so item 4 could not be
  measured here and rests on the brief's reading of Android Chrome).
- After: icon `touch-action: pan-y`; a tap opens Notepad; a long press opens the desktop menu, an icon's menu (no
  window opens), a task's menu (the window stays) and the workspace menu, each once; a plain tap on the workspace button
  still opens its menu; a swipe from an icon moved the grid's `scrollTop` 0 to 100 (its maximum) and opened nothing.
- Mouse at 1280x800: a click selects (`aria-pressed`), a double-click opens, a drag moved an icon by (100, 65), a
  right-click on the desktop opens its menu, `touch-action: none` as before.
- Manifest and icons: 200 with `application/manifest+json` and `image/png` through Vite. The backend serves them with
  its static library like `favicon.svg` (no session; its dev profile has no `STATIC_ROOT`, so a throwaway Express static
  server over `public/` gave the same types).

Shots read (scratch, not committed): before 1280 and before 390 (phone grid cut off at five columns, from an icon layout
saved at the other width), after 1280 (Notepad open after the double-click, Notepad selected), after the desktop menu
(Widgets, Change wallpaper), icon menu, task menu (Restore, Minimize, Close, Move to workspace) and workspace menu.

Not verified: Android's own `contextmenu` for a long press and iOS Safari, both the owner's check below.
