# Brief 213: Windows remember their size and place

**Depends on:** nothing. Not beside 208, 210, 211, 212 or 214, which change the same window files.

**Builder:** Sonnet: one store, no protocol.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the Hyprland research](../../wiki/research-hyprland.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

A window opens at its app's default size, at the centre plus a random step of up to 100 px each way (`openWindow`,
`windowStore.ts:596`). Whoever makes Files wide and puts it on the right does so again every time. Hyprland can remember
the size of a floating window, and every common desktop remembers it for its own apps.

The desktop's layout is on purpose per tab and goes with the tab
([os-layering.md](../../wiki/os-layering.md), "Sessions vs dotfiles"), because two tabs once fought over one layout in
`localStorage`. This brief leaves that alone. What it keeps isn't a layout. It is one default size and place per app, read
once when a window opens, so two tabs have nothing to fight over: the last one closed wins.

## Decisions

All settled. None is open.

- **Kept per app and per browser,** in `localStorage` (planner). A good place depends on the screen, so a laptop and a large
  monitor shouldn't share one through the server.
- **Written when a window closes:** its floating size and place, and whether it was maximised. For a maximised or snapped
  window the floating size is the one it would go back to. Snapping isn't remembered, because it belongs to an arrangement
  of several windows.
- **A window that was maximised opens maximised.**
- **Fitted again on opening,** with `clampToDesktop` and the app's minimum. A place that is off this screen is moved in.
- **Phones, touch-only screens and small screens keep today's rule:** `openingPlace` decides before anything remembered.
- **The random step goes** (planner). A first opening is centred. A window that would land exactly on another one of the same
  app steps 32 px down and right until it doesn't, and starts again at the top when it would leave the screen.
- **For a Linux app only the place is remembered.** It chooses its own size, and most keep it themselves.
- **Dialogs aren't remembered,** once 210 has made them known.
- **No setting and no reset button.** The store holds at most 200 apps and drops the oldest.

## Files you OWN

- A new `apps/core/src/shared/store/windowPlaces.ts` with its test
- `windowStore.ts` and its test; `connection.ts`, which passes a fixed place for a Linux window today (line 476)
- `corpus/wiki/os-layering.md` (one paragraph beside "Sessions vs dotfiles"), `corpus/log.md`

## Files you must NOT touch

- The per-tab layout and its restore after a reload. The manifests' default sizes.

## What to do

1. `windowPlaces.ts`: read, write, a version in the key, and nothing thrown when storage is blocked or holds rubbish.
2. Read it in `openWindow`, after `openingPlace` and before the centre. Write it in `closeWindow`.
3. Replace the random step, and delete `CASCADE_JITTER_PX`.

## Acceptance

- Tests: closed floating, maximised and snapped; a place from a larger screen; three windows of one app in a row; the
  phone; blocked storage. No test uses a random number.
- By hand in the dev container: Files made wide on the right opens there again after a close, after a reload, and in a new
  tab. A foot terminal opens at its remembered place and its own size.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-24)

Done in the commit ending in "(brief 213)", 1.748.0. Ready for deploy. Why a remembered place is not a layout is in
[os-layering.md](../../wiki/os-layering.md), "Sessions vs dotfiles".

- **Where things are.** `windowPlaces.ts` reads and writes the places. `openWindow` and `closeWindow` in
  `windowStore.ts` use it, with two small functions beside them: `besideOthers` (the 32 px step) and `rememberPlace`
  (what a close keeps). `CASCADE_JITTER_PX` is gone.
- **What is stored:** a list of `[app id, place]` under `imbatranimos:window-places:v1`, oldest first. An app closed
  again moves to the end, so the 201st app pushes out the one closed longest ago. A place that isn't real numbers is
  neither written nor read, and one bad place loses only its own app's.
- **Tests first.** The 25 of `windowPlaces.test.ts` were each seen to fail against a stub or against a version with no
  guards. 25 of the 28 new window tests failed on the code before; the other three hold what was already true (a
  touch-only screen, a window that fills a small screen, a Linux window's place after a reload). One more, for a place
  the caller gives, came from the next step. Then 40 rules were broken one at a time and the tests caught 39. The 40th
  changes nothing: without the check for a list, the same `catch` answers.
- **The tab's own layout comes first.** `restoreLayout` never reads a remembered place, and a Linux window that comes
  back after a reload is placed by the tab's kept place. A test holds each.
- **By hand in the dev container,** at 1440 by 900 with the mouse. File Manager first opened centred at 380, 178. Made
  980 by 640 at 420, 70 and closed, it opened there again, after a reload, and in a second tab. Closed maximised, it
  opened maximised and went back to that same place. Three Terminals opened at 370, 198, then 402, 230, then 434, 262. A
  `foot` terminal, moved to 699, 45 and made 542 by 616, opened again at 699, 45 at its own 702 by 526. Closed with
  `exit` at 499, 105, it opened there the next time.

What the brief left open, and how it was built:

- **"Starts again at the top"** keeps the column: the next window goes to the top of the screen at the same x, and steps
  from there. When that is taken too, it starts at the top left, so a window at the right edge has somewhere to go. With
  no free place left it opens on top of the other one.
- **After a reload** the tab no longer knows where a maximised or snapped window would go back to. Closing one then keeps
  the place remembered before. With none, it keeps what un-maximising would give.
- **A phone and a touch-only screen write nothing.** Every window is maximised there because the screen says so. A
  browser window made narrow for a moment would otherwise have marked an app as maximised.
- **A dropped connection isn't a close.** The tab closes its Linux windows when the socket goes and puts them back when
  it returns, so `connection.ts` tells `closeWindow` to remember nothing there. Two existing tests hold it too.

A Linux window reaches `closeWindow` the same way however it is closed. The close button asks the app and keeps the
window; the window goes when the host says it is gone, which is also what happens when the app quits by itself.

One thing was not as the brief says: `connection.ts` gives `openWindow` a place only for a Linux window that comes back
after a reload, not for a new one. So that call didn't change.

**Dialogs wait for brief 210.** Nothing tells a Linux app's dialog from its window yet, so a dialog that closes last
leaves its place for the app.
