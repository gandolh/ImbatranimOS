# The ImbatranimOS backend

The NestJS server behind the desktop. The terminal is a real login shell, and the file routes read and write real
files. The routes are under `/api`. A global guard refuses a call without a session unless the route is marked
`@Public()`, and WebSocket connections go through the same session check.

## The modules

- Sign-in: `IdentityModule` holds the owner's sign-in and the guards. `AppIdentityModule` hands out the tokens that say
  which app is calling, and records the files each running copy was given.
- Files: `FilesModule` keeps every path inside its root folder and has the Trash and the recent files. `ArchiveModule`
  lists, extracts and makes archives. `GitModule` runs git in a folder. `BackupModule` sends the home folder as one
  archive and restores it.
- The machine: `PtyModule` runs the terminal's shells. `SystemModule` reads the load and the processes, and can end a
  process. `LogsModule` keeps the system log.
- Programs: `MarketplaceModule` installs apps and runs their servers. `LinuxAppsModule` installs Linux apps from Nix,
  and `WaylandModule` carries their windows to the browser tab.
- The network: `BrowserModule` has the Browser's proxy and its encrypted profile. `HttpProxyModule` sends an HTTP
  request for the owner and returns the answer.
- What apps store: `PrefsModule` keeps settings and `AppDataModule` gives each app its own folders. `CalendarModule`,
  `ClockModule` and `StickyNotesModule` keep events, alarms and notes in the database. `ScheduleModule` records which
  reminders a tab has already announced.
- Shared: `ConfigModule` checks the environment at start. `DbModule` opens the SQLite database and brings it to the
  newest schema. `UpgradeRoutesModule` finds the module that owns a WebSocket path.

## Where things are

```
src/
  main.ts                 starts the server: headers, the /api prefix, /health
  app.module.ts           the list of modules
  config/env.schema.ts    every setting, with its default; a bad one stops the start
  db/                     the SQLite file and its migrations
  child-env.ts            what a program started here may see of the server's environment
  modules/<name>/         one folder per area
test/                     the end-to-end tests
```

A program that the server starts gets its environment from `child-env.ts`, so a shell can't read the server's secrets.

The commands to run it are in the README at the root of the repository.

## The reference

Modules has a page for each module, and the menu lists its controllers and injectables under it. A controller's page
describes its routes. Classes holds request bodies, errors and helpers, and Miscellaneous holds the functions, types and
constants outside a class. A class's page names its source file, and its Source tab shows the code. Documentation
coverage shows what still has no description.
