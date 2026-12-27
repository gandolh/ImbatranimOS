# Architecture

One Docker container is the computer and the browser is its screen. Inside the container, a NestJS server (`apps/backend`) serves the built React desktop and the API on one port. The desktop (`apps/core`) draws the windows, the Start menu and the taskbar. Each app is its own package under `apps/add-ons/`, and talks to the machine through a `system` handle the desktop gives it. The server sends data (shell bytes, file listings, numbers from `/proc`), not pixels. The one exception is a Linux app: the Wayland host (`apps/wayland-host`, in Rust) draws its windows, and they reach the tab as images over the signed-in WebSocket.

```mermaid
flowchart LR
  subgraph tab["Browser tab"]
    desktop["Desktop<br/>apps/core"]
    addons["Apps<br/>apps/add-ons/*"]
    addons -- system handle --> desktop
  end
  subgraph box["Docker container: Alpine, user imbatranim"]
    nest["NestJS server<br/>apps/backend, port 8080"]
    pty["Shell<br/>node-pty"]
    proc["procfs<br/>CPU, memory, processes"]
    home[("home folder<br/>Docker volume + SQLite")]
    proxy["Browser proxy origin<br/>port 8081"]
    wl["Wayland host<br/>Linux apps from Nix"]
    nest --> pty
    nest --> wl
    nest --> proc
    nest --> home
  end
  desktop -- "REST + WebSockets, session cookie" --> nest
  addons -. "Browser app's frame" .-> proxy
```

## Opening the Terminal, step by step

1. You open the machine's address. NestJS serves the desktop's static files.
2. The desktop asks `GET /api/identity` who is signed in. With no session it shows the setup or sign-in screen; signing in sets the `imb_session` cookie.
3. Start → Terminal. The desktop opens a window and mounts the Terminal app, handing it the `system` handle.
4. The app opens a WebSocket to `/api/pty`. The server checks the session on the upgrade and starts a shell with node-pty, as the `imbatranim` user.
5. Keystrokes go up the socket and the shell's output comes back; xterm.js draws it.
6. The window keeps a token that names its shell, and keeps it across a reload. If the socket closes without the window closing (a reload, a dropped connection, a phone tab put away, a closed tab), the server keeps the shell running with its desktop, for 24 hours unless it is set otherwise, and the window that comes back within that time gets the same shell, its recent output and its running command. Closing the window tells the server first, and the shell ends at once. A window that is closed without a connection ends its shell as soon as the tab has one again, unless another tab shows that shell. Log off ends every shell of the desktop. A duplicated tab gets a shell of its own.
7. Files and System Monitor work the same way over REST (`/api/files`, `/api/system`), and every API route needs the session except `GET /api/identity`, setup, sign-in, sign-out and the health check.

### Small pictures for a folder of large ones

Image Viewer's date grid shows the preview a camera stores inside its photo. For a picture without one, such as a screenshot, it asks `GET /api/thumbnails`, which answers a WebP of at most 256 px, turned upright. The path is checked as Files checks it. The server doesn't decode pictures itself: it starts `vipsthumbnail` once per picture, at most two at a time, and ends one that takes 10 seconds or wants more than 256 MiB. The result stays in `~/.cache/imbatranim/thumbnails/` under a hash of the file's path, size and modified time, at most 200 MiB, and what was used longest ago goes first. When no small picture can be made the answer is 404, and the grid shows the file itself. SVG, GIF and files under 64 KiB are shown as they are from the start.

### Linux apps started from the Terminal

A Linux app you start in the Terminal shows its windows in the tab whose
Terminal started it. One running in the foreground (`foot`, without `&`)
ends with its shell when you close the Terminal window, as on any Linux
desktop when a terminal closes (a program that ignores the hang-up, as foot
does, keeps running). The Terminal's
shell is bash, which hangs up its background jobs when it ends: an app
started with a bare `&` ends with the shell too. One started with `nohup`,
`disown` or `setsid` keeps running as long as the desktop does. An app
started from Start lives that long too. While the cover screen is up, the
tab's Linux apps are paused, and they carry on when you uncover the desktop.

### After the tab is closed

Closing the tab leaves the desktop on the server. Its shells and their jobs
run on, so a build finishes. Its Linux apps freeze 30 seconds later and wake
when the tab is back. Nobody can see or hear them meanwhile, and a frozen app
uses no processor time, but one that was playing or downloading stops too.

The server keeps a left desktop for 24 hours (`DESKTOP_KEEP_HOURS`, see
[infrastructure/README.md](../infrastructure/README.md)), then ends all of it.
Log off does that at once. The last 50 notifications that came meanwhile, from
a Terminal's job for example, are in the next tab's bell as unread, each with
the time it was sent and with no toast. They are kept in memory only and go
with the desktop. A sign-in that runs out ends nothing: the desktop
waits for the next one. When the machine already has as many desktops or
shells as it takes, a new one ends the desktop that was left the longest ago,
and never one that is open.

The next new tab, in any browser and on any device, goes on with the desktop
you left last: its windows, the workspace on screen and what runs in it. On a
phone every window fills the screen, and back on the first screen they are
where they were. Two tabs open side by side are two desktops. For an empty
one, log off and sign in again in the same tab. A restart of the server ends
the programs and keeps the windows: apps open again, and a Terminal starts a
new shell in the folder the old one was in.

### X11 apps

Programs that speak only X11, such as `xterm`, open in OS windows like any
other Linux app, through Xwayland. Xwayland comes with the first app you
install that can speak X11 and goes with the last one: about 5 MB more
beside a GTK app such as Firefox, about 420 MB for an X11 app on its own.
Each tab reserves an X display, which its Terminal shells and the apps it
starts from Start get in `DISPLAY`; Xwayland starts when the first X11 app
connects to it and stays until the tab's session ends. Apps that speak both,
Firefox among them, still use Wayland. Text copies to and from an X11 app as
with every Linux app, and an X11 app shows its own mouse cursors.

### Copy and paste with Linux apps

Plain text copies both ways between Linux apps, the rest of the OS and the
computer the browser runs on. Copy in a Linux app as usual and the text is on
the clipboard. To paste into a Linux app, use Ctrl+V, Ctrl+Shift+V or
Shift+Insert: the desktop reads the clipboard first, so the browser asks for
permission (Chrome once for the site, Firefox on every paste). If you refuse,
the app pastes whatever it had copied itself. Images and files don't cross,
and neither does text over 1 MiB.

### Notifications and the session bus

Each tab's Linux apps share a D-Bus session bus of their own, started with
the tab's desktop session and stopped with it. Through it Firefox keeps one
instance (New Window opens a window of the running Firefox), apps open links
in the running browser, and an app's notification, a website's in Firefox
included, shows as an ordinary OS notification titled with the app's name.
Clearing it in the notification centre tells the app, and a click on it runs
what the app gave it to do. One that is sent while no tab shows the desktop
waits for the next tab ([After the tab is closed](#after-the-tab-is-closed)).

### Files that Linux apps ask for

Firefox and GTK 4 apps open and save files through the desktop's own file
dialog. The app asks on the session bus (the FileChooser portal, on the name
that also answers with the desktop's mode and accent), the backend passes the
question to the tab, and the app gets the file's address in the home folder.
An app that asks for several files gets them in one go: choose with Ctrl and
Shift as in Files, or on a touch screen hold a finger on the first one and tap
the others. When the tab goes, or nobody answers for ten minutes, the app is
told that the dialog was cancelled. An app that doesn't ask this way, such as
Mousepad, GIMP or LibreOffice, shows a file window of its own.

## No root, by design

Everything inside the container, the shell you get in Terminal and the process that serves the desktop, runs as `imbatranim`, an unprivileged user created in the image. There is no sudo, and the container is not meant to run as root or privileged. Features that would need root are on the project's rejection list ([corpus/wiki/real-os-gaps.md](../corpus/wiki/real-os-gaps.md)).

## Apps from outside the repo

Settings → Marketplace installs more apps. An app described in [`marketplace/`](../marketplace/README.md) is cloned at a pinned commit, built inside the container and runs in the desktop's own page, so only reviewed code gets there. An app from any other GitHub URL is built and run the same way, but only once the verified list in `marketplace/verified.json` names its commit or the owner trusts it.

## Going deeper

- [adding-an-app.md](adding-an-app.md): the add-on contract, with the steps to add one
- [corpus/wiki/architecture.md](../corpus/wiki/architecture.md): the stack, layer by layer
- [corpus/wiki/os-layering.md](../corpus/wiki/os-layering.md): the three layers and the `system` handle
- [infrastructure/README.md](../infrastructure/README.md): HTTPS, the sign-in and the Browser's second port
- The docs site's [architecture page](../apps/docs/docs/architecture.mdx) and [tour of the desktop](../apps/docs/docs/tour.mdx), plus an API reference generated from the code by `npm run docs` ([apps/docs](../apps/docs/README.md))
