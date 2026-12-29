# Brief 372: On plain http the desktop says what doesn't work there

**Blocked by:** the owner's yes to its drawing on the design board

**Depends on:** brief 207. It makes the desktop run on a plain machine, where http is the first thing a person has.

**Builder:** Sonnet: two notices and one condition.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

A browser turns some things off for a page that came over plain http from another machine. Linux apps then have no
sound, their video takes more data, and the Browser app can't work. The desktop will say so in the two places where a
person meets it.

Brief 207 decided this ("Plain http gets one notice") and is built without it, because a notice is drawn first. There
is no todo card.

- **Sound and video** need decoders that a browser gives only to https and to localhost. Without them the sound is
  dropped (`apps/core/src/modules/linux-windows/sound.ts:173`) and video comes as single pictures
  (`apps/core/src/modules/linux-windows/frames.ts:113`). Settings → Linux apps says nothing about it.
- **The Browser does say something today.** It loads its frame, the frame finds no service worker
  (`apps/backend/src/modules/browser/static/host.js:48`), and a red line stands over an empty white page: "This
  browser offers no service workers here. The Browser app needs HTTPS, or localhost."
- The Browser has a screen of its own for "not set up", `Notice` (`apps/add-ons/browser/src/Browser.tsx:251`).
  Settings has a small framed note in the Marketplace (`apps/core/src/modules/settings/InstallFromUrl.tsx:165`).

## Decisions

All settled. None is open.

- **The browser itself is asked:** `window.isSecureContext`. It is true on https and on localhost, so nobody has to
  compare addresses.
- **The notice shows only when the answer is `false`,** and not when there is none. The tests' page doesn't know the
  property.
- **Two places and no pop-up,** as brief 207 decided. Nothing is remembered and nothing can be closed: it is there as
  long as it is true.
- **Settings → Linux apps: a note under the first paragraph,** in the look of the Marketplace's framed note. Only when
  Linux apps are available on the machine. Otherwise the pane has nothing to say about them.
- **The Browser: its `Notice` in place of the frame.** The frame isn't loaded, so the red line and the white page go.
- **"Not set up" comes first.** When the machine has no second port for the Browser, https alone wouldn't help, and
  today's screen says what does.
- **The frame keeps its own sentence** for a browser that has no service workers for another reason.
- **The clipboard isn't named.** It works in part, and each app says it where it fails.

## Files you OWN

- `apps/core/src/modules/settings/LinuxAppsSettings.tsx`, `apps/core/src/modules/settings/LinuxAppsSettings.test.tsx`
- `apps/add-ons/browser/src/Browser.tsx`, `apps/add-ons/browser/src/Browser.test.tsx` (new)
- `infrastructure/README.md`: the sentence that says what the Browser reports on plain http

## Files you must NOT touch

- `apps/backend/`, `apps/core/src/modules/linux-windows/`, `apps/core/src/modules/settings/InstallFromUrl.tsx`,
  `packages/ui/`, `infrastructure/native/` (new), which brief 207 makes

## What to do

1. Wait for the yes to the drawing. Its words win over the ones here.
2. Write the tests and see them fail. In both places: the notice with `false`, none with `true`, and none without the
   property. In the Browser: no frame with `false`, and "not set up" when the machine has no second port. In Settings:
   no notice where Linux apps aren't available.
3. The two notices.
4. Walk it at `http://localhost:5173` and at a name that isn't localhost. Chromium can be told that such a name is
   this machine (`--host-resolver-rules`), and then treats it as plain http from elsewhere.

## Acceptance

- The notice shows on plain http from another address, and not on https or localhost. The first and the last are
  walked. Https is the test with `true`.
- On plain http the Browser shows its notice without an empty page behind it, and no request goes to its second port.
- A screen reader finds both: the note in Settings is a `note`, and the Browser's is plain text in the window.
- Captures beside the approved pictures, at both sizes, light and dark. The outcome names every difference.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## The drawing

At 1280x800 and 390x844, light and dark. Each place without the notice, which is the page on https, and with it.

- **Settings → Linux apps,** with two made-up installed programs. The note under the first paragraph: "This page was
  opened over plain http. Linux apps have no sound here, and their video takes more data. Over https both work."
- **The Browser on https,** with its address bar and a made-up page.
- **The Browser on plain http today:** the red line over the white page.
- **The Browser on plain http, proposed:** the title "The Browser needs https" and under it "This page was opened over
  plain http, and there a browser doesn't let the Browser work. Open the desktop at its https address, or at localhost
  on the machine itself."
