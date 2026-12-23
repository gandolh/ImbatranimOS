---
summary: Sources for the weight and reach research (2026-12-23) - each outside page with the claim it carries, our own lines behind each finding, how the numbers were taken, and what was not read or confirmed.
updated: 2026-12-23
---

# Sources: a lighter OS that is quick from anywhere (2026-12-23)

For [research-weight-and-reach.md](research-weight-and-reach.md). Every page was opened on 2026-12-23. Nothing was
installed or run from them.

## Outside

| Claim | Source |
|---|---|
| Tailscale gives a machine HTTPS and forwards to a local port | [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve), [the command](https://tailscale.com/docs/reference/tailscale-cli/serve) |
| Machine names land in a public certificate log | [HTTPS certificates](https://tailscale.com/docs/how-to/set-up-https-certificates) |
| Connections start relayed and are then made direct where possible | [Connection types](https://tailscale.com/docs/reference/connection-types) |
| Mosh: median key 503 ms to nearly none, mean 515 to 173 ms, on 3G | [mosh.org](https://mosh.org/) |
| VS Code: above 30 ms, a preview, off by default | [Terminal advanced](https://code.visualstudio.com/docs/terminal/advanced) |
| Mediabunny's formats and its conversion with a start second | [Formats](https://mediabunny.dev/guide/supported-formats-and-codecs), [converting](https://mediabunny.dev/guide/converting-media-files) |
| The FileChooser portal's calls | [xdg-desktop-portal](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.FileChooser.html) |
| `share_target`: Chrome on Android 76, not Firefox or Safari | [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target) and its compatibility data |
| Firefox reads the machine's memory, not the container's | [Bug 1974582](https://bugzilla.mozilla.org/show_bug.cgi?id=1974582), a commenter, 2025-07-01 |
| `memory.reclaim`, zswap | [cgroup v2](https://docs.kernel.org/admin-guide/cgroup-v2.html), [zswap](https://docs.kernel.org/admin-guide/mm/zswap.html) |
| Core licences | [libretro](https://docs.libretro.com/development/licenses/) |
| Ladybird's alpha | [Its post](https://ladybird.org/posts/alpha/) |
| Omarchy 4: one shell process, driven by events | [Release notes](https://github.com/omacom/omarchy/releases/tag/v4.0.0) |

## Ours

| Finding | Where |
|---|---|
| The ack follows the backend's own socket | `wayland.gateway.ts:319`, `wayland.constants.ts:16` |
| The video's bitrate follows that ack | `Link` in `apps/wayland-host/src/video.rs` |
| At most one frame every 33 ms | `TICK` in `apps/wayland-host/src/main.rs` |
| A second host passes the origin checks | `pty-upgrade.ts:26`, `identity.guard.ts` |
| The Browser's proxy has one origin | `env.schema.ts`, `browser-proxy.server.ts` |
| A shell belongs to one sign-in | `shellKey`, `pty.gateway.ts:302` |
| Only the Terminal keeps something with its window | `saveState`, `Terminal.tsx:91` |

## Not read, not confirmed

- Whether live connections pass through Tailscale Serve. Its pages don't mention WebSockets.
- Late frames on a slow link: read in the code, not reproduced.
- GTK 3's portal switch, and that GTK 4 uses the portal by itself: known, not found on GTK's own pages.
- What Chrome sends as `Origin` for a share from Android.
- How far compressed swap goes with our apps. Meta's 3 to 1 is for its own servers.
- Other private networks (Headscale, NetBird, plain WireGuard) were not compared.
