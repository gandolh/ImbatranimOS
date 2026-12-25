# The desktop

The half of ImbatranimOS you see: windows, the Start menu, the taskbar, notifications, themes and Settings. It's a React
page that asks the [server](../backend/README.md) for everything real.

![The desktop: Start opens, the Terminal runs whoami and ls, then File Manager and System Monitor open and are dragged into place](../../docs/images/desktop.gif)

The apps aren't in here. Each one is a package under [`apps/add-ons/`](../add-ons/) or in the
[marketplace](../../marketplace/README.md), and this folder gives it a window and a `system` handle.

## Run it

It starts with the rest of the machine, from the repo root:

```bash
npm install
npm run dev                             # the dev container; the desktop is on http://localhost:5173
npm test -w @imbatranim/core            # unit tests, on your own computer
```

With the dev container up, the browser tests check the desktop at four sizes, two of them phones:

```bash
OS_E2E_PASSWORD=<the dev owner's password> npm run e2e -w @imbatranim/core
```

That password is in [infrastructure/README.md](../../infrastructure/README.md#the-dev-containers-sign-in).

## Where things are

```
src/
  App.tsx            the desktop, put together
  manifest.ts        the list of built-in apps; the only file that may import one
  contract.ts        what an app has to export to get a window
  system/            the handle an app gets: files, network, notifications, its own data
  shared/
    components/      windows, taskbar, Start, search, the task switcher, notifications
    store/           what is open, where, on which workspace, and the look
    registry/        which apps exist, and which app opens which file
  modules/
    auth/            setup, sign-in and the cover screen
    settings/        the Settings app
    linux-windows/   windows of real Linux programs, drawn from the server's pictures
    marketplace/     hosts for installed apps
e2e/                 the browser tests
```

## The one rule

An app never imports the desktop's code. It gets everything through the `system` handle and draws with
[`@imbatranim/ui`](../../packages/ui/). From here it may take types only, and ESLint fails anything else. That is what lets
an app be built, installed and removed without touching the desktop. [index.ts](src/index.ts) is the whole public surface.

## Docs

- [Adding an app](../../docs/adding-an-app.md)
- [Architecture](../../docs/architecture.md): how the desktop, the server and the apps fit together
- [corpus/](../../corpus/index.md): the design system, and why things are the way they are
