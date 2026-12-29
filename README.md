# ImbatranimOS

A small Linux computer whose screen is a browser tab. It runs in one Docker container, with a shell, files and processes of its own, and you use it through a desktop with windows and a Start menu, from a computer or a phone.

<p align="center">
  <img src="docs/images/desktop.gif" width="100%" alt="The desktop over a wallpaper of sunset hills. Start opens with every app from A to Z and three recent files. A Terminal runs whoami, which prints imbatranim, and ls, which lists the home folder. Then File Manager and System Monitor open from their icons, and each window is dragged into place">
</p>

**Status:** Personal project in daily use, still changing. The [status page](corpus/wiki/status.md) says what was built when, and what still waits for a deploy. The owner's machine runs on a host of its own, and it has a single owner, so a visitor sees only the sign-in screen there. Yours takes the three commands below.

The name is a joke: *îmbătrânim* is Romanian for "we're getting old".

## What it does

- **A terminal** on the container, as a normal user without `sudo`.
- **Your files**, in a home folder that survives an update. The icons on the desktop are files of its `Desktop` folder, and a backup is one download.
- **A desktop that waits for you.** Close the tab and your shells run on. For 24 hours the next tab, on any device, continues with the same windows, and the bell holds what you missed. Linux programs pause until you are back.
- **Linux programs** such as Firefox, installed from Nix's packages in Settings. Each runs in an ordinary window, and Firefox and GTK 4 apps open and save through the desktop's own file dialog.
- **16 apps**: File Manager, Notepad, a code editor, a diff tool, Paint, a media player, a calendar, System Monitor and more. One is a browser that loads pages from the machine, not from the computer you sit at.
- **More apps from the Marketplace**: an [office suite with CAD, two games, a to-do list, a Git window](https://github.com/gandolh/imbatranim-apps), or an app from a GitHub repository that you trust.
- **Phones**: big touch targets, one window at a time, Start as a full screen.

Other web desktops keep everything inside the browser tab. Here the tab is only the screen, and the work goes on after you close it. It has one owner: no other accounts, and no two-factor sign-in.

## Screenshots

Firefox, running on the machine, with a Terminal in front of it that finds its process:

![Two windows on the desktop. Firefox shows a page about a community garden, opened from the home folder. The Terminal in front lists that page in Sample folder and finds Firefox among the running processes](docs/images/linux-apps.webp)

| Terminal | File Manager |
|---|---|
| ![A terminal window: whoami prints imbatranim, ls and cat show the demo files, and ps lists the seven processes of the container](docs/images/terminal.webp) | ![File Manager on the home folder, with notes.txt selected and its text in the preview on the right](docs/images/files.webp) |
| **System Monitor** | **Marketplace** |
| ![System Monitor with bars and graphs for processor, memory, swap and disk, then uptime, load and network totals](docs/images/system-monitor.webp) | ![Marketplace in Settings: a field for a GitHub address, then the catalog with Accessories, Developer, Games and Hollow, each with an Install button](docs/images/marketplace.webp) |

On a phone: the desktop, Start, and the same Firefox and Terminal, carried on after their tab on the computer was closed:

<p align="center">
  <img src="docs/images/phone-desktop.webp" width="260" alt="The desktop on a phone: app icons in three columns above a taskbar">
  <img src="docs/images/phone-start.webp" width="260" alt="Start on a phone: a search field, six pinned apps, three recent files and the start of the list from A to Z">
  <img src="docs/images/phone-windows.webp" width="260" alt="The windows sheet on a phone. It lists Firefox with the community garden page and a Terminal, both still open from the computer">
</p>

The files in the pictures are invented. [How each picture was made](docs/images/shots.md).

## How it works

A server in the container (NestJS) sends the desktop and answers its requests on one port. The desktop is a React app that draws the windows in your browser, so what travels is data and not pictures of a screen. Only the window of a Linux program is sent as images. Every app is its own package and reaches the machine through the desktop. [docs/architecture.md](docs/architecture.md) goes further.

## Run it locally

You need Docker with Compose. There is no ready-made image, so the first start builds one, which takes a few minutes. Without Docker it can run [as a service on Debian or Ubuntu](docs/getting-started.md#run-it-without-docker).

```bash
git clone https://github.com/gandolh/ImbatranimOS.git
cd ImbatranimOS
docker compose -f infrastructure/docker-compose.yml up imbatranimos
```

Open <http://localhost:8080> and choose a name and a password of at least 10 characters. Only your own computer can reach it until you [put it on the internet](infrastructure/README.md).

[docs/getting-started.md](docs/getting-started.md) has the rest: running it without Compose, working on the code, and the tests.

## Project layout

| Path | What lives there |
|---|---|
| `apps/core` | The desktop: windows, Start, sign-in, Settings |
| `apps/add-ons/` | One package per app |
| `apps/backend` | The server: shell, files, backup, marketplace |
| `apps/wayland-host` | The part in Rust that shows the windows of Linux programs |
| `apps/docs` | The documentation site |
| `packages/` | `@imbatranim/ui`, the parts that apps are built from |
| `infrastructure/` | The Dockerfile, the Compose file and the notes on HTTPS |
| `marketplace/` | The catalog of apps to install |
| `corpus/` | The project's wiki and work log |

## Docs

- [docs/](docs/README.md): setup, architecture, backup and a lost password, adding an app
- [infrastructure/README.md](infrastructure/README.md): HTTPS and the sign-in
- [marketplace/README.md](marketplace/README.md): what an app needs to be installed from here
- [apps/docs](apps/docs/README.md): the documentation site, with an API reference made from the code
- [corpus/index.md](corpus/index.md): decisions, status and history

## License

[AGPL-3.0-only](LICENSE). If you run a changed version for other people over a network, you have to offer them its source.
