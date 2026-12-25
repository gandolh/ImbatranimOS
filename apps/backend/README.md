# The server

The half of ImbatranimOS that runs in the container. It serves the desktop's files, checks who is signed in, and does the
real work behind every window: files, shells, processes, Linux apps.

It's a NestJS app on SQLite. In production it is the only program you talk to: the desktop and the API share port 8080.
The [main README](../../README.md) says how to run the whole thing.

## Run it

It starts with the rest of the machine, from the repo root:

```bash
npm install
npm run dev                        # the dev container; this server is on 3001 inside it
npm test -w backend                # unit tests
npm run test:e2e -w backend        # the whole server, over HTTP
```

Both test commands run on your own computer, without the container. For why development happens in one, see
[getting-started.md](../../docs/getting-started.md#develop).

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

| Area | Modules |
|---|---|
| The owner and the session | `identity`, `local-identity`, `auth` |
| What an installed app may do | `app-identity`, `app-data` |
| Files | `files`, `archive`, `backup` |
| Programs | `pty` (the Terminal's shells), `linux-apps`, `wayland`, `system`, `logs` |
| Behind one app each | `browser`, `calendar`, `clock`, `git`, `sticky-notes`, `http-proxy` (the REST Client) |
| The desktop's own | `prefs`, `schedule`, `marketplace` |

## Three rules

1. **Every route needs a session.** A guard covers all of them, and a route opts out with `@Public()`. Only setup, sign-in,
   sign-out and the question "who am I?" do.
2. **WebSockets check the session themselves,** when the connection opens. The guard doesn't see them.
3. **A program started here gets a cleaned environment** from `child-env.ts`, so a shell can't read the server's secrets.

## Docs

- [Architecture](../../docs/architecture.md): what happens when you open the Terminal, step by step
- [infrastructure/README.md](../../infrastructure/README.md): the settings for a real machine, and HTTPS
- [corpus/](../../corpus/index.md): why things are the way they are
