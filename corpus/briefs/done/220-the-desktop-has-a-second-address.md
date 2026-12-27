# Brief 220: The desktop has a second address

**Depends on:** nothing. Not beside 207, which changes the same settings file.

**Builder:** Sonnet: one setting, its three readers, tests and a page of documentation.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23. The owner keeps the container and the way it is served today, and wants Tailscale kept possible
([decisions-sessions-and-weight.md](../../wiki/decisions-sessions-and-weight.md)). Calls marked (planner) are
Claude's. Line numbers are from that day.

## Context

A desktop served through a public tunnel sends every key press out to the internet and back, also when you sit beside
the machine. Measured on 2026-12-23: 30 to 39 ms for a round trip through a tunnel, and 0.8 ms to the same machine on
the local network ([the research](../../wiki/research-weight-and-reach.md)). A second address on a private network,
such as Tailscale's, gives the short way without closing the public one.

Most of it works already. The sign-in's check and the live connections accept a page whose origin has the same host as
the request (`identity.guard.ts`, `isOriginAllowed` in `pty-upgrade.ts:26`). Nothing tests that. The Browser app
doesn't work: its proxy has one origin (`browserProxyOriginOf`, `apps/backend/src/config/env.schema.ts`) and lets one
desktop frame it (`browser-proxy.server.ts:169`).

## Decisions

All settled. None is open.

- **Nothing changes for a machine with one address.** The container, the loopback ports and the proxy in front stay.
- **One new setting** (planner): `EXTRA_ADDRESSES`, a comma-separated list. Each entry is a desktop's origin, and
  after a `|` the origin of its Browser proxy: `https://desk.example.ts.net|https://desk.example.ts.net:8443`. Without
  the second part the Browser app is off at that address and says so, as it does without a proxy today.
- **The request's host picks the entry:** which proxy origin the desktop is told, which one its `frame-src` allows,
  and who may frame the proxy. An unknown host gets the main address's answers.
- **A list, not a wildcard.** The proxied pages' origin must stay apart from every desktop origin, and the schema
  refuses an entry where they are equal.
- **The OS's own sign-in stays at every address.** Tailscale's identity headers are ignored: anything between could
  send them. Each address has its own cookie, so you sign in once per address.
- **No Tailscale in the image.** It runs on the machine and forwards to the loopback ports. That also keeps other
  tools possible: a WireGuard network with your own certificate works the same way.
- **HTTPS is part of the recipe.** On plain http a browser turns off the video decoder, sound from Linux apps and part
  of the clipboard.

## Files you OWN

- `env.schema.ts`, `security-headers.ts`, `main.ts`, `browser-proxy.server.ts`, the browser module's answer with the
  origin, and their specs
- `infrastructure/README.md` and `docs/getting-started.md`: "Reach it over Tailscale"
- `corpus/log.md`

## Files you must NOT touch

- The sign-in, `docker-compose.yml`, `Caddyfile.example`

## What to do

1. Tests that hold what works today: a mutating request, the Terminal's socket, the Linux windows' socket and the
   Marketplace's proxy, each with a second host, and each refused when the origin and the host differ.
2. The setting and its three readers.
3. The page. `tailscale serve --bg --https=443 localhost:8080` and `--https=8443 localhost:8081`, from [the command's
   page](https://tailscale.com/docs/reference/tailscale-cli/serve), which you open first. It says that the machine's
   name ends up in a public certificate log, that `funnel` isn't wanted here, and how to see whether a connection is
   direct or relayed (`tailscale status`).

## Acceptance

- Two names on one machine, through a local Caddy with its own certificates: sign-in, Terminal, a Linux app and the
  Browser app work at both, and a proxied page can't be framed by the other name.
- Without the setting every response header is byte for byte what it was.
- The page says "tested with two names behind Caddy". Whether live connections pass through Tailscale Serve is the
  owner's try, and the page says it is untested until then.
- `npm run check` exits 0. Deploy step: `server`, the owner's, and no change to how it is served.

## Outcome (2026-12-27)

Built. `EXTRA_ADDRESSES` names the desktop's other addresses, each with a Browser proxy of its own. Unset, nothing changes. Ready for deploy
(`server`; no change to how it is served).

- **Two names behind a Caddy with its own certificates:** at each one the sign-in, the Terminal, a Linux app (foot, started from the Terminal) and
  the Browser app on example.com work. Each name starts signed out, so a sign-in at one isn't one at the other.
- **A proxied page can't be framed by the other name.** Chromium showed each proxy's page inside its own desktop's name and refused it inside the
  other's, both ways.
- **Without the setting the response headers are byte for byte what they were:** 27 requests (three hosts, six desktop paths, three proxy paths) to
  this build and to one without the change, all headers but `Date`. Both builds were given the same file times, which `ETag` contains.
- **What already worked has tests now:** a change, the Terminal's socket, the Linux windows' socket and the Marketplace's proxy accept a page
  whose origin is the host it asks, at any address, and refuse one from another address. The first three passed before the change.
- **The Marketplace case was never green on the old code:** it was written to expect 404, and 503 is the right answer, because an app that isn't
  running gets past the origin check and has no server, while a refused origin gets 401.
- **The three readers** (the proxy origin the desktop is told, its `frame-src`, and who may frame the proxy) pick the entry by the request's
  `Host`. The Browser's relay is the fourth: it takes a socket only from the proxy of the same address.
- **The schema refuses more than the brief lists:** besides equal origins, plain http and a path, it refuses a pattern (`*`), a sign-in in the
  address, a name used twice anywhere in the setting or by the main address, and a proxy while `BROWSER_PROXY_PORT` is unset. Its message says
  which entry, and never repeats what was typed in it.
- **Tailscale's headers change nothing:** a test sends three of them, with and without a session.
- **Tailscale Serve itself is untested,** and the page says so. Its commands and the certificate log were read on Tailscale's pages on 2026-12-27.
- **Tests:** 12 cases failed on the old code. Three rules were broken one at a time, and each was seen by a test. `npm run check` exits 0 on the
  merge of this brief's code (`0cf9f5b6`).
