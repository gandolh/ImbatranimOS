# Brief 219: Your desktop moves to the device in your hand

**Blocked by:** the owner's yes to its drawing on the estate redesign board

**Depends on:** 216 and 217.

**Builder:** Opus: a hand-over between two live tabs.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23, the last step of the persistence the owner asked for
([decisions-sessions-and-weight.md](../../wiki/decisions-sessions-and-weight.md)). Calls marked (planner) are
Claude's.

## Context

217 gives a new tab the desktop you left. It doesn't help when the laptop is still on, with its tab open, and you pick
up the phone: that desktop counts as open, so the phone gets an empty one. Remote desktops and `tmux` solve this the
same way. The new screen takes over, and the old one says so.

- **From the builder of [217](../done/217-the-next-tab-continues-your-desktop.md), known from the code and not walked:** a laptop that wakes
  after the other device closed its tab takes the desktop back with its own older arrangement, because its page writes
  what it has once the desktop is free again. This brief decides which arrangement wins.

## To draw first

New things on a screen are drawn and approved before they are built. Three are needed, on a phone and on a desktop:

1. **Where you choose.** The planner's proposal: one row, "Continue from another device", in Start beside "Cover
   screen" and "Log off", shown only while another desktop exists. It lists them by device, number of windows and when
   each was last used.
2. **What the old tab shows.** A quiet page: "This desktop is open on another device", with one button, "Use it here".
3. **Names of devices.** "Chrome on Android", "Firefox on Linux", from the browser, not asked for.

## Decisions

Settled, whatever the drawing looks like:

- **One screen at a time.** Two tabs never show one desktop together: the windows would need two sizes.
- **Never by itself.** Opening a second tab must not pull the desktop away from the first.
- **The old tab stops at once:** it writes its layout, closes its sockets, and forgets the desktop's id. Its unsaved
  text goes along as a draft (218). Without 218 the hand-over asks first if there is any.
- **A tab that doesn't answer within 2 s** is treated as gone, as the Terminal does today (`RESUME_PROBE_MS`).
- **An idle app stays as it is.** Linux apps get the new screen's size through the `output` message that a reconnect
  sends already.

## Files you OWN

- `apps/backend/src/modules/desktop-sessions/`, the attach paths of `pty.gateway.ts` and `wayland.gateway.ts`
- The screens the drawing names, with their tests
- `corpus/wiki/os-layering.md`, `corpus/log.md`

## Acceptance

- Laptop-sized and phone-sized browsers on one server: a Terminal running `top`, Firefox and a note with unsaved text
  move over and back, and nothing restarts.
- The old tab, brought to the front, shows its page and holds no socket.
- The screens match the approved drawing. `npm run check` exits 0. Deploy step: `server`, the owner's.
