---
summary: The owner's calls of 2026-12-23 on persistence, memory, addresses and games - a desktop outlives its tab and the next tab continues it (revising 2026-08-06 and 2026-10-23), 2 GiB is for Linux apps while the OS itself stays under 78 MiB, serving stays one container behind a proxy with a second address such as Tailscale's kept possible, no emulator yet but light games must stay possible, and the Media Player rewraps in the tab only the films the browser can't play.
updated: 2026-12-31
---

# Decisions: sessions, weight, addresses and light games (2026-12-23)

Answered by the owner after [the weight and reach research](research-weight-and-reach.md). Changing one needs an
explicit revisit and a `log.md` entry.

## A desktop outlives its tab
_2026-12-23_. The owner: "I think we should have some persistence layer, as most as it is reasonable to implement it".
Closing a tab leaves the desktop, and logging off ends it. It is kept for 24 hours. Terminal jobs run on, Linux apps
freeze. The next tab continues the desktop that was left last, on any device. Apps come back with what was open, and
unsaved text as a draft. Two tabs open together stay two desktops.

It comes in four steps: [216](../briefs/done/216-a-desktop-keeps-running-when-its-tab-goes.md) the processes (built 2026-12-27),
[217](../briefs/done/217-the-next-tab-continues-your-desktop.md) the windows,
[218](../briefs/done/218-windows-come-back-with-what-was-open.md) their contents and
[219](../briefs/blocked/219-your-desktop-moves-to-the-device-in-your-hand.md) the hand-over between two open devices,
which waits for its drawing.

Revises two calls: the window layout as one tab's own ([os-layering.md](os-layering.md), 2026-08-06), and "a Linux app
lives with its tab" ([decisions-linux-apps.md](decisions-linux-apps.md), 2026-10-23).
Rejected: one shared desktop for every tab, since two screens would fight over one arrangement again; programs that
survive a restart of the server, which would need their memory written to disk; and asking at each new tab.
**Why**: the desktop is used from a laptop and a phone, and a closed lid shouldn't end a build. The first rule
protected a small server's memory. A frozen app costs only memory, and 24 hours bounds that.
- *Consequence*: closing the tab no longer cleans up. Log off is now the way to end everything.
- *Consequence*: the server holds a layout for each desktop, which the backup leaves out.
- *Consequence*: unsaved text of Notepad and Code Editor is a draft on the server, beside the database, for 30 days. The
  backup leaves it out too. A new text belongs to the desktop whose window names it, and an empty editor takes it over
  only when no kept desktop does ([brief 218](../briefs/done/218-windows-come-back-with-what-was-open.md)).

### How a left desktop is kept
_2026-12-27_, the processes; the windows are [below](#how-the-next-tab-finds-it). The backend's `desktop-sessions` module
holds each desktop's parts, which are its Linux windows and one shell for each Terminal, and it alone says how long a part
without a socket waits (`DESKTOP_KEEP_HOURS`, 24). The two gateways own the processes and tell it when a socket comes and
goes.
- **What has a window freezes after 30 seconds**, with the cover screen's SIGSTOP. Everything else runs on, the desktop's
  D-Bus session bus too, since a Terminal's job may need it. The apps are awake again before the Wayland host hears of
  it, so it never takes a frozen app for one that hangs.
- **A desktop is found by its id, and a shell by its token too, never by the sign-in**: there is one owner. The end of a
  sign-in closes its sockets and ends nothing. A log off ends its own desktop, and a restore ends all of them.
- **A password change ends every desktop but the ones open on the sign-in that made it.** That sign-in goes on too, and
  the screen has no warning that its Linux apps would close, unsaved text included.
- **A full machine ends the desktop that was left the longest ago**, never an open one, and never one left less than 30
  seconds ago, which may be a reload.
- **A job that ignores the hang-up (`nohup`) ends with the desktop too**, 5 seconds after it. It still outlives a closed
  Terminal window.

- **The last 50 notifications that no page has confirmed wait for the next tab**, unread in its bell at the time they were
  sent, with no toast and no sound (the owner, 2026-12-27,
  [brief 321](../briefs/done/321-notifications-wait-for-the-next-tab.md)). They are in memory only, for each desktop, and go
  with it. A socket that took one proves nothing, since a sleeping laptop's looks open: the page answers with the number
  the server gave it. A page of an older version never answers, so what its socket took counts as delivered.
- **The page names what its bell shows, and the server closes what the bus no longer has open**
  (2026-12-30, [brief 359](../briefs/done/359-a-notification-its-app-closed-leaves-the-bell.md)). A list of closed ids on
  the server would need a limit and a clock.

### How the next tab finds it
_2026-12-27_. Each desktop with a window open has one row in the server's database (`desktop_layouts`): its windows, the
workspace on screen, the page that may write it and when it was left.
- **A new tab takes the row that was left last, in one statement**, so two tabs opened together never get the same one.
  A tab that had a desktop before the page loaded reads its own `sessionStorage` and asks nobody. That is also how a tab
  gets an empty desktop: log off, then sign in there.
- **Here "open" is the windows socket alone**, which every signed-in tab holds. For what ends a desktop or makes room, any
  socket counts, a shell's too. Where they differ, a tab lost its windows socket and kept a Terminal's: a new tab may take
  that desktop, nobody ends it, and the first tab goes on as a desktop of its own.
- **Without the Wayland host there is no such socket**, so the tab writes its windows every 30 seconds and counts as there
  for 90 after each. It says so when it goes, and a tab that crashed is given up after the 90.
- **One page writes a desktop.** A page makes an id when it loads and names it on the socket and on each write. A laptop
  that slept while a phone went on with its desktop is refused, and becomes a desktop of its own.
- **A window has a place for each size of screen it was on**, six at most, by the tab's exact size. A phone gives every
  window its own place and keeps the others, so the first screen finds its places and its split again. On a size that is
  new, the places used last are fitted to it.
- **A restart of the server keeps the rows** and gives the tabs that were open 90 seconds to come back. A log off, a
  password change, a restore and the 24 hours end them with their desktop. A backup has none.
- **An emptied desktop has no row**, so the next tab starts fresh, startup apps included.
- *Consequence*: a Terminal's window keeps the folder its shell is in beside the shell's token, on the server too.

### The folder comes back with the window
_2026-12-27_, the owner. Image Viewer, Media Player and Notepad may read the folder of a file that the desktop opened with
them (`readsOpenedFolder`). After a reload and in the next tab the desktop gives the window that comes back the same folder,
so next and previous and the playlist work again.
Notepad's pictures beside a note never needed the folder: its preview draws each by its bare address, which goes out as
the user's.
- **The server's own row decides, never a path from the page.** The kept layout names the id that the window had, for these
  apps alone. The server looks for the newest `listing` of that id and that app and writes the same folder for the new id
  (`POST /api/files/grants/again`). It gives back no other kind of grant but the `assets` below, and nothing
  for a folder that is gone.
- **Only the desktop may ask.** A call with an app's token gets 403, so an app can't give itself a folder.
- The desktop asks as it puts the windows back, and an app's first call waits for the answer. When it can't be given, the
  window is there with its file alone.
- The window that went keeps its row until the sweep after 30 days, so a day without a tab loses nothing.

Rejected: the folder's path in the kept layout, since whatever writes to the tab's storage could then name any folder.
**Why**: a reload isn't a new decision of the user's, and what comes back is only what the desktop had given.
- **A note's `assets/` folder comes back with it** (brief 335, _2026-12-28_), so Notepad can attach one more picture: the same
  call gives that id's newest `assets`, when it lies directly in the folder given back and passes the first grant's checks.
- *Consequence*: that `assets/` may not be there, never made or removed since, as when a note is opened. The first picture
  makes it, the call never does ([brief 339](../briefs/done/339-a-notes-first-picture-needs-no-dialog.md), _2026-12-30_). A link or a file there gives nothing.

## Two GiB are for the apps, not for the OS
_2026-12-23_. The container may have 2 GiB so that Linux apps fit. The OS itself, meaning the backend, the Wayland
host, the session buses and the sound server, stays under 50 MiB at rest, 58 MiB in use and 78 MiB after heavy work.
The owner: "the core of the OS should try to avoid using 2gb of ram". The three numbers are a quarter over what
[brief 215](../briefs/done/215-the-os-itself-stays-small.md) measured on 2026-12-27. They were 96, 160 and 256 before it.
`scripts/bench/memory.mjs` checks them ([the readings](research-memory-measured.md)).
Rejected: a lower cap that keeps the OS honest by itself, because the kernel then ends the user's apps and not the OS.
**Why**: a cap says what may be used and a budget says who may use it. It rested at about 48 MiB on that day, counted
as anonymous memory like the three numbers.
- *Consequence*: a new service in the backend is weighed against the budget. Work that needs a large library runs in a
  short process of its own, as [brief 225](../briefs/done/225-large-photo-folders-open-with-small-pictures.md) does.

## Served as today, with room for a second address
_2026-12-23_. A Docker container, its ports on the machine itself, and a proxy or tunnel in front of it. Nothing
changes there for now. The OS answers at a second address when `EXTRA_ADDRESSES` names one, so that a private network
such as Tailscale can be added without touching the first (built 2026-12-27,
[brief 220](../briefs/done/220-the-desktop-has-a-second-address.md); `infrastructure/README.md` says how to set it up).
It is a list and not a wildcard: a proxied page must never share an origin with a desktop, and only a list of names
can be checked for that. The host a request asks for picks the address, and a host nobody listed gets the main one's
answers. Tailscale's headers that say who is asking are ignored, since anything in between could send them.
Rejected for now: moving to Tailscale, or putting it in the image.
**Why**: a tunnel costs 30 ms or more for each round trip even beside the machine, but it is what works from anywhere
with nothing installed.
- *Consequence*: the slow way stays the normal one, so work that hides delay counts more
  ([221](../briefs/todo/221-the-tab-says-when-it-is-ready-for-the-next-frame.md),
  [222](../briefs/done/222-typed-letters-show-at-once-on-a-slow-link.md)).

## The browser's own player first, and an MKV rewrapped in the tab
_2026-12-23, built 2026-12-27_. `<video>` gets every file it plays today. The Media Player rewraps a film itself only for an
`.mkv`, or after `<video>` refused the file. Chrome opens an MKV with Dolby sound or an HEVC picture, plays it without that,
and reports no error, so waiting for a refusal wasn't enough. The picture is copied and never encoded. The sound is copied, or
encoded again to stereo when the browser can't play it. The server only sends ranges of the file.
Two packages do it, both pinned at 1.66.8. They were chosen because they read a file in ranges, run in the tab and have no
install script or native part. Each is loaded when a film first needs it:

| Package | Licence | Loaded for | Size, gzip |
|---|---|---|---|
| `mediabunny` with our own part | MPL-2.0 | an MKV, or a film `<video>` refused | 106 kB |
| `@mediabunny/ac3` | MPL-2.0; the decoder inside is FFmpeg, LGPL-2.1 or later | Dolby sound (AC-3, E-AC-3) | 306 kB, and a worker of 294 kB |

The licence texts and a notice that says where the source is ship with the desktop, in `licenses/`
(`apps/core/public/licenses/`). A new version of either package means a look at the notice, and a test in `scripts/` says so.
The build writes the licences of every other package it bundles into the same folder, and copies out of the installed
packages the three texts that this list can't see: Monaco's notices, Tailwind CSS and the DOMPurify inside Monaco. A file
that isn't in that folder, or in `assets/`, is a 404 and not the desktop's page.
Rejected: `UrlSource`, Mediabunny's own way to read an address. It asks for the rest of the file and hangs up, which made the
server write 2.5 to 7 times the bytes.
**Why**: a film is converted by the device that watches it, so the server's memory and CPU stay out of it.
- *Consequence*: the policy has `media-src 'self' blob:`. The Dolby worker is a file of ours, because the package would
  otherwise start it from a `blob:`, which `script-src` refuses.
- *Consequence*: a film that names no colours gets what Chrome's `<video>` would take, measured on 2026-12-27
  ([330](../briefs/done/330-a-film-without-a-colour-matrix-has-the-right-colours.md)): BT.601 under 720 lines, BT.709 from there
  on, and always BT.601 for VP9 and AV1. Media Source Extensions would draw all of them as BT.709.
- *Consequence*: when the main sound track can't be played (DTS, TrueHD), the next one in the same language that can is played
  ([331](../briefs/done/331-a-film-plays-the-sound-track-the-browser-can.md)). The browser's own table says which codes are one
  language, such as `ron` and `rum` ([338](../briefs/done/338-a-film-matches-both-codes-of-a-language.md)). No decoder for
  DTS or TrueHD: one more large part to load and to license, for films that mostly carry a track that plays.
- *Consequence*: the frames an MKV drops at 4x have no named cause yet. On 2026-12-31 a two-CPU Linux machine showed no
  difference from the MP4 ([how we measure](how-we-measure.md#an-mkv-beside-its-mp4-at-four-times-the-speed)).
- *Consequence*: a phone without Media Source Extensions (Safari on an iPhone) keeps the browser's own player and its message.

## No emulator yet, but light games must stay possible
_2026-12-23_. The owner names the emulator when the time comes. Until then no brief for one. The desktop must stay
able to run light games: no change to the Linux windows may rule out held keys, steady frames or sound in time.
**Why**: games are a wish for later, and a wrong turn in the frame path would be expensive to undo.
- *Consequence*: [brief 223](../briefs/todo/223-the-window-in-front-may-draw-60-times-a-second.md) plays one game that
  draws in software and writes down what stops the others.
- What the research found for that day, core licences included, is in
  [research-weight-and-reach.md](research-weight-and-reach.md#kept-for-later-an-emulator).
