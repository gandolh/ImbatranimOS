# Brief 208: A covered Linux window goes quiet

**Depends on:** nothing. Not beside 206, which also changes `connection.ts`, nor beside 210 to 214, which change the
same window files.

**Builder:** Opus: small, but it must not make the idle cover come sooner.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the Hyprland research](../../wiki/research-hyprland.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

The tab tells the host which Linux windows are shown, and the host stops drawing and sending the others. "Shown" today
means not minimised and on this workspace (`syncShown()`, `apps/core/src/modules/linux-windows/connection.ts:363`). A
window that lies entirely behind another one still counts, so a film behind a maximised window is encoded, sent and
painted for nobody. On a phone or a touch-only screen every window is maximised, so every window but one is covered.
Hyprland skips a window that nothing of can be seen.

One thing leans on those frames. A Linux window that draws holds the idle cover off (`linuxWindowsDrawing()`,
`linuxWindowsStore.ts:160`), and the cover freezes the session's Linux apps. If a covered window simply went quiet, a
long build in a covered terminal would be frozen earlier than today.

## Decisions

All settled. None is open.

- **Covered means nothing of it can be seen** (planner): take its rectangle, subtract every visible window above it on
  this workspace, and see whether anything is left. Two snapped halves cover together what neither covers alone. A
  floating window has round corners, so it covers its rectangle less the corner radius on each side.
- **Any window can cover,** ours or a Linux one: the window frame has an opaque background.
- **Hide late, show at once** (planner). A window goes quiet after 500 ms of being covered, and comes back in the same
  update that uncovers it. The message is today's `toplevel_visible`, and the host already sends the whole window when
  it is shown again, so the protocol doesn't change.
- **Never covered:** a window with an open menu or other popup, because popups are drawn above every window.
- **A window being dragged covers nothing until it is dropped** (planner). The frame moves by a CSS `translate` and the
  store learns the place only at the drop, so what is under it can already be seen.
- **The idle cover doesn't come sooner than today** (planner). Remember whether a window was drawing when it went quiet.
  When the idle check asks, such a window answers "drawing", and is shown for 3 s so that the next check has a fresh
  answer.
- **Left out:** the `suspended` state of xdg-shell and a slower tick for covered windows. Quiet is enough.

## Files you OWN

- A new `apps/core/src/modules/linux-windows/covered.ts` with its test: rectangles in, the covered ids out, no DOM
- `connection.ts`, `linuxWindowsStore.ts` and `apps/core/src/shared/components/window/Window.tsx` (one signal: this
  window is being dragged)
- `corpus/wiki/status-linux-apps-layer.md`, `corpus/log.md`

## Files you must NOT touch

- The host, `PROTOCOL.md` and the backend. `useIdleLock.ts` and `idleLock.ts`: the answer changes in
  `linuxWindowsDrawing()`.

## What to do

1. Write `covered.ts`, tests first: one window over another, two halves together, a gap of one pixel, a floating cover
   with its corners, a minimised window above, another workspace, a popup open, a window being dragged.
2. Use it in `syncShown()`, with the 500 ms wait on the way out only. A resync and a reconnect start from "shown".
3. Keep the memory of a covered window that was drawing, and the 3 s look when the idle check asks.
4. Try it with a film in mpv and a maximised Files window over it.

## Acceptance

- With mpv playing behind a maximised window the host sends no frame for it for 20 s, and its CPU falls to what it is
  with mpv minimised. Quote both numbers.
- Un-covering it shows a moving picture within 200 ms, also when the cover is dragged away and not dropped yet.
- With the idle cover at its shortest setting, a covered terminal that prints a line every second holds the cover off as
  it does today, and a covered terminal at rest doesn't.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-24)

Done in the commit ending in "(brief 208)", 1.746.0. Ready for deploy. The state as built is in
[status-linux-apps-layer.md](../../wiki/status-linux-apps-layer.md), "a covered window goes quiet".

- **Where the three places are.** `syncShown()` is in `connection.ts`, `linuxWindowsDrawing()` in
  `linuxWindowsStore.ts` and the title bar drag in `Window.tsx`, all where the brief had them. The drag an app starts
  from its own title bar (`LinuxWindowBody.tsx`) moves the store at every step, so it needs no signal.
- **Step 1.** `covered.ts` was written tests first: nine cases, each seen to fail against a stub (four against "nothing
  is covered", all nine against "everything under a window is covered"). Each of nine rules was then broken once and
  its test caught it.
- **Steps 2 and 3.** 21 more tests, 19 on the connection with fake timers and 2 on the window frame's drag. 16 of the
  first 18 failed on the code before the change; the other two guard what was already true (a cover that goes away
  in time hides nothing, a minimised window is hidden at once). Three were added for what the walk found, each seen to
  fail first. 23 breaks of a rule, each caught.
- **What held the idle cover off before.** `useIdleLock` asks `linuxWindowsDrawing()` when the idle period is over,
  and that was true when any Linux window had sent a frame of 64 by 64 pixels or more in the last 3 s. A covered
  window still sent its frames, so a covered terminal that printed held the cover off once its screen scrolled. The
  run, with the cover at 5 minutes, its shortest setting, and nobody at the desktop: a covered terminal printing a line
  every second was not covered after 640 s and sent 30 frames every 30 s; one at rest was covered at 300 s; one that
  stopped printing after 100 s was covered at 300 s.
- **The same run after.** The printing terminal was not covered after 640 s: it sent nothing, and was shown for 4 s at
  each of the two checks. The one at rest was covered at 300 s and never shown. The one that stopped printing was
  covered at 600 s, one period later than before and not sooner.
- **The film.** mpv 0.42.0 playing `av://lavfi:gradients=size=960x540:rate=30:speed=0.1`, a generated picture that
  changes everywhere each frame, for 20 s in each state, three times. Frames the tab received for mpv's window, and the
  host process's CPU from `/proc/<pid>/stat`, as a share of one core, with the machine's load average at the start:

  | State | Frames | Host CPU | Load |
  |---|---|---|---|
  | visible | 463, 459, 458 | 30.5%, 31.0%, 31.0% | 5.4, 2.6, 1.8 |
  | covered by a maximised window | 0, 0, 0 | 4.0%, 3.9%, 4.0% | 4.6, 2.0, 1.5 |
  | minimised | 0, 0, 0 | 3.9%, 3.9%, 4.0% | 3.5, 1.9, 1.3 |

  The same walk one code step earlier had the visible window at 547, 552 and 553 frames and 14.7%, 15.0% and 14.8%,
  with the other two states as here. A session lands in one or the other and the load does not explain it; the cause
  was not looked for. Covered and minimised agree in every run. On the code before the change the covered window sent
  456 frames and the host used 31.4%, as much as for the visible one. mpv itself kept drawing in every state (about
  40% of a core): it does not wait for the host.
- **Un-covering.** In the page's own clock, from the store's change to the first frame of mpv's window painted after
  it, five times each: 81, 49, 51, 52 and 73 ms when the cover was minimised, and 37, 38, 69, 36 and 31 ms when the
  cover was dragged away and not dropped. 23 to 28 frames followed in the first second.
- **What a person sees.** No blank window and no flash of the desktop: the canvas keeps its last picture and the first
  new frame lands on it. For under a second after an uncover a playing video shows coarse blocks in part of the
  picture, until the video stream the host started again has settled. That is what un-minimising a video shows; it is
  new for a window that was only covered.

Deviations from the brief, each for the rule that the cover must come no sooner:

- **The look lasts 4 s, not 3 s.** When a window is shown again the host sends it whole and the app draws what it held
  back. Counting those would keep a covered clock holding the cover off for good, and leaving them out of a 3 s look
  would leave 2 s, which misses an app that draws every 2 to 3 s and holds the cover off today.
- **"Was drawing" is any frame in the 3 s before the window was covered.** The first run after the change failed the
  third Acceptance line: the terminal was covered before its screen scrolled, its rows were under 64 by 64 pixels, and
  it was covered at 300 s. With any frame counted up to the moment it went quiet, the terminal at rest held the cover
  off for a period: it redraws its cursor when it loses the focus. The idle check's own look keeps the 64 by 64 size.
- **A window that comes back covered is looked at once**, when its workspace is shown again. The host had it hidden,
  so nobody knew whether it drew, and before this change it was visible and would have held the cover off.
- **mpv came as `mpv-unwrapped`.** `mpv` failed in the install route ("Unable to start any build"): its wrapper is
  built on the machine and the dev container builds nothing. The two together brought 380 MB.

One limit is left, and it is on the status page: a window that sent nothing in the 3 s before it was covered and
starts drawing by itself later holds the cover off today and no longer does while it stays covered.
