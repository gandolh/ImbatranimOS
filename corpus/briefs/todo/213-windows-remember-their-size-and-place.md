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
