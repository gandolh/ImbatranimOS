---
summary: The calls on apps from a URL as first built. Sandboxed apps from a URL (2026-10-07) — apps from any GitHub URL, unreviewed, so prebuilt only, an opaque-origin sandboxed frame on the same port, per-window token URLs, notify as the only capability, and consent on every install and update; retired 2026-11-09, when URL apps run natively once trusted.
updated: 2026-12-30
---

# Decisions: sandboxed apps from a URL (2026-10-07)

Split out of [decisions-marketplace.md](decisions-marketplace.md), which has a
200-line cap. Same rule: changing an entry needs an explicit revisit and a
`log.md` entry.


Revisited 2026-11-06: URL apps run natively once verified or trusted ([decisions-app-identity-and-trust.md](decisions-app-identity-and-trust.md)). Retired 2026-11-09 (brief 82): version 1 is refused, and what follows is history.

The owner parked arbitrary-URL installs on 2026-10-06 and asked for them on
2026-10-07. An app from a URL nobody reviewed is treated as **malicious**, not
just buggy. That flips os-layering's threat model for these apps only, and
every call below follows from it.

- **Prebuilt only.** The repo carries the built module; the OS runs no
  install, build or server for it, so code from an unreviewed URL never runs on
  the machine. Rejected: building on install (the repo's scripts and every npm
  dependency would run as the desktop's user with the home volume readable,
  the residual risk the marketplace install (2026-10-06) accepted only because the catalog is reviewed);
  service apps, for the same reason.
- **Same port, opaque origin.** The app runs in
  `<iframe sandbox="allow-scripts allow-pointer-lock">`, and every sandbox
  response also carries the CSP `sandbox` directive, so the document is opaque
  even when opened in a tab. Rejected: a second port like the Browser's
  (2026-10-04). The Browser needs `allow-same-origin` because real sites need
  their storage; these apps don't, and a port costs deploy configuration.
- **The frame's files sit behind a per-window token, not the cookie.** An
  opaque-origin frame gets no `SameSite=Lax` cookie (verified in Chrome:
  `imb_session` withheld, API 401, mutations 403 on `Origin: null`). So
  `marketplace/sandbox/<token>/` is `@Public()`, and the token, 32 random
  bytes minted by an authenticated call, is the authentication. It is revoked
  when the window closes, on uninstall or update, and after 6 hours unused;
  restarts drop them all.
- **The frame's CSP is the network fence**: `default-src 'none'` and `'self'`
  (plus `blob:`/`data:`) for what the app loads. `'self'` carries no
  credentials, as above. CSP doesn't cover two exits, so they are closed
  separately: WebRTC (a peer connection reached an outside STUN server from
  the frame, measured) is removed by the runtime before the app's code runs,
  and DNS prefetching is off (`X-DNS-Prefetch-Control`).
- **Capabilities: `notify` only**, without actions, rate-limited per window,
  plus the always-present window, appearance and events. `fs`, `http`,
  `intents`, `shortcuts` and `schedule` are refused at install by name; each
  can be added later, one at a time, with its own consent text.
- **`imbatranim.json` in the app's repo, and a derived id** (`x-` plus 12 hex
  of the source's SHA-256). Catalog ids may not start with `x-`.
- **GitHub only** (plus `file:` under the test flag). The URL names a branch,
  tag or full commit, or the default branch; the resolved commit is pinned. A
  bare commit must be the tip of an advertised branch or tag: GitHub serves a
  fork's commits through the parent's URL, so any other commit could be an
  attacker's code shown under the genuine repo's name (and id).
  `git ls-remote` runs in an empty folder under `GIT_CEILING_DIRECTORIES`,
  because git otherwise reads the config of a repository around its working
  directory (an `insteadOf` there rewrote the URL in a test).
- **Consent on every install and update**: repo, commit, capabilities and a
  plain warning, before anything is kept.
- **An app cannot hold the screen.** While its window is in the background,
  a transparent shield covers the frame: the first click only raises the
  window, and nothing the frame says can. `focus`/`show` work only while its
  window is in front and its frame has the keyboard;
  `setTitle` and `notify` are rate-limited per window; a second close within
  10 s of a refusal closes without asking; the window is at most 1600×1000 and
  can shrink to 800×600. Without these, a URL app could draw a fake lock
  screen that stays on top and won't close.
- **A page-wide keyboard guard, because Chrome lets a frame take the
  keyboard.** Measured in headless Chrome 150 (a headed Chrome and Firefox are
  not walked): a background frame calling `focus()`
  gets every key the owner types into Notepad, and the page learns only a
  `window` blur, with `activeElement` naming the stale textarea. `inert`,
  `display: none` and the `focus-without-user-activation` policy don't stop
  it, and a plain `focus()` on an element the page already names is a no-op.
  So `keyboardGuard.ts` (one listener for the page) takes the keyboard back
  with `blur(); focus()` to where the owner was, on every page blur that
  leaves focus inside the page. Frames we serve (the sandbox runtime, the
  Browser's host page) report `frame-blur` when their keyboard leaves them,
  which covers a theft from a frame in front, and a URL app's frame is
  blurred when another window comes up over it. An app that takes it twice
  within 10 s is stopped. Verified in Chrome: typing into Notepad and into
  another URL app while a hostile app grabs every 400 ms, every key landed
  where it was typed and the thief was stopped. Rejected: per-frame
  detection from `activeElement` (stale in the real browser, though it
  passes in jsdom).
- **Windows render in a stable DOM order.** They used to be sorted by
  z-index, so raising one moved its DOM node, and a browser reloads an iframe
  whose node moves: a URL app (and the Browser's page) restarted on every
  raise. Each window stacks by its CSS z-index, so DOM order never mattered
  for what is on top.
- **The clone is sized before it is written.** After the fetch and before
  checkout, `.git` and the tree (`ls-tree -r -l`, duplicates counted) must be
  under 512 MB and 20 000 entries; a tiny pack can otherwise expand to
  hundreds of MB on the home volume before consent.
- **Module workers run as classic workers that `import()` the module.**
  Chrome refuses a module worker whose script is a blob from an opaque origin;
  the runtime's shim holds messages until the module has run.

**Residual risks, accepted.**
- A frame can navigate itself; its own CSP cannot stop that. The desktop's
  `frame-src` does (`'self'`, plus the Browser's proxy origin when it is on),
  which is why widening `frame-src` would open an egress path. The proxy is
  not one: its relay wants a session and the proxy's own Origin, and a
  sandboxed frame has neither (and cannot register the proxy's service
  worker). So a navigation reaches only this machine's servers.
- Chrome may run the frame in the desktop's process, so an app that spins
  forever can still freeze the tab.
- The fetch itself is bounded only by its 5-minute timeout; `.git` is
  measured after it. The owner is the one pasting the URL.
- Firefox is not walked; Chrome is. Firefox's SameSite rules for an opaque
  frame may differ, and CORS plus the Origin check are the backstop there.
