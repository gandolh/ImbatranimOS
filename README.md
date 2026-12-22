# ImbatranimOS

A small Linux computer whose screen is a browser tab. One Docker container runs Alpine Linux with a real shell, real files and real processes, and you use it through a Windows-style desktop in any browser, on a computer or a phone. It is for anyone with Docker who wants a small computer of their own in a tab. It opens only on the computer that runs it until you publish it to your network or put a proxy in front ([docs/getting-started.md](docs/getting-started.md#where-it-runs)).

<p align="center">
  <img src="docs/images/desktop.gif" width="100%" alt="The ImbatranimOS desktop in its default theme, Apricot, over a sunset-hills wallpaper: Start opens wide, with every app from A to Z on the left and pinned apps and three recent files on the right; a Terminal opens and runs whoami, which prints imbatranim, and ls, which lists the home folder; then File Manager and System Monitor open from their desktop icons and each window is dragged into place">
</p>

**Status:** v1, declared on 2026-10-07; a personal project in daily use, still changing. The images show `main` on 2026-12-06. The project wiki records the redesign of 2026-11-13, the two themes, the Linux apps and the desktop folder as built but not deployed yet. The owner's machine runs on the production site at `/imbatranim-os/`, but it has one owner, so all you will see there is the sign-in screen. Run your own with the three commands below.

The name is a joke: *îmbătrânim* is Romanian for "we're getting old".

## What it does

- Gives you a real shell in the Terminal app: a PTY on the container, running as the unprivileged `imbatranim` user.
- Opens the container's actual home folder in Files. It lives in a Docker volume, so it survives rebuilds, and Settings → Backup downloads it as one archive.
- Keeps the desktop in `~/Desktop`: its icons are launchers, folders and files you can open, drag into a folder, rename or move to the Trash. Four workspaces switch with Ctrl+1 to 4.
- Shows the container's real CPU, memory, disk and processes in System Monitor.
- Comes with 16 apps besides Settings: Notepad, a Monaco code editor, a diff tool, Paint and more. The Browser app fetches pages from the machine, not from the browser you are sitting at.
- Installs more from the reviewed catalog in [`marketplace/`](marketplace/README.md): Docs, Sheets, Slides, a PDF reader and a 2D CAD app come with Office, Minesweeper and Solitaire with Games, Todo and Bookmarks with Accessories, and Git and a REST client with Developer. Hollow, a simulation of a small town, is an entry of its own. Any GitHub repository can install an app too, once the app is verified or you trust it.
- Runs Linux desktop programs such as Firefox in ordinary windows. You install them with Nix from Settings → Linux apps, without sudo; a Wayland host in the container draws them and the tab shows the pixels.
- Fits a phone: below 600 px wide the taskbar is 56 px tall with 48 px touch targets, windows open maximized and Start becomes a full-screen sheet.

Web desktops such as daedalOS run entirely in the tab and keep their files in browser storage. Here the tab only draws the screen; the files, the shell and the processes belong to a Linux machine you own. It has one owner and no other accounts, no sudo, and no two-factor sign-in.

## Screenshots

| Terminal: a shell inside the machine | Files: the home folder |
|---|---|
| ![Terminal window: whoami prints imbatranim, pwd prints /home/imbatranim, ls and cat notes.txt show the demo files, and ps lists only the shell and ps itself, both owned by imbatranim](docs/images/terminal.webp) | ![File Manager on the home folder showing Desktop, Projects, Sample folder and notes.txt, with notes.txt selected and its text in the preview pane](docs/images/files.webp) |
| **System Monitor: live numbers from the machine** | **Marketplace: the catalog, and installs from a URL** |
| ![System Monitor overview: CPU, memory, swap and disk bars with live graphs, plus uptime, load and network totals](docs/images/system-monitor.webp) | ![Settings, Marketplace section: a field for a GitHub URL, then the catalog: Accessories, Developer and Games with two apps each, and Hollow, each with an Install button](docs/images/marketplace.webp) |

On a phone, the desktop and Start:

<p align="center">
  <img src="docs/images/phone-desktop.webp" width="260" alt="The desktop on a phone: app icons in a three-column grid over the sunset-hills wallpaper, above a taskbar with Start, search, the workspace button, volume, notifications and the clock">
  <img src="docs/images/phone-start.webp" width="260" alt="Start as a full-screen sheet on a phone: a search field, six pinned apps, three recent files, the start of the A to Z list, and Cover screen and Log off at the bottom">
</p>

## How it works

A NestJS server inside the container serves the React desktop and the API on one port. The desktop (`apps/core`) draws the windows, the Start menu and the taskbar; each app is its own package under `apps/add-ons/` and reaches the machine through a `system` handle the desktop gives it. The Terminal streams a node-pty shell over an authenticated WebSocket, Files and System Monitor call the REST API, and every route outside sign-in needs the owner's session. The server sends data, not pixels; the one exception is a Linux app's window, which the Wayland host (`apps/wayland-host`) draws and the backend relays to the tab as images. More in [docs/architecture.md](docs/architecture.md).

## Run it locally

Requires Docker with Compose. Everything is built from this repository; there is no published image.

```bash
git clone https://github.com/gandolh/ImbatranimOS.git
cd ImbatranimOS
docker compose -f infrastructure/docker-compose.yml up imbatranimos
```

Then open <http://localhost:8080>. The first visit asks you to set up the machine: pick a name and a password of at least 10 characters. There is no default password.

For development, the tests and the dev container's sign-in, see [docs/getting-started.md](docs/getting-started.md). To put it behind HTTPS, see [infrastructure/README.md](infrastructure/README.md).

## Project layout

| Path | What lives there |
|---|---|
| `apps/core` | The desktop: shell, window manager, sign-in, Settings |
| `apps/add-ons/` | One package per app: Terminal, Files, Notepad and the rest |
| `apps/backend` | The NestJS API: shell, files, system stats, backup, marketplace, Linux apps |
| `apps/wayland-host` | The Wayland host in Rust that shows Linux apps' windows in the tab |
| `apps/docs` | The documentation site, built from `corpus/` and the code |
| `packages/` | `@imbatranim/ui`, the kit apps are built with |
| `infrastructure/` | Dockerfile, compose file, Caddy example, HTTPS and sign-in notes |
| `marketplace/` | The catalog of installable apps |
| `corpus/` | The project wiki: decisions, status, work specs |

## Docs

- [docs/](docs/README.md): setup, architecture, backup and a lost password, adding an app, and how the images here were made
- [infrastructure/README.md](infrastructure/README.md): HTTPS, the sign-in, the Browser's second port
- [apps/docs](apps/docs/README.md): the documentation site's source, with a tour of the desktop and an API reference generated from the code (`npm run docs`)
- [Project wiki](corpus/index.md): decisions, status and the log of how it was built

## License

[AGPL-3.0-only](LICENSE). If you run a modified version as a network service, you must offer its source to the people who use it.
