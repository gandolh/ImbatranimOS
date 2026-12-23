---
summary: Research of 2026-12-23 into making the OS lighter and faster to use from elsewhere. The OS is already light (about 50 MiB at rest); the delay is the road to it (30 to 39 ms through a public tunnel against about 1.5 direct), and frames are acked by a socket that can't see a slow link. Holds the verdicts, the briefs they became (215 to 227), and what is kept for a later emulator.
updated: 2026-12-23
---

# A lighter OS that is quick from anywhere (2026-12-23)

We learned that the OS itself is light and that the wait comes from the network path and from Linux apps. You should
hide or shorten the round trip, keep the OS's own memory on a budget, and measure the frame path before changing it.

The owner asked for an efficient, low-latency desktop for normal use from a laptop or a server elsewhere, with good
compatibility and few layers. Sources and what wasn't read:
[research-weight-and-reach-sources.md](research-weight-and-reach-sources.md). The owner's answers:
[decisions-sessions-and-weight.md](decisions-sessions-and-weight.md).

## What was measured

On 2026-12-23, on a deployed copy, from a wired laptop that was busy (load about 14). Medians.

| Round trip | ms | Requests |
|---|---:|---:|
| Through a public tunnel, two runs | 30.2 and 38.5 | 25 and 40 |
| To the tunnel's nearest edge and back only | 14.5 | 20 |
| Ping to the same machine on the local network | 0.78 | 30 |
| Reverse proxy and backend, on the machine | 0.74 | 100 |
| Backend alone, on the machine | 0.42 | 100 |

The direct way was not measured, because it doesn't exist yet. Its 1.5 ms is the ping plus the machine's own work.

At rest for 18 hours the container held 50 MiB (47.7 MiB of it anonymous) and used no CPU.

## Verdicts

| Idea | Verdict | Where |
|---|---|---|
| A private address beside the public one | Adapt: the OS learns a second address, nothing is installed | [220](../briefs/todo/220-the-desktop-has-a-second-address.md) |
| The tab acks frames, not the backend | Adopt, after a measurement | [221](../briefs/todo/221-the-tab-says-when-it-is-ready-for-the-next-frame.md) |
| Letters shown before the server answers (Mosh, VS Code) | Adapt: only at the shell's prompt | [222](../briefs/todo/222-typed-letters-show-at-once-on-a-slow-link.md) |
| 60 frames a second for the window in front | Adopt, last, if it stays cheap | [223](../briefs/todo/223-the-window-in-front-may-draw-60-times-a-second.md) |
| A memory budget for the OS itself | Adopt | [215](../briefs/todo/215-the-os-itself-stays-small.md) |
| A desktop that outlives its tab (`tmux`) | Adopt | [216](../briefs/todo/216-a-desktop-keeps-running-when-its-tab-goes.md) to [219](../briefs/blocked/219-your-desktop-moves-to-the-device-in-your-hand.md) |
| MKV and Dolby sound read in the tab (Mediabunny) | Adopt, after a trial | [224](../briefs/todo/224-the-media-player-opens-mkv-films.md) |
| Thumbnails made on the server | Adapt: a short process, not a library in the backend | [225](../briefs/todo/225-large-photo-folders-open-with-small-pictures.md) |
| The desktop's file dialog for Linux apps (portal) | Adopt | [226](../briefs/todo/226-linux-apps-use-the-desktops-file-dialog.md) |
| Android's Share list | Adopt | [227](../briefs/todo/227-share-from-android-into-files.md) |
| Compressed swap for the container | The machine's, not the OS's. `memory.reclaim` can't be written inside an ordinary container | The deployment |
| Linux apps kept out of private folders with Landlock | Not judged. Docker's default filter allows its calls | Its own research |
| Ladybird as a light browser | No, for now: alpha since 2026-11-23, no promises about security | Look again at the end of 2027 |
| Omarchy's themed browser and single shell process | Covered: our shell is one page and Firefox follows light and dark | - |
| The backend in Rust or Go | No: 50 MiB leaves little to save | - |

## Why the ack is wrong on a slow link

The backend acks a frame when its own socket holds under 512 KiB. Behind a reverse proxy that socket ends on the same
machine, so it drains at once, and each hop after it can hold megabytes in the kernel. Neither the host's frame pacing
nor its video bitrate then learns that the far end is slow. This is the end-to-end argument in practice: only the two
ends know whether a frame arrived. It was read in the code, not reproduced, so brief 221 starts with a measurement.

## Kept for later: an emulator

Nothing is planned. When the owner names one, this was true on 2026-12-23:

- An emulator in the tab costs the server nothing and has no network delay. Nostalgist.js (MIT) runs RetroArch's
  cores; it fetches them from a public CDN by default, so we would serve our own. A core is about 1 MB.
- The cores' licences decide ([libretro's list](https://docs.libretro.com/development/licenses/)). mGBA is MPL-2.0.
  FCEUmm, Nestopia and Gambatte are GPLv2, to be checked against our AGPL-3.0-only. **Snes9x and Genesis Plus GX are
  for non-commercial use only.** bsnes and Mesen are GPLv3 and need a build of our own.
- NES, Game Boy and Game Boy Advance are therefore the easy ones.
