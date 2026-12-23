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
