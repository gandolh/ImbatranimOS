# Log

## [2026-07-16] decision | Architecture locked after research + grilling session

Researched four paths (MS-DOS base, Windows debloat wizard, Ubuntu/Arch
remix, from-scratch) and grilled every branch. Locked: minimal Ubuntu LTS
base, LXQt on X11 for v1 (labwc/Wayland + custom shell as v2 path),
Flatpak/no-snap, ~10-app curated preinstall, ISO-releases-only updates,
scripted debootstrap + live-build with local-only runs (no CI), Calamares,
visible branding + custom Qt Welcome app, friend-install bar as the v1
finish line. Full record in [wiki/decisions.md](wiki/decisions.md).

## [2026-07-16] maintenance | Corpus bootstrapped

Created the corpus skeleton (CLAUDE.md, index, routing, lint, wiki spine)
and seeded the wiki from the session's findings. Repo was empty before this.

## [2026-07-16] decision | Build-tech grilling: pipeline, language, versions, theming, host

Second grilling session resolved every technical unknown: hand-rolled
4-step pipeline (debootstrap/chroot/mksquashfs/xorriso) with AnduinOS as
reference; **build.c on tsoding's nob.h** driving versioned `.sh` chroot
steps (hybrid shape); **Ubuntu 26.04 LTS** (LXQt 2.3/Qt6/Kvantum); SDDM +
PipeWire + NetworkManager; theming = forked Fluent skeleton + ImbatranimOS
identity layer (from-scratch identity considered, deferred — same shape as
the labwc deferral); Welcome app in QML; KDE Discover Flatpak-only;
**privileged Docker on WSL2** as build host with Hyper-V VM fallback.
Details in [wiki/decisions.md](wiki/decisions.md); resolved items cleared
from [wiki/open-questions.md](wiki/open-questions.md).

## [2026-07-16] decision | Product/UX grilling: layout, identity, boot, updates, distribution

Third grilling closed every documentation gap: Win7-classic layout in
modern flat (not Aero), desktop icons + Win-key + Windows shortcuts,
2GB-with-zram floor (4GB rec), hybrid UEFI+BIOS ISO, Secure Boot via
Ubuntu shim, dual-boot supported, notify+one-click updates, English-only
v1, VLC, B&W retro-simple identity with parameterized accents (mockup
pick inside brief 03), semantic versioning, build-from-source
distribution (clone + build, ISO in dist/), Welcome app = tour + status
check. Full record in [wiki/decisions.md](wiki/decisions.md).

## [2026-07-16] todo | Briefs 01-07 filed — the complete v1 path

Filed seven briefs decomposing v1: 01 build-scaffold, 02
desktop-experience, 03 identity-theming, 04 app-layer, 05 installer, 06
welcome-app, 07 v1-release. Dependency order and one-liners in
[wiki/status.md](wiki/status.md). scaffold-iso-build todo marked promoted
into brief 01.

## [2026-07-16] done | Brief 01 (partial) — pipeline proven, then superseded mid-flight

Before the pivot landed: the gate smoke test PASSED (debootstrap + chroot
+ mksquashfs inside privileged Docker on WSL2 — durable finding, WSL2 is a
viable root-build host), Ubuntu 26.04 codename verified as `resolute`,
nob.h v3.9.0 vendored, build.c compiled clean (-Wall -Wextra), the signed
shim chain extracted (26.04 quirk: MokManager ships as plain mmx64.efi),
tool image built, full ISO build started and was interrupted by the pivot.
Code deleted uncommitted by explicit user choice — this entry is the record.

## [2026-07-16] decision | THE PIVOT — from installable ISO to web-OS-in-a-container

Fourth grilling. ImbatranimOS is now a real Alpine-based Docker container
whose entire GUI is a React web desktop ("B: real OS, browser = screen" —
real PTY terminal, real FS, real processes). Locked: Docker runtime;
NestJS backend (fork reuse over Go's smaller image); fork of
`<owner>/minimal-web-desktop` as the frontend/backend base; internet-
exposable with proper auth day 1 (single user, sessions + password, TOTP
option); shell as `imbatranim` with NO sudo; volume-backed /home; v1 apps
= terminal/files/system-monitor + notes/todo/bookmarks/notepad; identity
carryover (Win7-classic, B&W + accent); friend-run bar replaces
friend-install bar. ISO-era decisions superseded — compressed record kept
in [wiki/decisions.md](wiki/decisions.md).

## [2026-07-16] maintenance | Corpus rewritten for the web-OS era

Wiki spine rewritten (overview, architecture, decisions, status,
open-questions, CLAUDE.md invariants, routing). Briefs 01–07 moved to
superseded/ with top notes; briefs 08–15 filed covering the whole v1 path:
fork-bootstrap → container-image → auth → {terminal, files, monitor} →
reskin → v1-release. ISO-era files deleted from the working tree.

## [2026-07-16] decision | Brief 08 grilled — fork recon + layout/container/metadata calls

Inspected minimal-web-desktop (main): layout apps/frontend + apps/backend
+ infrastructure/, 2 containers (:5173/:3001), bind-mount ../data, and it
ALREADY ships xterm + a service-launcher, plus its own corpus/CLAUDE.md/
.agents/UBIQUITOUS_LANGUAGE.md. Grilling resolved: (1) keep fork's apps/
layout, update our architecture.md to match; (2) container = ONE
multi-stage Dockerfile, dev target (Nest+Vite HMR, 2 ports) / prod target
(Nest serves statics, 1 port, slim) — amends decision 09's one-port rule
to mean prod-only; (3) import code only, drop the fork's corpus/CLAUDE/
.agents/UBIQUITOUS_LANGUAGE (ours is source of truth), mine for facts
first; (4) xterm terminal already exists — brief 08 investigates the
backend PTY reality and adjusts brief 11's scope, does not rebuild blind.
Briefs 08 + 09 rewritten with these; architecture.md + decisions.md updated.

## [2026-07-16] done | Brief 08 — fork imported, pruned, dev loop verified

Imported apps/ + infrastructure/ from minimal-web-desktop (upstream
1a72385, clean copy). Pruned docker-desktop + service-launcher (FE) and the
docker + services modules (BE) + orphaned dockerode. Both apps typecheck +
build clean; node-pty native loads; dev loop smoke-tested (backend
/health + /api/todos, DB inits at configured path, Vite HMR serves).
Load-bearing findings folded into wiki: fork's "terminal" is an HTTP
command-runner not a live PTY (brief 11 stays real work, adjusted); fork
has ZERO auth (brief 10 greenfield); frontend deps split across
apps/package.json + apps/frontend/package.json; file-manager/notes overlap
brief 12. Committed to main in 3 commits (pivot corpus, raw import, prune).

## [2026-07-16] done | Brief 09 — dual-mode container image (desktop+API on one port)

One multi-stage infrastructure/Dockerfile: deps → builder → proddeps → prod
+ dev targets. Backend gained a conditional ServeStaticModule (prod serves
the built desktop on the API port, excludes /api + /health, SPA fallback);
prod frontend built same-origin (VITE_API_URL=/api). imbatranim user uid
1000 (default node user dropped), volume /home/imbatranim, idempotent
entrypoint. Verified: one-port desktop+API, unprivileged user, todo
survives container recreate on the volume, better-sqlite3 + node-pty load
in-image. Compose: prod service + dev profile (bind-mount + HMR, 2 ports).

REVISIT FLAGGED: prod image is 364 MB (cut from 657 MB by dropping the
frontend's hoisted node_modules from runtime + stripping native build
intermediates), over the ~150 MB target and the 200 MB tripwire. Backend-
language decision (NestJS vs Go) is up for a user revisit; recorded in
wiki/open-questions.md + status.md, not silently resolved.

## [2026-07-16] decision | Image-size revisit resolved — keep NestJS, retire 150MB target

User revisited the 364 MB prod image (brief 09 tripwire). Decision: keep
NestJS (fork reuse >> image bytes for a run-once container), retire the
~150 MB target / 200 MB tripwire as unrealistic for Node+Nest, set a new
bar of ≤~400 MB image with cold-start + idle RAM as the real "lightweight"
measure (recorded in brief 15). Amended in wiki/decisions.md.

## [2026-07-16] todo | Brief 16 filed — Turborepo integration

Filed briefs/done/16-turborepo.md: convert the
repo to a real npm workspace (root package.json + single lockfile; today there
are THREE independent npm ci roots — apps/, apps/backend, apps/frontend — and
apps/package.json looks vestigial from the fork), add turbo.json pipeline
(build/lint/test/dev), adapt infrastructure/Dockerfile install+build layers.
Layout stays locked per decisions.md.

## [2026-07-16] decision | Brief 16 grilled — turbo design locked

Grilling closed four branches: npm workspaces (not pnpm/bun); prod image
stays backend-only via `npm ci --omit=dev --workspace=backend` (not turbo
prune, not root ci); `turbo dev` replaces the dev CMD `&`-shell; local
cache only (no remote cache/CI — revisit with brief 15). Code check found
apps/package.json is PARTIALLY load-bearing: frontend resolves tailwindcss
+ @tailwindcss/vite from apps/node_modules (phantom deps) — brief now
rehomes those two and drops the three unused. Brief 16 rewritten as the
complete spec; build deferred.

## [2026-07-16] todo | Brief 17 filed — backend / core / add-ons restructure

Filed briefs/done/17-os-restructure.md:
user-requested split into backend, core (desktop + main OS functions), and
add-ons with one directory per app. Flags an explicit revisit of the locked
"keep the fork's repo layout" decision (amend decisions.md when it lands)
and the interplay with brief 16's workspace/Dockerfile paths (sequencing to
be grilled). Ungrilled — open questions recorded in the brief.

## [2026-07-16] decision | Brief 17 grilled — restructure design locked

Grilling closed the open branches: roots at apps/{backend,core,add-ons/<app>};
ONE WORKSPACE PACKAGE PER ADD-ON (@imbatranim/<app> — user chose stronger
than the folders+lint option); add-ons are frontend-only (backend modules/
tree untouched, seam = HTTP API); core roster = shell + auth + settings,
every windowed app is an add-on (terminal/files/monitor from briefs 11-13
will land as add-ons). Core is the Vite host; apps/core/src/manifest.ts is
the single composition root allowed to import add-ons — this inverts
today's backwards seam (registry + command sources statically import
modules). Sequencing: brief 16 (turbo) first. Brief 17 rewritten as the
complete spec; build deferred.

## [2026-07-17] done | Brief 10 built — auth lands, the OS has a lock

Auth is live end-to-end: single-user credential store in SQLite (argon2id),
httpOnly `imb_session` cookies (SHA-256 stored server-side), first-run
password wizard (no default password ever), optional TOTP (QR enroll in
Settings), per-IP login throttle with backoff, and a global NestJS guard —
every REST route 401s without a session except @Public() auth routes. WS
upgrades get `SessionService.validateFromRequest` via the `ws-auth` barrel
(consumed by brief 11). Frontend: AuthGate gates the whole desktop behind
LockScreen/FirstRunWizard. HTTPS open question RESOLVED: reverse-proxy TLS
(Caddy), recipe in infrastructure/README.md; cookies get Secure via
COOKIE_SECURE/TRUST_PROXY env switches. 32 unit + 11 e2e tests green.
Caveat: argon2-on-Alpine docker build verified by analogy, re-verified in
brief 15's security pass.

## [2026-07-17] done | Brief 11 built — a real terminal, the old repl absorbed

Streaming WS PTY bridge at `/api/pty`: node-pty login shell per socket,
cookie-session auth at upgrade (unauthenticated → 401), resize→SIGWINCH,
WS backpressure so output floods can't kill the tab, revoked sessions kill
their PTYs within 30s. Frontend Terminal (xterm + fit) replaces the
repl-interpreter UI; registry entry is now `terminal`, multi-instance (two
windows = two shells, verified by PID in e2e). The fork's config-based
`repl` module (HTTP command-runner) is deleted — absorbed by the real
terminal, resolving that open question. 17 unit + 3 e2e tests.

## [2026-07-17] done | Brief 12 built — the real filesystem in a window

`files` module extended with a `home` root over the actual home dir;
full REST surface (list/stat/content/download/upload/mkdir/move/copy/
delete) behind the global auth guard. Path jail is defence-in-depth
(percent-decode loop, NUL reject, absolute re-root strip, lexical
containment, realpath symlink verification incl. not-yet-existing
targets) — refusals proven by tests (`../../etc/passwd`, `%2e%2e`,
`%252e`, symlink-out). Binary upload/download round-trips byte-equal.
file-manager UI: tree + list panes, context menu, drag-drop upload,
notes→notepad open intent (also killed the old cross-module store import).
Resolves the files-vs-file-manager/notes reconciliation question: extend,
no duplication; notes module untouched and now rides the hardened service.

## [2026-07-17] done | Brief 13 built — live vitals, and the app-install stance

System Monitor lands: real CPU% (delta cache), memory, home-volume disk,
process table (pid/uid/cpu/mem via ps), About panel (hostname, kernel,
uptime, IMAGE_VERSION), and a kill endpoint hard-scoped to the server
process's own uid (/proc/<pid>/status check; 403 otherwise) with a signal
allowlist — 8 unit tests incl. an unmocked /proc self-read, plus a live
smoke test against the real host. Frontend polls at 1.5s via react-query.
The "app install without sudo" open question is RESOLVED for v1 and
recorded in decisions.md: the Linux side is fixed at image build; adding
apps means adding web-app modules to the desktop registry.

## [2026-07-17] done | Brief 14 built — ImbatranimOS looks like itself

The Win7-classic B&W identity is on screen: bottom taskbar with running-
window buttons and a live tray clock, start button wearing a new geometric
hourglass mark ("îmbătrânim" = we age), compact start menu with the app
list + Lock/Log off, flat near-black/off-white window chrome with an
accent focus tick, themed lock screen/first-run wizard, token-driven xterm
theme. Dark is the shipped default; Space Grotesk + Inter kept. One
parameterized accent var with 4 Settings presets; crimson #c0263a ships as
the PROVISIONAL default (recommended: distinctive vs OS-blue cliché, best
white-on-accent contrast ~6.5:1) — the accent open question stays open
until the user picks from the live desktop. No fork branding remains.
Browser-verified; builds clean.

## [2026-07-17] progress | Brief 15 engineering slice — hardened, measured, stamped

Security pass: route-by-route enumeration + live container probes found NO
auth bypasses (unknown /api/* is 404 JSON not SPA, HEAD hits the guard,
PTY upgrade fails closed on odd paths); FS jail re-reviewed adversarially
— solid, +4 traversal unit tests; multipart filename traversal verified
harmless (busboy basenames + jail backstop). Fixes: over-cap upload now a
clean 413; leftover repl_configs table dropped; dependency-free security
headers (nosniff, frame DENY, no-referrer, CSP tuned to the real build;
HSTS left to Caddy). Backend tests 73 unit + 29 e2e. README rewritten as
the product page (honest no-reset-flow FAQ); everything stamped 1.0.0
(package.jsons, compose imbatranimos:1.0, OCI labels, IMAGE_VERSION).
REAL prod container verified: argon2-on-Alpine WORKS (question closed),
full curl auth flow correct, headers live. Numbers: image 382 MB (≤400 ✓),
cold start 1.42 s, idle RAM 41.3 MiB — "lightweight" receipt recorded.
npm audit triage (nothing applied, lockfiles untouched): bump
@nestjs/platform-express (patched multer DoS) and axios (frontend,
runtime); vite/build-chain items dev-only. Brief 15 stays in todo/ —
remaining acceptance is human-gated: friend-run QA, VPS+HTTPS deploy,
accent final pick, dep bumps, git tag v1.0.

## 2026-07-17 — Brief 16 (turborepo) landed

npm workspaces + turbo 2.10.5, commit `15ae437`. One root lockfile
replaces the three per-dir installs; `apps/package.json` deleted —
tailwindcss + @tailwindcss/vite rehomed to frontend devDeps, the three
unused deps (react-router, react-hook-form, xterm) dropped as decided.
Root `npm run build/lint/test/format:check/dev` via turbo; FULL TURBO
cache hit verified. Dockerfile: one `npm ci` at /app, `npx turbo build`,
proddeps `npm ci --omit=dev --workspace=backend`; prod image 385 MB
(zero frontend deps confirmed), health 200 ~1.1 s; compose dev = Nest
watch + Vite HMR under `npx turbo dev`. Two decisions made while
landing: (1) turbo `envMode: loose` — strict mode filtered runtime env
(DB_PATH etc.) from tasks and crashed Nest in the dev container;
(2) prettier pinned exactly 3.8.3 in both apps — the regenerated
lockfile pulled 3.9.5 which reformats ~30 files. Found + fixed in
passing: dev image never copied entrypoint.sh (pre-existing; container
could not start). Found, NOT fixed (src off-limits): frontend eslint
errors + backend never prettier-clean → todos/lint-format-debt.md.
Fresh `npm audit`: 0 vulnerabilities at the new lockfile — the brief-15
audit-triage item is effectively closed by the dep refresh.

## 2026-07-17 — Brief 17 (restructure) landed

apps/{backend, core, add-ons/*}, commit `63876e9`. apps/frontend became
apps/core (shell + auth + settings + Vite host, published as
@imbatranim/core via a deliberate public-surface barrel); SEVEN windowed
apps extracted to workspace packages under apps/add-ons/ (the grilled six
plus system-monitor, which landed via brief 13 after the spec was
written — the roster decision covers it). The dependency direction is
inverted for real: add-ons export manifests (AppConfig + optional
commandSources), core/src/manifest.ts is the single composition root
that may import @imbatranim/* (eslint no-restricted-imports enforced in
BOTH directions, proven by deliberate violations), and the old
registry.tsx is a re-export shim so shell consumers didn't churn.
bookmarks/recent-files palette sources moved into their add-ons;
recent-files now delivers the opened path as an intent via openApp (the
shell-owned version opened an empty window). Verified end-to-end in a
real browser (agent-driven): wizard → login → all 8 apps open, live PTY,
add-on bookmark results in the palette; built CSS byte-identical.

Two significant finds: (1) REAL BUG, pre-existing — the taskbar Tray
typed /api/system/stats as {cpu: number, ramUsedGb…} but the API returns
{cpu:{percent,cores}, memory:{…}}; the desktop white-screened after
login on every deploy since the brief 13/14 seam. curl-based verify
(brief 15) could never see it — a browser-level check now exists as the
bar. Fixed in core. (2) The "backend was never prettier-clean" debt got
paid: formatting sweep `934619f` (89 files, verified neutral: tests +
byte-identical CSS), after root-pinning prettier 3.8.3 so backend's
eslint-plugin-prettier stops resolving whatever npm hoists. Root lint is
green for core + all 7 add-ons; backend#lint stays red on pre-existing
unsafe-any in raw sqlite code (out of scope for 17; still in
todos/lint-format-debt.md). Also fixed while acceptance demanded green
lint on the moved surface: 6 pre-existing react-hooks setState-in-effect
errors (render-time adjustment pattern) and dead ReplInterpreter.tsx
deleted.

## [2026-07-17] todo | Brief 18 filed — Alpine kiosk ISO, researched

Filed briefs/todo/18-alpine-kiosk-iso.md: the post-v1 bare-metal
variant — a bootable Alpine ISO whose whole interface is one fullscreen
chromium (cage Wayland kiosk) rendering the web UI served by a local
backend. Research done inline and folded into the brief: cage 0.2.0 +
chromium 142 (263 MiB installed) are in Alpine 3.22 community;
greetd/agetty autologin recipes exist and are proven (~235 MB X11
signage image as prior art); cog/wpewebkit not packaged, ruled out.
Build = aports mkimage.sh custom profile (mkimg.imbatranim.sh +
genapkovl-imbatranim.sh) driven by build.c + vendored nob.h in Docker,
per the user's spec — same pipeline shape as the superseded ISO era.
Diskless run-from-RAM model; est. 1.5–2 GB RAM floor, to be measured.
Docker stays the primary dev/test loop; doesn't flip the "bootable is
not v1" decision.

## 2026-07-17 — Office suite grilled: todo promoted to briefs 19 + 20

Grilled todos/office-suite-addon.md into two post-v1 briefs. Locked:
client-side JS engines only (no OnlyOffice/Collabora server, no
LibreOffice in the image — slim-container identity holds). Four
packages, Google-flavored names: PDF Viewer (react-pdf, view-only),
Slides (best-effort pptx renderer, view-only, spike-gated), Sheets
(Univer Apache-2.0 + SheetJS CE xlsx bridge, editing, spike-gated),
Docs (SuperDoc, real docx round-trip editing). SuperDoc is AGPL-3.0 —
user approved relicensing the repo AGPL-3.0-only (source stays public
on GitHub, no sale plans); the relicense lands in brief 20. UX locked:
explicit Save only (Ctrl+S, overwrite in place, dirty `•`, no autosave
despite the notepad precedent), new documents via file-manager
right-click → New → Spreadsheet/Document (editors stay dialog-free).
Brief 19 = viewers + file-manager ext→app map; brief 20 = editors +
LICENSE. Both queued after brief 15 (v1), non-gating. Brief number 18
was already taken by the kiosk ISO.

## 2026-07-17 — Snipping Tool + preview pane grilled: briefs 21 + 22

Grilled todos/screenshot-tool-addon.md and todos/file-preview-pane.md.
Brief 21 (Snipping Tool, @imbatranim/snipping-tool — the Win7-era
name): capture = DOM rasterization, spike-gated (getDisplayMedia
rejected — permission dialog breaks the OS illusion; server-side
rendering rejected — slim-image invariant). One flow: dim + crosshair
overlay via body portal (covers taskbar), drag region / Enter = full
desktop; annotation kit arrow/rect/text/pixelate/freehand + undo +
color; exits = Save to ~/Pictures/Screenshots (primary) + Copy
(clipboard, secure-context best-effort) + Download. Per-window capture
and keybinds deferred. Brief 22 (preview pane): extends the existing
file-manager (no new package) with an Explorer-style toggleable pane —
text/images/audio/video via native rendering, zero new deps, metadata
card fallback; PDF/markdown previews deferred (removes any dep on
brief 19). Both post-v1, non-gating, independent.

## 2026-07-17 — Brief 18 done: Alpine kiosk ISO boots into the browser

Built the post-v1 bare-metal variant under `iso/` (own lane, no
`apps/**` or `infrastructure/**` touched). `./build iso` = a C driver on
vendored nob.h v3.10.0 that exports a clean `git archive HEAD` snapshot,
builds an Alpine 3.22 Docker toolbox, and runs the official aports
`mkimage.sh` **unprivileged (fakeroot)** — the WSL2 smoke test passed on
the first try (no privileged fallback needed; that durable ISO-era
finding still holds, now for mkimage too).

Decisions (open questions resolved, rationale in `iso/README.md`):
- **App delivery = custom signed `.apk`** (not tarball-in-overlay). The
  payload — backend dist + core statics + prod node_modules with
  better-sqlite3/node-pty/argon2 compiled for Alpine's musl+nodejs ABI —
  ships as `imbatranim-os`, served to mkimage from a local signed repo.
  Its `depends=` drags in the whole kiosk stack so the apkovl world is two
  lines (alpine-base + imbatranim-os) and the overlay stays tiny (~950 B),
  which matters for diskless RAM. Feasible, so the fallback wasn't needed.
- **Autologin = greetd** (not agetty+profile): `initial_session` execs the
  kiosk launcher as `imbatranim` with no greeter and no getty on any VT →
  satisfies "no console / no shell flash" cleanly. seatd for seat mgmt,
  XDG_RUNTIME_DIR set by the launcher (no elogind, lighter).
- **Kernel lts**, **stateless tmpfs** (fresh setup each boot — invariant-
  clean; lbu persistence is the later path), **browser knob** deferred.

Verification (QEMU/VirtualBox binaries absent, but `/dev/kvm` present, so
booted qemu inside Docker with `--device /dev/kvm`): the ISO **boots via
BIOS straight into fullscreen chromium showing the ImbatranimOS first-run
login** — hourglass logo, "Set up this computer" password form, crimson
theme, no console, no window chrome, no shell. Screenshot-verified. Two
bugs found+fixed this way: (1) the launcher couldn't `mkdir /run/user/<uid>`
(no elogind) → fall back to a `/tmp` runtime dir; (2) when the session
failed greetd showed a fallback `login:` prompt → launcher now never exits
(loops forever) so the browser always owns the screen. Measured: ISO
**580 MiB**, RAM floor **2 GB** (1 GB reaches OpenRC but the run-from-RAM
install exhausts tmpfs), boot-to-login **< ~2 min** under emulation.

Human-gated remainder (couldn't do headless): UEFI *live* boot (the ISO
has the UEFI El Torito image + bootx64.efi structurally, and BIOS boot
works), VirtualBox/Hyper-V, real/old hardware, and the interactive
type-password → terminal/files walkthrough. Docker dev loop untouched;
root README gained one `iso/` pointer (docker stays the headline).

## 2026-07-17 — Briefs 22 + 21 done: preview pane and Snipping Tool

Wave 1 of the post-v1 backlog run (orchestrated: plan-split-dispatch in
waves, one commit per brief). Brief 22 (`2b014b2`): Explorer-style
toggleable preview pane inside file-manager — text/images/AV native,
metadata card for everything else (never an error), 1 MB text cap,
debounced selection with stale-fetch protection, drag-resizable width +
toggle persisted in localStorage, auto-collapse below 640 px, zero new
deps. Found + fixed a pre-existing FileList bug: row clicks bubbled to
the background clear-selection handler, so mouse click-to-select had
never worked. Brief 21 (`acfe862`): Snipping Tool on html-to-image
(spike passed — xterm v6 runs the DOM renderer here, so terminal
content rasterizes as real DOM), dim+crosshair portal overlay, 5
annotation tools + undo, Save/Copy/Download exits; rasterizer a lazy
chunk; tray icon + PrintScreen deliberately skipped (scope latitude,
rationale in the brief outcome).

## 2026-07-17 — Brief 19 done: PDF Viewer + Slides, ext→app open map

Commit `685012c`. Spike PASSED on a real 11-slide deck → Slides ships
(pptx-preview; synthetic pptxgenjs decks render empty, so a "nothing
rendered → Download" fallback covers unparseables). Deviation: PDF
engine is pdfjs-dist direct instead of react-pdf (cleaner lazy
loading). The shared plumbing both office briefs need landed here:
file-manager `lib/openWith.ts` extension→app map driving double-click,
Enter, and context menu. Durable pattern for all document apps: latch
the open-intent in a ref-guarded effect (notepad's render-selector
consume is StrictMode-unsafe — captured as
todos/notepad-intent-strictmode.md), fetch bytes via core's authed
client, keep engines behind dynamic import (verified separate chunks).

## 2026-07-17 — Brief 20 done: Sheets + Docs, AGPL relicense; sheets engine REVISED

Commits `b9fe0fa` (relicense) + `3531b41` (editors). The SheetJS CE ↔
Univer spike FAILED the locked formatting bar: SheetJS CE's writer
strips fonts/fills/borders on save (Pro-only) — confirmed with a pure
read→write→read, independent of the bridge. User re-decided same day:
**ExcelJS (MIT) is the xlsx bridge** (decisions.md revised); its spike
passed the full bar (values, formulas, number formats, bold, colors,
fills, multi-sheet; verified via independent openpyxl read). Docs hit a
second landmine: SuperDoc 1.45 export silently returns the ORIGINAL
bytes when a docx lacks styles.xml / document.xml.rels / custom.xml
(unguarded `convertedXml[...].elements[0]` reads, throw swallowed) —
root-caused and fixed with `normalizeDocx()` injecting minimal parts on
open; round-trip then verified on disk. Repo is now AGPL-3.0-only
(SuperDoc requirement, approved at grilling). Core windowStore gained
generic `updateTitle` + close-guard hooks (the brief's "one manifest
line" core assumption was wrong; controller-authorized). Explicit-Save
UX per spec: Ctrl+S, dirty •, close warning, New → Spreadsheet/Document
from embedded blank templates.

## 2026-07-17 — Review pass over the backlog run: 6 findings fixed

Three scoped sonnet finders (integration/wiring, new-module logic,
security/invariants) swept the cumulative diff; integration finder came
back clean. Six confirmed findings fixed in `b46f64e`: (1) xlsx bridge
read `value.sharedFormula` — the master ADDRESS, not a formula — for
fill-down followers, corrupting every shared formula on save; now reads
the translated `cell.formula` (round-trip-proven). (2+3) both editors
cleared the dirty flag after an in-flight save even when edits arrived
during the upload (close-guard then silent → data loss); fixed with an
edit-counter snapshot. (4) Slides stale renders could interleave two
decks in the shared stage node; renders now own detached targets
committed only if current. (5) screenshot filenames collided within the
same second; ms suffix. (6) ISO post-install ran `passwd -u` (unlock)
under a "lock the password" comment — the belt-and-braces `*` line made
the end state safe incidentally; now `passwd -l`. Reuse debt (4×
duplicated fileBytes/openedFileStore helpers, hand-rolled download
URLs) deliberately NOT refactored at the tail of the run — captured as
todos/office-addon-shared-helpers.md for a core-contract brief.

## 2026-07-17 — Full review pass + brief 23 (shared-addon-kit)

Ran a 3-reviewer + verifier sweep (security / performance / code-smell,
each opus; opus verifier to drop false positives) over the whole
codebase. 30 findings survived verification (no outright false positives;
one dedup, a few line corrections). Applied + committed the **safe
subset**: the genuinely dangerous security items (session cookie
auto-Secure from req protocol, TOTP enroll step-up password, WS terminal
Origin check, PTY concurrency cap + geometry clamp, throttle global
backstop, `/files/content` size cap, Content-Disposition sanitize) plus
perf/code-quality wins (debounced layout persist, tab-gated system-monitor
poll + row cap, streamed uploads, bookmarks index/typing, query-DTO
validation, dead-code + magic-number cleanup, PTY types). Backend 80 unit
+ 29 e2e green; monorepo typecheck/format clean; backend#lint debt
unchanged (pre-existing, lint-format-debt).
Deferred the larger refactors + product-decision security items as todos.
Two commits on `main`.

Then built **brief 23** via plan-split-dispatch (1 senior core surface +
8 consumer chunks). Collapsed the duplicated add-on spine into
`@imbatranim/core`: `fetchFileBytes`/`uploadFileBytes`/`UploadTooLargeError`/
`downloadUrl`/`fileName`, `createOpenedFileStore`,
`useOpenIntent`/`useSaveHotkey`/`useUnsavedGuard`, `ConfirmDialog`/
`useConfirm`. All four document add-ons deleted their local
`api/fileBytes.ts` + `store/openedFileStore.ts` (8 files) and adopted the
hooks; download buttons route through core `downloadUrl`;
bookmarks/sticky-notes/notepad dropped native `confirm()` for the themed
dialog (file-manager kept its already-correct themed delete Dialog — a
deliberate scope trim). Net −333 LOC. Gates: turbo typecheck 13/13,
format 14/14, lint 13/13, build ✓. A 2-finder review (opus integration +
sonnet core-logic) confirmed the single shared opened-file store is a safe
singleton (uuid windowIds, multiInstance) and hook behavior parity is
exact; its findings (`useConfirm` re-entrancy + unmount promise-hang, a
param-shadow, a sheets fallback drift `workbook.xlsx`) were fixed.
Promoted todos office-addon-shared-helpers + destructive-action-confirm-ux
removed on completion; discovered nits captured in
add-on-cleanup-nits (dead `zustand` deps, notepad native `prompt()` — both
since resolved in brief 30). Human-gated remainder: the in-browser
walkthrough per the brief's verify bar.

## 2026-07-17 — Full-auto backlog run: briefs 24 + 25 (review-pass todos)

Master-orchestrator run through the deferred review todos (standing
authorization). Briefs 24 and 25 built in parallel (disjoint file sets),
verified together, committed separately.

- **Brief 24 (window-render-perf, PERF-1):** one senior agent, indivisible
  core change. `WindowContainer` subscribes only `{id,appId,zIndex,
  isVisible}` via `useShallow`; `Window` is `React.memo` reading its own
  instance via `s.windows.find`; `ResizeHandle` reads `getState()` in its
  handler. Untouched windows keep object identity + the container's
  projected list is drag-invariant, so only the moving window's chrome
  re-renders and no app subtree reconciles. Per-frame store updates kept
  (snapping byte-identical). No transform-drag (out of scope).
- **Brief 25 (notes/FilesService dedup, CS-7):** backend `notes` collapsed
  to `/notes/recent`; Notepad repointed to `/files?root=notes`; removed the
  8 delegation methods, the FilesService dep, and the file-ops/directory-ops/
  path-query DTOs. `createFile` is now an upsert (no create-only `/files`
  endpoint) — accepted for single-user Notepad. `FilesService.ROOTS.notes`
  kept so File Manager + Notepad share one validated surface.

Gates (both): turbo typecheck 13/13, build ✓, format 14/14, lint 13/13,
backend 80 unit + 29 e2e green. Human-gated remainders: in-browser drag
feel (24) and Notepad walkthrough (25). Remaining backlog: CS-3 (26),
PERF-6 (27), SEC-2 (28), lint-debt (29), add-on polish (30); SEC-9 + SEC-10
deferred (browser/ISO-gated).

## 2026-07-17 — Full-auto backlog: briefs 26 + 27

- **Brief 26 (filemanager-split, CS-3):** one senior agent split the
  752-line FileManager into a 531-line orchestrator + 6 focused units
  (useFileSelection / useFileClipboard / useDeleteFlow / usePaneResize /
  useListKeyboardNav + lib/buildMenuItems.tsx). The two delete states
  became one discriminated union; the CS-4 partial-failure banner is
  preserved. "Move, don't rewrite" — no shift-range invented. A sonnet
  behavior-preservation review traced every unit line-by-line: no drift.
- **Brief 27 (docx-offthread-unzip, PERF-6 docx slice):** docxNormalize
  swapped fflate sync `unzipSync`/`zipSync` for async `unzip`/`zip`
  (off-thread), identical output. The xlsx/ExcelJS worker slice stays open
  in office-parsing-blocks-ui-thread.md (needs a real worker + browser
  verification — not headless-verifiable, so out of this pass).

Gates (both): turbo typecheck 13/13, build ✓, format 14/14, lint 13/13.
Committed separately. Remaining: SEC-2 (28), lint-debt (29), add-on polish
(30); SEC-9 + SEC-10 stay deferred (browser/ISO-gated).

## 2026-07-17 — Full-auto backlog: briefs 28 + 29

Parallel wave (auth-feature vs backend-lint lanes), combined-verified.

- **Brief 28 (first-run-setup-token, SEC-2):** opt-in `SETUP_TOKEN`,
  default-OFF (byte-identical to before when unset). Set → `/auth/status`
  advertises `setupTokenRequired` and `/auth/setup` demands a matching token
  (constant-time: `timingSafeEqual` over SHA-256 of both sides) before any
  account is created. Wizard shows the field via the existing status path.
  New auth-setup-token e2e; 80 unit + 34 e2e green. Localhost-bind
  alternative deliberately not taken (would break remote first-run).
- **Brief 29 (backend-lint-typing):** paid the backend `no-unsafe-*` debt —
  typed the raw better-sqlite3 sites + pty/main/test `any`. `backend#lint`
  and root `npm run lint` are now **green (0/0)** — the last lint red is
  gone. Types only, zero behavior change. Two auth-lane leftovers
  (auth.guard + spec) that fell between the 28/29 lanes were fixed by the
  orchestrator at the combined verify.

Gates: turbo typecheck 13/13, build ✓, format 14/14, lint 13/13, backend
80 unit + 34 e2e. Remaining: B30 add-on polish; SEC-9 + SEC-10 deferred
(browser/ISO-gated).

## 2026-07-17 — Full-auto backlog: brief 30 (add-on polish) + run close

- **Brief 30 (addon-polish):** (1) Notepad's open-intent now drains in a
  ref-guarded effect (StrictMode-safe) instead of a render selector; (2) new
  `PromptDialog`/`usePrompt` in core (sibling of ConfirmDialog, same
  re-entrancy/unmount safety) replaces notepad's native `window.prompt`;
  (3) dropped the dead `zustand` dependency from docs/sheets/slides/pdf-viewer
  and regenerated the root lockfile. Gates: typecheck 13/13, build ✓,
  format 14/14, lint 13/13.

**Full-auto review-cleanup wave complete (briefs 23–30).** Realized todos
removed on completion; the promoted-but-historical captures kept. **Still
open:** the xlsx/ExcelJS Web-Worker slice of PERF-6
(office-parsing-blocks-ui-thread.md), and the two browser/ISO-gated security
items — SEC-9 CSP `ws:` scoping (csp-connect-src-ws-wildcard.md, risks the
terminal on some browsers) and SEC-10 kiosk `--no-sandbox`
(kiosk-no-sandbox.md, needs Alpine userns + a QEMU boot test). Every shipped
brief carries a human-gated in-browser verification remainder.

## 2026-07-17 — Daily-driver expansion: research capture + brief 31

- **Test run:** all gates green on brief 30 (`format:check` 9/9, `typecheck`
  13/13 FULL TURBO, `lint` 0/0, `test` 80/80, clean `--force` build 9.1 s).
  Bundle finding: eager login chunk = 1.30 MB raw / 397 KB gzip in ONE chunk;
  root cause = zero `React.lazy` (every add-on `component` is a static import in
  `manifest.ts`); office engines split, app shells don't.
- **Research capture:** "what to build next for a daily driver (normal users +
  web/low-level programmers, no gaming)" pass captured 14 todos — dev apps
  (Monaco code editor, git GUI, REST client, markdown preview), normal-user apps
  (calculator, archive mgr, image viewer, media player, clock, calendar),
  platform (notification center, global search, addon manager), and the
  eager-bundle-lazy-load perf/tooling item.
- **TanStack question:** confirmed Query is already the data layer and well
  configured (nothing to add); the gap is virtualization.
- **Brief 31 (virtualize-long-lists):** promoted after grilling — TanStack
  Virtual on ProcessTable + FileList, dep centralized in `@imbatranim/core` via
  a `useVirtualList` helper, always-virtualize; keyboard-nav `scrollToIndex` and
  scroll-stable-across-refetch called out as the integration risks.
- **eager-bundle-lazy-load:** grilled → **held as a todo, not promoted.** Trigger
  to promote = when a heavy app (Monaco) lands in the eager bundle; no hard size
  target then. A draft brief for it was written and removed per this decision;
  brief number 31 was reassigned to the virtualization work (draft never
  committed).

## 2026-07-17 — Full-auto backlog run (PAUSED near quota; see HANDOFF.md)

User: "go full auto with the remaining todos" via the `orchestrate` skill; scope
"everything actionable" (excl. human-gated SEC-9/SEC-10 + brief 15 remainder).
Ran as a controller + dispatched-subagent loop, one commit per brief. **Paused
mid-run for quota; resume point captured in `corpus/HANDOFF.md`.**

Shipped + committed on `main` (all gates green at each commit):
- **Brief 31 (virtualize-long-lists)** `e8652b5` — TanStack Virtual on
  ProcessTable + FileList via core `useVirtualList`; core `ScrollArea` gained a
  `viewportRef` so the virtualizer reads the scroll node directly (no reliance on
  Base UI internal DOM attrs).
- **Brief 32 (xlsx-offthread-worker, PERF-6 xlsx slice)** `e37bdd3` — ExcelJS
  round-trip moved into a lazy module Web Worker; `xlsxToUniver`/`univerToXlsx`
  signatures unchanged (Sheets.tsx untouched); id-correlated requests, buffer
  transfer, and an onerror/onmessageerror backstop; exceljs now bundles into the
  worker chunk, off the main thread.
- **Brief 33 (eager-bundle-lazy-load)** `0341230` — the held todo's trigger fired
  (Monaco is landing this run), so every app component became `React.lazy` +
  `<Suspense>` in WindowContainer. Eager index gzip **399.6 KB → 121.5 KB
  (−69.6%)**; contract widened to accept lazy components; snipping-tool `APP_NAME`
  moved to a sibling module so a static metadata import stopped defeating its
  split.

Bookkeeping still owed (first resume task): move briefs 31/32/33 to `done/` with
outcome notes, add status rows, mark source todos promoted. Remaining waves
(34 notification-center → light apps 35-40 → heavy/backend 41-44 → platform
45-46) are fully specced in HANDOFF.md.

Note: turbo `core:build` cache key omits add-on `src` — use
`npm run build -- --force` when measuring bundle output.

## 2026-07-18 — Resume full-auto backlog run; 31/32/33 bookkeeping settled

Resumed the paused run (see `HANDOFF.md`). Cleared the owed first-resume task:
briefs **31/32/33** moved to `briefs/done/` with Outcome notes (commits
`e8652b5`/`e37bdd3`/`0341230`), `wiki/status.md` rows updated (31→done, 32/33
added, summary + daily-driver section refreshed), and source todos marked
`promoted` (`virtualize-long-lists` already was; `office-parsing-blocks-ui-thread`
— both docx+xlsx slices now shipped; `eager-bundle-lazy-load` — trigger met).
Verified typecheck 13/13 green before recording. Committed as `docs(corpus)`.
Continuing into Wave B tail: brief 34 notification-center.

## 2026-07-18 — Brief 34 (notification-center) shipped

CORE platform surface (commit `82c635b`). Persist-backed `notificationStore`
(zustand + `persist`, partialized so live toasts never resurrect on reload;
history bounded 100); public `notify(input) => id` + `useNotificationStore` +
types on `@imbatranim/core`. `ToastHost` = bottom-right auto-dismiss stack above
the taskbar (errors sticky, pointer-events scoped, cap 5), mounted in App.
`NotificationPanel` = tray-bell popover with unread badge, history list, mark-all
-read / clear-all / DnD, click-to-open. Level visual is icon + accent/error token
only (no new palette); `LevelIcon` + `levelStyle` split to satisfy
react-refresh/static-components. Gates green (typecheck 13/13, lint 14/14,
format, build); eager index gzip 121.5 → 125.1 KB (+3.6 KB shell cost). First
callers will be clock alarms (36) + calendar reminders (40). Next: Wave C.

## 2026-07-18 — Wave E: platform surfaces (45–46) shipped; full-auto backlog COMPLETE

Two CORE surfaces, built by a 2-agent parallel batch (disjoint file sets, no
conflicts), integrated + gated, commit `3e72333`:
- **45 global-search-launcher** — jailed + bounded backend FS search
  (`GET /api/files/search`: filename + opt-in content grep; root via
  `resolveSafe`, walk joins only dirent names, symlinks never followed, caps on
  results/entries/depth/time → `truncated`, skips node_modules/.git/dotdirs;
  content grep size-capped + binary-sniff; 9 tests). Frontend: a "Files" command
  source, a `paletteStore` (App.tsx refactored so Mod+K + a new Taskbar Search
  button share open-state), and a file-manager `{navigatePath}` intent to reveal
  a hit's folder. Extends `CommandSourcesRegistry` — no fork.
- **46 addon-manager** — persisted per-user disabled-set (`imbatranimos:addons`)
  + a single `enabledApps` filter for the launchers (Start/palette/Desktop),
  an `openApp` guard, and a Settings "Apps" section; runtime (Taskbar running
  windows, WindowContainer render) stays on the full registry;
  settings/file-manager/terminal are non-disableable.

Gates: FE typecheck 23/23 + lint 24/24 + build; BE build + **tests 135/135** +
lint. No new dependency. The search endpoint was self-reviewed (read-only, jailed
via the proven `resolveSafe`, symlink-skip, bounded) rather than given a full
adversarial subagent pass like Wave D's exec/proxy surfaces.

**The full-auto daily-driver backlog (briefs 34–46) is now COMPLETE.** Across the
run: 1 CORE notification center, 6 light apps, 4 heavy/backend apps (3 backend
modules, adversarially security-reviewed + hardened), 2 CORE platform surfaces —
13 briefs, each committed with green gates, plus a `docs(corpus)` per wave and
the SSRF decision recorded. Desktop = 23 apps; backend = 135 tests. What remains
before v1.0 is only the human-gated set the run explicitly excluded (SEC-9,
SEC-10, brief 15 remainder) + per-brief human walkthroughs. `HANDOFF.md` retired.

## 2026-07-18 — Wave D: heavy/backend apps (briefs 41–44) shipped + security-reviewed

Built by a **4-agent opus batch** (each scoped to its own module/package dir),
integrated serially by the controller (app.module.ts for 3 backend modules,
manifest.ts + openWith.ts + file-manager context menu, one `npm install` adding
monaco). Then — per the user's "all 4 with extra security review" choice — **3
adversarial security-review subagents** (git-arg-injection/jail-escape, SSRF,
zip-slip) ran over the backend modules. **No exploitable finding in any module.**
Four hardening findings were fixed (with tests) before commit. Landed as one Wave
D commit `4be1777`.

- **41 code-editor (Monaco)** — self-hosted (no CDN; `loader.config({ monaco })`
  + Vite `?worker` chunks), fully lazy → eager `index-*.js` gzip unchanged.
  Multi-tab, find/replace, real-FS save. Deps monaco-editor + @monaco-editor/react
  (justified: lazy). Code exts rerouted from notepad. The lone `cdn.jsdelivr.net`
  string is the library's inert default (bypassed; CSP blocks it anyway).
- **42 git-gui** — backend git module: `execa` array-args, no shell, `--`
  pathspec guard, `GIT_LITERAL_PATHSPECS=1`, jailed `cwd` via `resolveSafe`,
  work-tree + (hardening) `--show-toplevel`-within-jail check. 20 tests. LOW
  ancestor-`.git` finding closed.
- **43 rest-api-client** — owner-authed HTTP proxy; scheme allowlist per redirect
  hop, size/timeout/redirect caps, no cookie/auth leak (+ cross-host strip
  hardening). SSRF stance recorded in decisions.md. 13 tests. Reviewer: safe as-is.
- **44 archive-manager** — zip (fflate) + tar.gz (tar via execFile) with per-entry
  `resolveSafe` (zip-slip-proof), temp+realpath symlink walk, ratio-bounded caps
  fixing a **Medium forged-header amplification DoS** (387 B → 512 MiB), + a
  hardlink guard. 13 tests (incl. amplification regression). Used `execFile` (not
  execa: ESM/CJS) — same no-shell guarantee.

Desktop now **23 apps**; backend has git/http-proxy/archive modules, all authed
+ jailed. Gates: frontend typecheck 23/23 + lint 24/24 + build (Monaco lazy,
eager unchanged); backend build + **tests 126/126** + lint + format. No new
backend dependency. Next: Wave E platform surfaces (45 global-search-launcher,
46 addon-manager).

## 2026-07-18 — Wave C: six daily-driver apps (briefs 35–40) shipped

Built as a **6-agent parallel batch** (sonnet build subagents, each scoped to
one `apps/add-ons/<app>/` dir, no shared-file edits), then integrated serially
by the controller (manifest.ts 6 imports+entries, openWith.ts image+media exts
and md/markdown reroute + labels, one `npm install`). Landed as **one Wave C
commit `a7632ab`** — a deliberate deviation from strict one-commit-per-brief:
the six were a cohesive parallel wave sharing manifest.ts / openWith.ts /
package-lock, each brief is named in the commit body + has an outcome note, and
the tree gates green so nothing is left uncommitted. Apps:

- **35 calculator** — Basic (shunting-yard, no `eval`) + Programmer (BigInt
  64-bit, HEX/DEC/OCT/BIN + bitwise/shift). Own lazy chunk 3.82 KB gz.
- **36 clock** — world clocks (Intl, no tz lib), stopwatch, timer, alarms;
  timestamp-driven; alarm/timer → `notify()`. 4.52 KB gz.
- **37 image-viewer** — root-aware `<img>` via `downloadUrl`, zoom/fit/rotate,
  folder prev/next; registered 9 image exts. 2.68 KB gz.
- **38 media-player** — native `<audio>`/`<video>` range-streamed (no buffering,
  memory-cap posture), custom transport, folder queue; registered 14 AV exts.
  4.00 KB gz.
- **39 markdown-editor** — split-view react-markdown + remark-gfm, **no
  rehype-raw** (XSS-safe), full save flow; `md`+`markdown` reroute from notepad.
  1.81 KB gz (renderer shared).
- **40 calendar** — month/week, persisted events (own store), reminders →
  `notify()`. 3.98 KB gz.

Clock (36) + calendar (40) are the first real notification-center callers. No
new dependencies (all hoisted). Desktop now **19 apps**; every new app is its
own lazy chunk, eager `index-*.js` gzip unchanged (~125 KB). Gates: typecheck
19/19, lint 20/20, format, build all green. `npm install` reports 4 moderate
audit findings — pre-existing transitive dev-dep advisories, not introduced by
these client-only apps (no runtime dep added); flagged for a later audit pass,
not gating this wave. Next: Wave D (heavy/backend — Monaco, git-gui,
rest-api-client, archive-manager).

## [2026-07-19] qa | First human walkthrough of v1 — findings + fixes

A real person drove the desktop (docker-compose run) and reported issues; this
session triaged and fixed the writable ones. Fixed:

- **Media Player seek** (backend). `GET /api/files/download` piped the whole
  file with 200 and no `Accept-Ranges`, so the media element could never seek
  to an unbuffered position (auto-advance worked because it just plays to the
  end). Added HTTP Range support: `statFile`/`openRange` in FilesService,
  206 + `Content-Range`/`Content-Length` + `Accept-Ranges: bytes` +
  416-on-unsatisfiable in the controller (`parseRangeHeader`), range-less GET
  still 200. 3 new e2e tests; files e2e 11/11.
- **Global search scroll-reset** (core). CommandPalette auto-scrolled the
  active row into view on *every* selectedIndex change, and hover set the
  selection — so wheel-scrolling dragged the pointer across rows, reselected,
  and yanked the list back. Now only keyboard nav (`keyboardNavRef`) triggers
  scrollIntoView, and it queries the real `[aria-selected]` row (the old
  `children[selectedIndex]` indexed group `<li>` wrappers, not rows).
- **Git GUI crash** (core). `Select` placed `BaseSelect.Label` *outside*
  `BaseSelect.Root` → "SelectRootContext is missing" whenever a `label` prop
  was passed (only git-gui does). Moved Label inside Root; fixes the crash +
  the nested-`<button>` warning for every Select consumer. core typecheck green.
- **SEC-9** — CSP `connect-src` tightened from `'self' ws: wss:` to `'self'`
  (CSP3 covers same-origin ws/wss). Removes the XSS exfiltration wildcard;
  **needs cross-browser terminal re-verify** (the reason it was left broad).

Decisions this session: **crimson accent CONFIRMED** as the default; the 4
presets stay selectable in Settings. **VPS+HTTPS deploy dropped from the v1
bar** (deferred, recipe stays documented). **git tag dropped** — version lives
in package.json (already 1.0.0 across all 25 workspaces + Dockerfile
LABEL/IMAGE_VERSION + ISO init; About panel reads it). **Kiosk ISO deferred**
until the OS is feature-complete. **Code-editor VS-Code-style File menu**
(open / open-recent) → **v1.\*** (post-1.0).

Not done / needs a decision:

- **Clock timer off-by-one** (05:00 flashes 05:01 at Start — stale `useNow`
  tick makes `endAt - now` momentarily exceed durationMs and round up). Fix is
  a one-line clamp to `durationMs`; **BLOCKED — `apps/add-ons/clock/src` is
  read-only** (owned by `imbatranim`, group `imbdev` has no write; same for
  git-gui/calendar/media-player/code-editor/… — every Wave C/D add-on source
  dir, created with a restrictive umask during the autonomous run). Patch saved
  to scratchpad `clock-timer-fix.patch`. Unblock: `sudo chmod -R g+w
  apps/add-ons/*/src` (needs the sudo password this session doesn't have).
- **uuid advisories** — `npm audit` now shows 6 moderate (uuid `<11.1.1`,
  bounds-check-on-`buf`) via `exceljs` (Sheets) + `pptx-preview` (Slides). NOT
  exploitable here (both use random `v4`, never `buf`). The brief-15 "dep
  bumps" (`@nestjs/platform-express`, multer) are already at latest (11.1.28 /
  multer 2.2.0); **axios is not a dependency at all**. The clean surgical fix
  (root `overrides` → uuid `^11.1.1`) is **silently ignored by npm here** (never
  written to the lockfile even via `--package-lock-only`); it only takes with a
  full `rm -rf node_modules` reinstall, not run unattended given native modules
  (argon2/better-sqlite3/node-pty) and no way to smoke-test Sheets/Slides.
  Left at baseline (6 moderate, lockfile unchanged) pending a decision.

## [2026-07-19] design | OS-layering grilling — the compositor seam

Grilled the `os-architecture-layering-research` todo end-to-end (grill-me).
Drivers resolved as (b) SSH-session feel + (c) app isolation + (d) soul — not
app-layer pain. Locked a three-layer model (kernel/userland ↔ compositor/display
↔ apps) with the app↔OS seam as an **injected `system` capability handle**
(mechanism B, not narrowed imports — so the transport can swap from direct calls
to sandboxed-iframe postMessage later without rewriting apps). Bisected the
`@imbatranim/core` barrel by "can it cross postMessage?": components/hooks →
`@imbatranim/ui` (library), data/effects → `system.{fs,http,window,intents,
notify,on}`. New session/dotfile split: ephemeral per-tab window layout (fixes
the shared-`localStorage` stomp bug) + durable `$HOME` dotfiles for user config.
Kill-list: no runtime package manager, no session-manager daemon, no D-Bus. App
isolation = per-window error boundaries now (first-party threat model); hard
sandboxing gated on third-party apps arriving. DOM stays the substrate;
canvas/WebGPU (raw-surface primitive + effects overlay) parked, not rejected.
**Notable: this reopened no locked decision — it reinforces the client-rendered
desktop and first-party/build-from-source locks.** Recorded in
[wiki/decisions.md](wiki/decisions.md) + new page
[wiki/os-layering.md](wiki/os-layering.md); todo promoted to briefs 47
(per-window error boundaries) + 48 (the protocol seam) + 49 (ephemeral per-tab
session + durable server-side dotfiles); todo removed.

## [2026-07-19] research+grill | Web browser (Tier-2 proxy) + containerized dev pipeline

Researched the "add a web navigator" ask (2026 MV3 landscape, service-worker
proxies) and grilled it end-to-end (grill-me). It is **not** a Chrome add-on —
it's a Browser desktop app for ImbatranimOS, which is itself a React desktop in
a tab. Resolved the tree: **Tier 2 proxied-interactive** (real sites, not
reader/headless); engine = **Scramjet** (Mercury Workshop, service-worker +
WASM rewriter + Wisp backend, AGPL-3.0, consumed as **prebuilt dist** — no
Rust); the "without iframes" idea dropped (blocker was `X-Frame-Options`/CSP,
not iframes; the sandboxed iframe is the point). Housing = **OS capability**
(backend Wisp module + core SW registration + `<ProxyView>` via the barrel;
thin add-on) rather than a self-contained add-on. **Egress = auth-gate + SSRF
filter that blocks private ranges — deliberately the OPPOSITE of brief 43's
REST-client stance** (there the owner types every URL; here arbitrary
third-party JS drives the proxy, so an XSS = SSRF cannon). Profile = **OS-level,
synced, encrypted** cookie jar in the home volume/db (follows the container,
not the laptop). v1 = **thin MVP** (URL bar + back/fwd/reload, prove Google +
YouTube; reuse Bookmarks via `openApp`); DRM/Widevine out of scope. → **brief
50**. Mid-grill the user also asked to containerize dev: `npm run dev` →
**`docker compose --profile dev watch`** (sync `apps/**`, ignore node_modules —
kills the stale hand-listed anonymous volumes), plus **de-staling the Dockerfile
`deps`/`proddeps` manifest lists** (same 7-of-24 rot — the real blocker to
"contained"), host tooling reduced to Node/npm via `npm install
--ignore-scripts` (Dev Containers rejected). → **brief 51**. **Notable: reopened
no locked decision** — reinforces auth-everywhere, lightweight, build-from-
source; adds a second (stricter) SSRF stance to record alongside brief 43's.
Both briefs land in `briefs/todo/`; decisions to be recorded in
`wiki/decisions.md` when the work executes (per the brief-43 pattern).

## [2026-07-31] sweep | Improvement research: 3 shipped bugs fixed, briefs 52-86

Asked for research on what more the OS could do and how to improve the existing
apps, one brief per app, plus what it would take to mimic a real OS more.

**Method changed the result.** The OS was run locally — backend + Vite dev
servers against a sandbox home — and driven with a scripted browser walkthrough
that opened all 23 desktop icons, collected console errors, and flagged controls
clipped under the taskbar. Docker image pulls are blocked by this environment's
proxy, so the container itself could not be built or booted; everything
container-specific below was verified from source instead (busybox's own `ps.c`
and `tar.c`, the Dockerfile, the ISO APKBUILD).

**Three bugs that were live in the shipped artifacts, all invisible in
development** — which is exactly why they passed review:

1. **System Monitor's process table was empty in every shipped image.**
   `getProcesses()` ran `ps -eo pid,ruid,pcpu,pmem,rss,comm --no-headers`, which
   is GNU procps syntax. Both artifacts are Alpine/busybox, whose `ps` takes
   short options only, has no `ruid`/`pmem`, and has `pcpu` commented out of its
   column table. The call always threw, the catch swallowed it into `return []`.
   Replaced with a `/proc` walk — no binary needed, and the same interface `ps`
   itself reads. A shared-baseline bug in the first implementation (two
   concurrent pollers collapsing the CPU delta window to 0%) was caught only by
   hitting the live API twice; unit tests passed straight through it.
2. **The Git app was dead in production.** `git` is installed in neither the
   Docker prod stage (which runs no `apk add`) nor the ISO's `depends=`. Both
   fixed, plus a 503 that names the problem — the execa seam runs with
   `reject: false`, so a missing binary was arriving as `exitCode: 1` with an
   empty stderr, i.e. every operation failing with nothing to show the user.
3. **Core's `Tooltip` emitted `<button>` inside `<button>`** at 33 call sites.
   base-ui's Trigger renders its own button unless given `render`. This was the
   source of the 2026-07-19 walkthrough's console errors, which had been
   attributed to the File Manager subtree — the subtree was innocent. Note the
   warning is development-only in React, so a production build looks clean.

4. **Notepad's notes were written outside the volume** — found later the same
   day by chasing a 404 in the browser walkthrough. `NOTES_DIR` is in the env
   schema, set in both Dockerfile stages, and created by `entrypoint.sh`, but
   `files.service.ts` hardcoded `resolve(cwd, 'data/notes')` and never read it.
   In the container that is `/app/data/notes`, the image's writable layer,
   while the volume is `/home/imbatranim`. Every note was destroyed on
   container recreation — which the README actively encourages. The 404 was the
   symptom; the data loss was underneath it. This is the only one of the four
   that lost user data rather than disabling a feature.

Cleared one claim: busybox `tar` **does** support `--no-same-owner` and the
`-czf`/`-tzf` forms, so the archive module is not affected.

Also fixed, both pre-existing on `main`: the repo could not `npm install` with
its own declared `packageManager: npm@11.11.0` (npm 11 blocks install scripts;
esbuild, the eslint resolver and all three native modules were unbuilt), and
`format:check` was red in `pdfcore-engine` (16 files) and the backend.

**Briefs 52-86 — 35, all explicitly ungrilled.** 52-54 cross-cutting platform
(window clamp, desktop icon overlap, a shared Open dialog for the 8 apps that
dead-end), 55-78 one per app covering all 24 registry apps, 79-86 real-OS
parity. New wiki pages: `backlog-2026-07-31.md` (one line per brief +
dependency order), `real-os-gaps.md` (Tier 2 + the standing rejection list with
reasons), `ui-conventions.md` (the house style as 46 rules + a 14-item
pre-flight checklist, derived by reading the kit).

**Notable findings recorded in the briefs**: Settings has no change-password
route at all; Calendar and Clock persist to the viewing browser's
`localStorage` rather than the container; `openWith` maps `.pdf` to the
340-line viewer, hiding the 3886-line norPDF suite, which is itself the largest
undocumented thing in the repo and writes PDFs with no tests; System Monitor's
kill has no confirmation despite being uid-scoped to the process running the
OS; and unmapped double-clicks silently do nothing.

Twelve research subagents were dispatched; two returned (parity research and
the UI conventions), ten died without output or notification, so briefs 52-86
were written directly instead.


## [2026-07-31] build | Implementation wave: briefs 52, 53, 54, 79, 86 + a test runner

Went down the dependency order agreed with the user, building as specified and
choosing the conservative option wherever a brief flagged a contentious call.

- **Core got a test runner.** `apps/core` had none, so all frontend logic was
  unverifiable except by driving a browser. vitest, node environment by default,
  jsdom per-file only where a DOM is genuinely needed. The 11 backfilled tests
  were mutation-tested: reintroducing the original bugs fails 8 of them.
- **52 window clamp** and **53 desktop icon layout** — both reproduced at
  1280×577 before and verified gone after. 53 turned out to have three
  compounding causes, including `settings` consuming a grid cell it never
  renders into.
- **86 shortcut registry** — registration and binding happen in one call, so a
  binding cannot exist undocumented. `?`/F1 overlay, verified not to steal
  keystrokes from the Terminal.
- **79 Trash** — freedesktop spec, `rename` not copy, restore treats the
  recorded original path as untrusted. 20 tests including the adversarial set.
- **54 shared Open dialog** — all eight dead-ending apps wired. The pick latches
  into the store `useOpenIntent` already reads, so each app needed only a button.

Two deviations worth knowing: no Undo button in the Trash toast (`notify()` has
no action support, and adding one is a change to a shared surface that deserves
its own decision), and the Open dialog is a new focused picker rather than a
promotion of Notepad's `FileBrowser`, which on reading is a notes *manager*
rather than a picker.

Gates at the end: typecheck 25/25, lint 26/26, format 26/26, build ok, tests
**262** (168 backend + 70 engine + 24 core) — up from 135 backend-only.

## [2026-07-31] brief 83 + todo housekeeping | Storage, disk-full, and a legible todos/

**Brief 83 shipped.** `GET /api/files/size` (bounded walk, `truncated` flag,
symlinks never followed), `ENOSPC`/`EDQUOT` translated to a human 503 across
every write path, and Settings → Storage with a per-folder breakdown, drill-down
and a once-per-session 90 % warning driven off the Tray's existing poll. A full
volume no longer presents as random unexplained save failures. Backend 168 → 174.

**`corpus/todos/` was 28 files of which only 5 were open work.** The rest were
already `status: promoted` with pointers to their briefs — history the corpus
deliberately keeps ("Kept for history" in `lint-format-debt`), so deleting them
would have destroyed the record. Moved the 23 promoted/resolved ones to
`corpus/todos/promoted/` instead: the top level now shows only genuinely open
work, and nothing is lost. Two were closed by this session's work and carry a
resolution note — `app-walkthrough-bugs` (all three findings fixed) and
`desktop-icon-layout-resolution-bugs` (superseded by brief 53, which found the
cause was worse than described).

Still open at the top level: `code-editor-file-menu` (consumed by brief 61),
`csp-connect-src-ws-wildcard` (SEC-9) and `kiosk-no-sandbox` (SEC-10) — both
human-gated — `desktop-drag-selection`, and `install-apps-from-github`.

corpus lint caught four sibling links into the moved files; repaired.

## [2026-08-02] briefs 87, 88, 89 | The user's four feature asks, three shipped

Four features requested directly: a file-explorer context menu, code-editor file
creation with VS Code features, VLC-grade media transport, and medium Word /
Excel / PowerPoint parity. Briefs 87-90 written; 87, 88 and 89 shipped. 90 is
gated on briefs 62-64 and is the remaining one.

**Brief 87 — File Manager.** Properties (name, where, type, size with the
bounded folder walk, modified, created, permissions) and New File… with any
extension. The find underneath it: the entry context menu was **implemented but
unreachable**. The row's `onContextMenu` did not stop the bubble, so every
right-click on a file reached the wrapper's background handler and reopened the
menu with `entry: null` — the empty-space menu. Rename / Copy / Cut / Delete had
been shipped and could not be clicked. One `e.stopPropagation()`, matching the
`onClick` handler three lines above that already had one.

**Brief 89 — Media Player.** ±5s buttons, a real scrub bar with buffered ranges
and pointer capture, 0.25×-4× speed, VLC's key tiering registered through brief
86. `clampSeek` is unit-tested because `duration` is `NaN` before metadata and
`Infinity` on a stream, and assigning either wedges the element.

**Brief 88 — Code Editor.** File / Edit / View menus, New File (name picks the
Monaco language, same rule as 87), New Folder, Save As with model retargeting,
and the app's last `window.confirm` replaced by the themed dialog. `FilePicker`
gained a `directory` mode and `useFileDialog` a `pickDirectory`, so every app
can ask for a folder now. Manifest default height 680 → 620, which fits a 720px
viewport.

The brief asked whether the **Monaco workers are genuinely active** or silently
falling back to the main thread. **They are active**: `editor.worker.js` and
`ts.worker.js` both spawn, and the TypeScript worker returns a real type error
for `const answer: number = 'not a number'` in a `.ts` tab. Nothing to fix.

Tab restore shipped narrower than the brief asked and the reason is structural:
`PersistedWindow` has no window id, so ids are re-minted on reload and a
per-window record could never be matched to its window. One session record,
claimed by the first editor window, is what is honest.

**The recurring theme across all three.** `react-hooks`' set-state-in-effect and
ref-during-render rules fired five times this session, and every one pointed at
a real defect rather than a style preference — a stale-response race in three
components, a hover value read from a ref during render in the `Timebar`, and in
88 a StrictMode bug where cancel-on-cleanup would have discarded the restored
tabs, because `claimTabSession` answers once and the second mount run no longer
asks. None were suppressed; each was restructured.

Tests **275 → 283** (174 backend + 70 engine + 24 core + 7 media-player + 8
code-editor). Eager bundle 125.71 → 125.77 KB gzip; Monaco stayed lazy.

## [2026-08-03] brief 62 | Docs could not open a single .docx in any shipped image

Brief 62 was written as "a failed save is silent". It was. Verifying that turned
up something worse.

**`docxNormalize` used fflate's async API, which spawns a worker from a `blob:`
URL — and this OS's own CSP refuses that.** `worker-src` is unset, so it falls
back to `script-src 'self'`, and a blob URL is not `'self'`. fflate 0.4.8 then
throws inside its *own* error handler instead of calling our callback, so the
promise never settled: no rejection, no timeout, no notification, and the window
sat on "Loading document…" forever. Every `.docx`, every shipped image.

Confirmed against the production build served by the real backend with the real
CSP, and reproduced identically on `HEAD` before any of this brief's changes.
It failed in dev too, by a different route (Vite's optimized fflate dep breaks
its inlined worker source) — which is exactly why it had never been diagnosed as
environment-specific. Fixed with fflate's synchronous API: same output, no
worker, no blob URL, and a comment saying not to go back.

That makes six production bugs from this sweep, and the second whose symptom was
"the app looks like it is working". The first five were "green in dev, dead in
the image"; this one was dead in both, which is the harder kind to notice,
because there is nothing to compare against.

**Second find, from the same CSP log:** SuperDoc defaults to
`telemetry: { enabled: true }` and POSTs to `ingest.superdoc.dev` on every
document open. The CSP refused it — that refusal is how it was found — but
relying on CSP to suppress a call the app deliberately makes is the wrong layer.
Now disabled at the source. The desktop's only offsite request is the Google
Fonts stylesheet the CSP already allows.

**Shared error reporting landed in core.** `reportFileFailure` /
`reportFileRefusal` return the inline banner text *and* raise the notification,
so the two cannot drift and neither can be forgotten — brief 86's
`useRegisteredHotkeys` reasoning applied to failures. Briefs 63 and 64 adopt it
rather than each growing their own. A disk-full 503's message (brief 83) is
passed through verbatim instead of being replaced by a generic failure, and "the
backend did not answer" reads differently from "the backend said no".

The dirty-clear condition was already correct and is now a tested pure function,
because "never clear dirty unless the write succeeded" is one accidental
`finally` away from wrong and that mistake loses work silently.

Tests **283 → 317** (174 backend + 70 engine + 36 core + 22 docs + 8
code-editor + 7 media-player): core 24 → 36, docs 0 → 22.

## [2026-08-03] brief 63 | No workbook with a chart would open, and merges were multiplied

Brief 63 asked what the ExcelJS bridge drops on write. Measuring it turned up
three defects that mattered more than the inventory.

**Sheets could not open any `.xlsx` containing a chart.** `xlsx.load` reconciles
drawings against their rels and reads `drawing.anchors`, but ExcelJS only builds
anchors for `<xdr:pic>`; a chart's `<xdr:graphicFrame>` leaves the model empty and
it throws. Verified with both absolute and Excel-style relative rel targets, so
not a writer quirk — charts are one of the most common things in a real workbook
and every one of those files failed.

**Comments broke for anything not written by Excel.** ExcelJS matches
`xl/commentsN.xml` at the package root only; openpyxl writes
`xl/comments/comment1.xml`. Excel's files loaded, a Python pipeline's did not.

**A merged range was multiplied rather than dropped.** ExcelJS reports the
master's value for every cell in a merge, so `A8:D8` came back as four copies of
"merged header" and a save wrote four copies into the file — data it never
contained. Found by looking at a screenshot, not by a test; the test that claimed
to cover merges only checked the anchor cell, so it passed while the bug was in
front of it.

All three fixed in the pass that already had to unzip: strip the parts ExcelJS
cannot be handed (drawings, charts, media, comments), prune the rels and sheet
references that point at them, and read only the master cell of a merge. The
stripped copy exists only as ExcelJS's input — the saved file is built fresh — and
stripping is not hiding, because the open-time warning still names them.

**The fidelity matrix is a test, not a paragraph.** An openpyxl-built fixture
(independent writer, so not our own bug reflected back) carries charts, CF, data
validation, defined names, comments, merges, frozen panes, autofilter,
hyperlinks, currency/percent formats and two sheets. The test asserts both
directions — what survives, and that every feature the scan reports is genuinely
gone after a round-trip — so the warning list cannot drift from the loss list.

The warning is a standing banner, not only a toast: the moment it matters is the
moment the user reaches for Save, which can be an hour after a toast has gone.

**CSV in and out**, no dependency, and `csv → sheets` in `openWith` — it was not
mapped at all, so double-clicking one did nothing. Three coercions are refused on
purpose: a leading zero stays text (`01234` is a postcode; coercing it makes the
save write `1234`), >15 significant digits stays text (a double cannot hold them),
and a field starting with `=` stays a literal rather than becoming a formula.

Also added a 120s request timeout to the bridge. `onerror` catches a worker that
fails loudly, not one that is alive and silent — brief 62's fflate hang is the
standing lesson that an unsettled promise is a spinner forever with nothing to
report.

That is nine production bugs from this sweep. The pattern worth naming: **three of
the last four were found by looking at the running app rather than by reading the
code** — the fflate hang, the chart failure, and the merge smear. Two of them had
passing tests nearby.

Tests **317 → 360** (174 backend + 70 engine + 43 sheets + 36 core + 22 docs + 8
code-editor + 7 media-player).

## [2026-08-03] briefs 91-92 | Every PDF page was blank, and wasm cannot run here at all

Both found while gathering evidence for a study, not from a brief.

**Brief 91 — the PDF Viewer rendered nothing, for every PDF.** pdf.js 6.1 calls
`Map.prototype.getOrInsertComputed` inside `getOptionalContentConfig`, which
`render()` runs for every page. That method shipped in Chrome 142; the browser
under test was Chromium **141**, released weeks earlier and entirely current,
where it is `undefined`. So `render()` threw and the canvas stayed empty — a
595×841 surface with **zero** non-white pixels, in the shipped production build,
with no error shown to the user. Measured by counting pixels rather than looking
at a screenshot, which is how it was distinguished from "still loading".

Fixed with a polyfill in core (and a deliberate copy inside `pdfcore-engine`,
which is standalone by design), installed before pdf.js loads in all three PDF
surfaces. Same canvas now has 17 822 non-white pixels. pdf.js also calls these
methods inside its worker on conditional paths; that gap is recorded in the brief
rather than papered over.

**Brief 92 — the study.** Answer to "can we use wasm": not today, not one byte.
The shipped CSP refuses every WebAssembly entry point —
`new WebAssembly.Module`, `compile`, `instantiate`, `instantiateStreaming` — with
"Refused to compile or instantiate WebAssembly module because 'unsafe-eval' is
not an allowed source of script". It would take adding `'wasm-unsafe-eval'` to
`script-src`, which is a security decision in the same file and class as SEC-9
and therefore human-gated. Not done.

The repo already has a wasm dependency: `pdfjs-dist` ships openjpeg, jbig2, qcms
and quickjs-eval. None are copied into the build output, so they would 404 before
the CSP refused the compile. A plain PDF never asks for them; a scanned PDF with
a JBIG2 image would render that image as nothing.

Workers, measured rather than assumed: xlsx at 50 000 cells costs 240 ms to parse
and 328 ms to serialize, so its worker is vindicated by the numbers. The docx
normalize brief 62 made synchronous is 31 ms for a real file and 76 ms for a
pathological one — a worker there would add a round-trip and a failure mode to
save nothing perceptible. CSV is the one genuine candidate: 95 ms at 1.5 MB is
fine, the same code at 15 MB is a second of frozen desktop, and the xlsx worker
already speaks a request/reply protocol, so it is a message kind rather than new
infrastructure. Archive, hashing and SQLite — the classic wasm candidates — are
already server-side.

The rule that comes out of both: **our own module workers are fine, any library
that builds its own worker from a `blob:` URL is not**, and the CSP is
load-bearing runtime behaviour that is *invisible in dev* because Vite sets no CSP
at all. Three of this sweep's bugs came from that blind spot.

Tests **360 → 369** (core 36 → 45).

## [2026-08-03] brief 64 | Slides is a viewer, and now a good one

**The decision is locked: Slides stays a viewer.** pptx-preview has no editing
model, so "light editing" would mean a second engine and owning write fidelity for
a third Office format — the risk surface briefs 62 and 63 spent their time
containing. Brief 90 inherits the answer.

Shipped: a thumbnail rail, keyboard navigation, presenter mode, zoom, speaker
notes, `notify()` on failure, and PNG export of the current slide.

The thumbnails are **clones of the rendered slides**, scaled with a transform.
Exact by construction, and no second parse — which is the expensive part, since
pptx-preview rebuilds everything from OpenXML on each call. Clones are
`aria-hidden` and `pointer-events: none` so a link inside a slide is unreachable
from the rail. Zoom is a transform for the same reason: re-rendering to change
zoom would re-parse the deck and hand the stale-render interleave a fresh chance.

Two findings worth keeping:

**`notesSlideN.xml` is not numbered to match slides.** Notes parts are allocated
only for slides that have them, so a deck with notes on 1, 2, 4 and 5 produces
`notesSlide1..4` — index by slide number and slide 4 shows slide 5's note. The
parser follows `<p:sldIdLst>` → `presentation.xml.rels` → the slide's own rels,
finding the notesSlide *by relationship type*. The fixture leaves slide 3 without
notes precisely so the wrong-mapping case is under test.

**pptx-preview consumes the buffer.** Parsing notes after the render came back
empty every time, because there was nothing left to unzip. Notes are read first
now.

And a bug of my own, caught in the browser: `requestFullscreen` can be refused,
presenting in-window is a fair fallback, but then no `fullscreenchange` fires and
the user was trapped in a black overlay. Escape is handled independently now, plus
a visible Exit button.

**Also worth naming: two of this session's "failures" were my test, not the app.**
The notes panel appeared broken because my regex was case-sensitive against
CSS-uppercased text, and the merged-cell test passed while the bug was in front of
it because it only checked the anchor cell. Verifying in a browser catches things
tests miss; it also produces its own false signals, and both directions need
checking before anything is reported.

Tests **369 → 384** (slides 0 → 15).

## [2026-08-03] brief 90 | The Office gap was not missing UI — it was the bridge dropping what the UI produced

The brief said Docs "exposes almost no editing surface — no find/replace, no
styles UI, no tables". That was measured against the app's *own* toolbar.
**SuperDoc mounts its own, with 31 controls** — including tables and table
actions, linked styles, lists, alignment, colour, highlight, and accept/reject
tracked changes. Almost the whole Docs list was already shipped; building a second
toolbar would have duplicated it worse.

**The real gap was Sheets, and it was silent data loss reachable from the toolbar
the app already had.** Univer's ribbon sets underline, strikethrough, font family,
font size, alignment, wrap and borders — and the ExcelJS bridge carried none of
them. Univer's `IStyleData` has `ul`, `st`, `ff`, `fs`, `ht`, `vt`, `tb`, `bd`; the
mapping handled `bl`, `it`, `cl`, `bg`, `n`. Underline a heading, set 18pt
Georgia, centre a column, draw a border → save → reopen → gone, with no warning,
because brief 63's open-time scan reports what the *package* holds and not what the
*ribbon* can produce.

All eight now map in both directions, with the awkward parts written down: ExcelJS
reports vertical centre as `middle` (xlsx writes `center`); borders are per-edge
with independent styles, so a double bottom and a dashed left must both survive;
Excel's border vocabulary is wider than Univer's, so `dashDot` and friends map to
their nearest neighbour rather than vanishing; Univer requires a colour on a
border and Excel's default is black; wrap wins over shrink-to-fit because Univer
has one strategy. And no style is invented on a plain cell, which has its own test.

There is a combined-attributes test on purpose: an implementation that assigns
`cell.font` twice, or replaces `cell.alignment` while setting borders, passes every
single-attribute test and loses half a cell that has everything.

**Docs got the two things genuinely absent:** find (`Ctrl+F`, match counter,
wrapping next/previous) and word count. The search text is regex-escaped —
unescaped, `a.b` matches `axb` and a bare `(` throws mid-typing. The count reads
the rendered text, turns block tags into newlines so `end</p><p>Begin` is two
words, and counts code points so an emoji is one character.

**Replace is not built and is recorded as blocked on the engine.** SuperDoc
exposes `search` but no replace command; `replaceAll` in its types is a label for
its own search UI. Doing it anyway means driving ProseMirror transactions against
the docx model and owning mark and tracked-change correctness by hand — the exact
silent-corruption surface briefs 62 and 63 exist to contain.

One self-inflicted bug caught in the browser: the word count read "0 words" over a
19-word document, because it was computed when the engine object was constructed
rather than when the document was loaded — `getHTML()` has nothing to give at that
point. Moved into `onReady`.

**This closes briefs 62, 63, 64 and 90 — the whole Office group — plus 87, 88, 89
from the user's four asks, and 91/92 found while verifying.** Tests **384 → 406** (174 backend + 70 engine + 51 sheets + 45 core + 36 docs + 15 slides + 8 code-editor + 7 media-player).

## [2026-08-03] brief 65 | norPDF owns .pdf, and its Open was reading the wrong computer

Brief 65 was a decision: which of the two PDF apps the OS opens. Measured on the
same 40-page PDF, cold, in the shipped build — PDF Viewer reaches first inked page
in **4.2 s** and costs **5.2 KB gzip** of its own code; norPDF takes **5.3 s** and
202 KB, and pdf.js's 642 KB is shared by both.

**`openWith` now routes `pdf` → `norpdf`, and PDF Viewer is kept.** The default had
to move — while it pointed at the 340-line viewer, norPDF's 3886 lines of outline,
thumbnails, search, annotate, forms, organise and save were reachable only by
launching it from the desktop. But the brief's preferred "retire PDF Viewer" is
what the measurement argues against: it buys 5 KB, because the weight is pdf.js and
that is shared. It is also faster with a fraction of the bytes, and brief 81's
"Open with ▸" is the chooser that makes keeping it worthwhile. Deleting the
alternative before the chooser exists removes the option to gain nothing.

Time-to-first-page was measured by **sampling canvas pixels**, not by waiting for a
canvas element — brief 91 is the standing reason that distinction matters.

**Found while doing it: norPDF's "Open a PDF" was a native `<input type="file">`,
which reads the host machine.** Brief 54 rules that out by name — "the computer is
the container", and a dialog browsing the user's laptop instead of their home
directory is actively wrong here. Now `useFileDialog`, so the pick runs the same
path a File Manager double-click does. Drag-and-drop from the host stays: that is an
explicit, visible gesture, not a dialog impersonating the OS's.

The routing table now has **tests**, which is the actual reason `.pdf` pointed at
the weaker app unnoticed for so long. One of them documents a dead end instead of
fixing it: **`.txt` under `home` resolves to nothing**, because Notepad is not
root-aware and its rule is notes-only. That is brief 59's headline, so it is
asserted as current behaviour with a pointer — brief 59 gets a test to flip rather
than a surprise to find.

**Recorded, not hidden:** norPDF is ~1.2 s slower to first page, because it paints
seven canvases (page + thumbnail rail) and fetches several times the code. The fix
is first-page-before-rail, and it belongs to brief 66, which owns norPDF.

Also split `decisions.md` — adding this decision pushed it past the 200-line cap,
so the ISO-era inheritance moved to `decisions-iso-era.md`. Still binding; only the
location changed.

Tests **406 → 415** (file-manager 0 → 9).

## [2026-08-03] brief 66 | Every save in the OS could truncate the user's file

Brief 66 asked for an atomic save in norPDF so an interrupted write could not
truncate a PDF. Chasing it found the problem one layer down and much wider:
`FilesService.uploadFile` did `fs.copyFile` **straight onto the destination**, and
`copyFile` truncates before writing. Any failure part-way — full disk, OOM kill,
container restart — left the file truncated with the original bytes gone.

**Every save in the OS goes through that method**: Docs, Sheets, Slides, Notepad,
Code Editor, Markdown, images, norPDF. So the fix went in once, at the backend —
stage a sibling temp in the destination's own directory, then `rename` over it. A
rename within one directory is atomic on POSIX; staging *beside* the destination
rather than in the OS temp dir is what makes that hold, because a
cross-filesystem rename is not atomic and degrades to a copy. The previous file's
mode is copied across first, or the rename would quietly widen a `0600` file.

Seven tests, provoking failures with real filesystem conditions rather than
mocking `fs` — its exports are non-configurable in Node 24. Both windows covered:
the source vanishing before the staged copy, and a commit failing *after* it.

**The write path is now proven to preserve, not just to write.** A rich fixture —
three pages with distinct text, full Info metadata, two filled AcroForm fields —
goes through annotate, forms, sign and page reorder/delete/rotate/extract, and each
asserts both that the change landed and that everything else survived: page count
and order, the other pages' text, metadata, the form field the user did not edit,
that annotations stay on their page, that a second save does not duplicate them,
and that saving an untouched document does not damage it. The brief called this its
highest-value item and was right. The engine already had 70 tests proving the
intended change lands; what was missing was the half that costs a user their file.

**Second green-test-proving-nothing of the session.** The first draft called
`doc.text.extract(p)` with a bare page number; `extract` takes `{ pages }`, and a
number is silently accepted as an options object with no `pages` — extracting the
whole document. Every per-page assertion was reading all three pages and passing
for the wrong reason. **Typecheck** caught it, not the test run. The behaviour was
correct anyway, so no expectation changed — but that is now twice.

`corpus/wiki/norpdf.md` finally documents the largest app in the OS: the
app/engine split, the three platform entries and why `UnsupportedPlatform` is
load-bearing, the read-vs-write model separation, the save→`reloadDocument()` cache
contract that until now lived in one comment, and the known gaps.

Also: confirmed the `rounded-*` classes §46 calls dead really are — `index.css`
has `* { border-radius: 0 !important }`, so every one in the tree is inert.
Removed the four it names. `SignatureDialog`'s literal colour is **kept**, with the
reason written down: it previews ink on paper and must match what lands in the PDF,
so a semantic token would show white ink in dark mode for a signature that saves
black. §46 read it as an oversight; it is a decision.

Noted, not fixed (FIXED 2026-08-04 in brief 58): **the backend has no `typecheck` script**, so its `test/`
directory has never been type-checked and carries two pre-existing supertest typing
errors. `src/` is still compiled by `nest build` under `turbo build`.

Tests **415 → 439** (backend 174 → 182, engine 70 → 82).

## 2026-08-04 — brief 67 (Image Viewer): pan, a rotation that survives, and "Fit" fixed in three apps

Brief 67 done. Pan, rotate
that persists via a canvas re-encode, and a refusal path with the reason on screen
for formats that cannot take one. 24 unit tests, zero new dependencies.

**The brief's EXIF item was measured wrong and deliberately not built.** It asks
for an orientation parse "applied as the initial transform"; the browser has been
honouring EXIF all along (`imageOrientation: from-image` is the default), so that
would **double-rotate every phone photo**. Two JPEGs with identical pixels, one
tagged `Orientation=6`: the tagged one reports `naturalWidth/Height` as 200×400
where the plain one reports 400×200, and `drawImage` receives the already-rotated
pixels. A canvas re-encode is therefore naturally orientation-safe — it bakes in
what the user sees and writes no EXIF, so the output cannot disagree with itself.
That is the third brief this sweep whose premise did not survive measurement
(after 90 and 66's "no tests").

**"Fit to window" had never fit anything, in three apps.** Image Viewer, PDF
Viewer and Slides had each hand-rolled a `ResizeObserver` in a `useEffect(…, [])`
against a ref that is **null on the first commit** — all three early-return an
"Nothing open" tree until `useOpenIntent` drains the intent in an effect. With `[]`
deps there is no retry, so the measured size stayed at its initial value for the
window's entire life. Image Viewer showed every image at 100%; PDF Viewer's
`containerWidth` stayed `null`, making `fitWidth && containerWidth` falsy, so Fit
width silently fell back to 100% zoom (canvas 595px in a 718px pane, vs 686px
after); Slides' fit target was `{0,0}` so `resolveScale` returned its
degenerate-input fallback of 1 and the slide overflowed the pane. Fixed once as
core's **`useElementSize`** — a ref callback, which binds whenever the node
attaches and has no dependency array to get wrong.

Two more, found the same way:

- **Image Viewer applied its scale twice.** The `<img>` is a flex child, so its
  layout box was already shrunk to the pane before any transform ran and
  `scale(fitScale)` shrank the shrunken box: fit came out a third of the right
  size and "100%" showed 638px of a 2000px photo. Now sized explicitly, transform
  reserved for rotation + pan, pane `overflow-hidden` so panning is the only way
  to move the image.
- **Slides had a second instance of the class**, independent of the pane:
  `slideBox` took one `offsetWidth` reading in an effect keyed on `[slideCount]`,
  which commits while pptx-preview is still laying out. It was **flaky, not
  consistently broken** — the same build measured 0.84 on one run and 1 on the
  next, which is precisely why one reading is not enough. Now observed.

Also: **navigating to a sibling silently discarded an unsaved rotation.**
`useUnsavedGuard` only guards closing a window, so an arrow key reset every
per-image state without a word — the same defect as rotate not persisting, just
harder to notice. It asks first now. And **a Tooltip on a disabled button never
opens**, so the reason Save was greyed out for a `.gif` was unreachable; there is
no dead button any more, the reason is inline.

Deferred with reasons in the brief: thumbnail strip, file actions (want Trash +
the `system` seam), and the large-image guard (no threshold measured). The listing
cache is **not** deferred — the brief's premise was wrong, the app already lists
once per window rather than per step.

Tests **439 → 463** (vitest 277, backend jest unchanged at 182).

## 2026-08-04 — brief 55 (File Manager): sorting, Icons view, Ctrl+H, one dialog dialect

Brief 55 done. 28 unit tests, zero
new dependencies.

**Two of its six items were already fixed by later briefs and the brief did not
know.** Properties shipped in brief 87; the Details list already had Size and
Modified columns, so item 2's premise ("no columns to sort by") was wrong — what was
missing was only the sorting. Stated here because acting on a stale brief is how a
second Properties dialog gets built. That is now four briefs this sweep whose
premises did not survive contact with the code (90, 66, 67, 55).

**The real hazard was where sorting happens, not sorting itself.** `sortEntries` was
called twice — in `FileManager` for the virtualizer count and keyboard nav, and again
inside `FileList` for rendering — and `FileList` was in fact being handed the **raw,
unsorted** query array while the virtualizer counted the sorted one. It lined up only
because it re-sorted identically. User-controlled sorting turns that into two chances
to disagree, whose failure mode is arrow keys moving to a different row than the one
highlighted. Now filtered and sorted **once**, in `FileManager`, and passed down;
`FileList` no longer sorts and `fileKind.ts`'s old `sortEntries` is deleted rather
than left as a second way to do it.

Decisions worth keeping: a directory's `size` is an inode size the user cannot see,
so two directories fall back to name; an unparseable `modifiedAt` sorts last rather
than returning `NaN` (which makes the order depend on input order *and* the engine's
sort); name is the tiebreak for every key so equal-size files never swap between
renders; and clicking a *new* column starts at its natural direction (A→Z for names,
biggest/newest first otherwise) instead of inheriting the previous column's.

**A draft I had to correct against Explorer rather than against my tests.** I first
special-cased directories to stay A→Z under a descending sort; two tests caught it.
Explorer reverses them, and folders running A→Z while the files beneath them run Z→A
from the same click reads as a bug — so the tests were corrected to match Explorer
and the reason written down at the comparator.

**Icons view** is virtualized with one virtual item per **row of tiles**. Count, size
estimate and the `scrollMargin` (which must be 0 with no `<thead>`) are all derived
in one place so they cannot disagree. `useListKeyboardNav` gained `columns`: Up/Down
move a row, Left/Right one tile, and Left/Right stay unclaimed in Details.

**One dialog dialect at last** (ui-conventions §44): the bespoke delete `<Dialog>` is
core's `ConfirmDialog`, whose `message` was widened from `string` to `ReactNode` so
the bolded filename survived — forcing plain text would have made the shared
component worse than the bespoke one it replaced. Failures now go through one
`failAction()` that raises the notification *and* sets the banner: the notification
is what gets noticed in a background window, the banner is what stays readable while
the user fixes it.

**A bug I introduced, and the hardening it earned.** Composing the pane's measuring
ref with the existing `listContainerRef` as an inline arrow **blanked the whole
desktop**: React re-runs a fresh-closure ref callback (cleanup then attach) every
render, `useElementSize` wrote state on attach, and that drove the next render —
an infinite loop surfacing only as minified React error #185 on a white screen. Fixed
at the call site with `useCallback` **and** in the hook, which now writes state only
when the box actually changed. That hook is a day old and has four call sites; it
must not be a footgun.

Measured in the production bundle (`uitest/fm55.mjs`, `uitest/fmscroll.mjs`): every
column sorts both ways with `aria-sort` tracking and clearing, Ctrl+H reveals and
hides, the grid renders 25 tiles at 96×92 across 5 wrapped rows in the same order as
the list, ArrowRight moves one tile and ArrowDown a whole row, and Details rows stay
a uniform 25.50px apart with **no cumulative drift** (0.5px over 24 rows). Zero page
errors.

Two lessons about probing a virtualized list, recorded in the scripts: only *mounted*
rows exist in the DOM, so assertions must check the rendered names are a
**subsequence** of the expected order, not equal to it; and `useFileSelection`
documents that a plain click on the sole selected entry *clears* it, so a probe that
clicks an already-selected tile reads a correct app as broken. Both cost a round.

Noted, not fixed: the Details row estimate is `29px` where rows measure `25.50px`.
Harmless (`measureElement` corrects mounted rows; only the scrollbar length is
slightly off) and it predates this brief.

Tests **463 → 478** (vitest 277 → 296, backend jest 182).

## 2026-08-04 — brief 56 (Terminal): reconnect proven against a real process kill

Brief 56 done. 25 unit tests,
two new first-party xterm addons (search, web-links).

**The reconnect is a decision table, not a retry loop.** "Retry on close" would have
been wrong: several closes are the user or the server saying *stop*. `closeReason.ts`
classifies first, off the codes in `pty.gateway.ts`/`pty-session.ts` — `pty-exit`
(the user typed `exit`) and `session-revoked` never retry, `shutdown` always does,
`1000` is a normal closure per RFC 6455 and gets a manual button instead.

**The 1006 ambiguity is the part worth remembering.** An unauthorized upgrade is
refused with a raw 401 and `socket.destroy()`, which the browser never surfaces to
script — a refused handshake and a yanked cable both arrive as 1006 with no reason. So
the brief's "must not retry forever against a 401" *cannot* be satisfied by reading
the close code. Covered instead by an `everOpened` flag (never-opened ⇒ refused at the
handshake, the case worth suspecting auth for) plus a bounded budget, after which the
hook asks `/auth/status` and reports the real cause rather than guessing.

**Two premises did not survive measurement — that is four briefs in a row now** (90,
66, 67, 55, and both halves of this one):

- **"No paste… not possible at all"** is wrong on this platform, and my own first
  implementation proved it: Ctrl+Shift+V produces one keydown **and** one native
  `paste` event on xterm's helper textarea, and xterm already writes that to the pty
  — so my handler made every paste arrive **twice** (`echo PASTED_OKecho PASTED_OK`).
  Returning `false` from `attachCustomKeyEventHandler` does not help; the paste event
  is not xterm's key processing. Keyboard paste now belongs to the browser, which
  also works for Cmd+V on macOS and needs no `clipboard-read` permission.
  Middle-click and right-click have no native path, so those keep `readText()` with a
  `notify()` on rejection — the genuinely missing part.
- **Reading the surface token is not enough to theme a terminal.** xterm's default
  ANSI 16 are tuned for dark; on `#f3f3f1` bright yellow/cyan/white are invisible, so
  every `ls --color` would have unreadable words. `xtermTheme.ts` carries a palette
  per mode with tests asserting each entry clears 3:1 on its own surface; on light,
  "bright" means more saturated, and `brightWhite` maps to near-black.

Measured in the production bundle, and the headline is a **real `kill -9` and
restart** rather than a mocked close: the terminal reconnects on its own with the
prior scrollback intact, is usable again, and `stty size` is still `28 86` — SIGWINCH
survives. Killed and left down, it gives up after exactly 5 attempts (1s, 2s, 4s, 8s,
8s), names the cause, keeps the scrollback and offers Reconnect. Theme measured in
**pixels** — `[13,13,14]` → `[230,233,236]`, switched live through the real Settings
UI with the Terminal already open. Computed styles cannot answer that one: xterm's DOM
renderer leaves `.xterm-viewport` at xterm.css's own `#000` whatever the theme says,
which had an earlier probe reporting black in both themes. Four open/close cycles
leave zero xterm nodes behind. No page errors anywhere.

Also: the xterm instance moved from `useState` into a ref built by a **ref callback**,
because xterm's API is mutation (`term.options.theme = …`) and React's immutability
rule refuses mutation of a `useState` value. And the whole socket lifecycle collapsed
into **one effect** with plain local closures — an earlier draft used `useCallback`s
with mirror refs, which needed a self-referencing callback for the retry and got
rejected by the lint rules twice.

`ui-conventions.md` §8/§46 updated: the Terminal's `bg-[#0d0d0e]` violation is gone,
and §46 now records that a light terminal needs its own ANSI palette.

Not done, deliberately: the unicode-width addon for CJK/emoji alignment — a third
dependency for a narrower problem, worth its own decision.

Tests **478 → 503** (vitest 296 → 321, backend jest 182).

## 2026-08-04 — brief 57 (Settings): the OS can rotate its own password

Brief 57 done. The OS had **no
way to change its password at all** — a password typed once at first-run could only
be replaced by deleting the database and losing the account, which for a system the
README recommends exposing behind a reverse proxy was a real gap.

`POST /auth/password` is authenticated (no `@Public()`), re-proves the **current**
password even though the caller already holds a session (a cookie is a bearer token;
a thief must not be able to lock the owner out), demands a TOTP code when TOTP is on,
enforces the same ≥10 minimum as first-run, and re-hashes with identical argon2id
parameters.

Three orderings inside it are load-bearing, and each has a test:

- **Verify the current password BEFORE validating the new one** — the reverse lets
  someone with a stolen session probe the strength rule, and get a distinguishable
  error, without knowing the current password.
- **Change the password BEFORE dropping sessions** — dropping first would sign the
  user out of every device on a *failed* change, a denial of service anyone with a
  session could trigger at will.
- **A no-op change is refused** — "succeeding" while evicting every other session
  would look like a rotation that rotated nothing.

**Every session dies, including the caller's**, and the caller gets a fresh cookie in
the same response. `destroyAll()` rather than "all but mine": the reason to rotate is
usually that a credential may have leaked, and the caller's current token is as
plausibly leaked as any other. **Throttled on login's own counter**, because the route
re-verifies the current password and is therefore an oracle for it — otherwise a
stolen session could brute-force from inside the OS while the lock screen stayed
protected. Only a failed *credential* check feeds the throttle; a rejected weak or
unchanged password is the user fumbling their form and must not lock them out.
**TOTP is untouched** by a password change, with a test, because silently dropping the
second factor would be the worst possible side effect of a security action.

**About this machine** was three hardcoded strings (`OS: ImbatranimOS`, `Shell: React
desktop on Alpine`, `Status: Developer Preview`) plus a `v0.1 · preview` footer, while
`/api/system/about` had always returned the real hostname, kernel, platform, arch,
uptime and `IMAGE_VERSION` and `package.json` was at 1.0.0. Now five rows from the API,
with the version lifted into `Settings` so the panel and the footer come from one fetch
and cannot drift. The error state says it could not *read* the machine rather than
asserting something false — the old rows could never fail, which is exactly what was
wrong with them.

Under the change form, stated plainly rather than implied: **there is no password
recovery**, and the only way back in is deleting the data volume. The brief rejects a
reset flow and is right — with one local account, any recovery path is a back door.

Verified with **two independent browser contexts** (separate cookie jars, so two
genuinely signed-in browsers): after the change the changing browser is still
authenticated and the other is not; a *failed* change signs nobody out; the old
password then 401s at login and the new one 200s. About renders `hostname=vm`,
`kernel=6.18.5-fc-v18`, `uptime=13m`, `IMAGE VERSION=1.0.0-dev` matching the API field
for field, and the footer reads `v1.0.0-dev`.

Backend **192 unit + 46 e2e** (was 182 + 36). Frontend vitest **321 → 336**.

Still worth a todo: **TOTP recovery codes.** Lose your phone today and you are locked
out with no fallback — the same class of gap this brief just closed for passwords.

## 2026-08-04 — brief 58 (System Monitor): the kill asks first, and the OS knows its own pid

Brief 58 done. All five problems
closed, plus a piece of missing test infrastructure the work itself exposed.

**The kill now confirms**, naming the process and pid, with the outcome through
`notify()` instead of an inline "not permitted" sitting in a virtualized row that
scrolls away. The case worth building: `/api/system/about` now reports `serverPid`, so
the backend's own row is marked `(this OS)` and killing it gets a *different* dialog
saying it will disconnect every app and end the session. **Warned, not forbidden** — a
real OS lets you shoot your own foot, it just should not happen by accident. The kill
was already uid-scoped, but the backend runs as that same uid, so "you are allowed to"
and "you meant to" are different questions and only the client can ask the second.

**Three of the new stats were already being measured and thrown away.** Per-core CPU
came free — `sampleCpus()` computed per-core samples and then summed them, discarding
the detail. Swap comes out of the same `/proc/meminfo` read as memory (reading twice
would be two syscalls and two chances for the halves to disagree about one instant).
Load average and uptime are one call each. Only network is genuinely new.

**Two `/proc/net/dev` traps, both now tested.** Loopback *must* be excluded and that is
the load-bearing one: in this OS the desktop talks to its own backend over `lo` — every
file read, every stats poll, the whole PTY stream — so counting it would report the
machine's internal chatter as network traffic and a box with no network at all would
show megabytes. And there may be **no space after the colon**: once a counter outgrows
its column the kernel prints `eth0:123456789012` flush against it, so tokenising the
line on whitespace reads the byte count as the interface name — only on the busy
machines whose numbers you care about.

**`cpuPercent` is now `number | null`** and renders `—`. The first poll has no baseline,
so nothing is known, and a confident `0.0` for a busy process is a lie that lasts 1.5s.
An existing test asserted `=== 0` on the first poll; that encoded the behaviour being
fixed, so it was changed deliberately with the reason written into it.

**History with no charting dependency**: a 120-sample ring buffer (~3 min at the
existing poll), gone when the window closes — honest, since nothing records while the
app is shut. The scale is **fixed at 0–100, not auto-fitted**, and the tests pin that:
auto-fitting would make a series wobbling between 0.1% and 0.4% fill the box and turn
idle noise into a crisis.

**Found while working: the backend was never type-checked.** `nest build` rejected a
change `turbo run typecheck` had just passed, because the backend had **no `typecheck`
script** — only `build` ever checked `src/`. It also carried two long-standing supertest
typing errors in `test/`, which is presumably why nobody added one. Both fixed:
`binaryParser` takes `unknown` and narrows (superagent declares its parser's first
parameter as its own `Response` type, so a `ReadableStream` parameter was never
assignable, even though the runtime object *is* a readable stream — which is why it
worked), and the script exists. `turbo run typecheck` went 25 → 26 tasks. This closes
the "noted, not fixed" item from the 2026-08-03 brief-66 entry.

Also worth remembering: I filtered away the error I was hunting. `tsc | grep "^src/"`
matches nothing when tsc emits colour, because the line begins with an ANSI escape.

Verified in the shipped bundle by spawning a **real** `sleep 600` in the container: the
confirm names it, **Cancel leaves it alive** (checked with `kill -0` from outside the
browser), confirming really ends it, and the backend row produces the backend-specific
warning. `loadAvg {0.34, 0.62, 0.3}`, 4 per-core cells for 4 cores, real network rates,
and this swapless host reports zeros → "none configured". First poll renders `—`; the
filter narrows to one row by name and by pid; sparklines grow 3 → 8 points. No page
errors.

Tests: backend **208 unit + 46 e2e** (was 192 + 46), frontend vitest **336 → 353**.

## 2026-08-04 — brief 59 (Notepad): one filesystem, and the save spine it was assumed to have

Brief 59 done. 36 unit tests, one 183-line
private component deleted.

**The brief was wrong about its own biggest item, in a way that inverted the work.** It
lists autosave under "rejected" and puts "the save spine: `useOpenIntent`,
`useSaveHotkey`, `useUnsavedGuard`, the dirty `•` … and the close guard" under *must
preserve* — but **Notepad was the autosaving app**, writing on a 1-second debounce after
every keystroke and using none of those hooks. No dirty marker, no Ctrl+S, no close
prompt. So the brief's non-change was its largest change: converting Notepad *to* the
spine it was believed to already have. That is the fifth brief this sweep whose premise
did not survive contact with the code (90, 66, 67, 55, 56, and now both halves of 59).

Explicit save is the right way round here: there is no version history and no undo
across a reload, so a debounce put a stray keystroke on disk within a second with
nothing to recover from. The reload path is now careful about the case the old code
could not be — when the file changes on disk **and** the user has unsaved edits, the
new content is deliberately *not* adopted, because silently replacing what someone is
typing is the worst available resolution.

**Second half of the root problem, unmentioned by the brief: a `.txt` in your home
directory opened nothing at all.** `openWith.ts` gated Notepad to `onlyRoots:
['notes']`, so `home/notes.txt` resolved to null — no app claimed it and the
double-click was silently swallowed. A test left by brief 65 already recorded this as
"a dead end … brief 59 has a test to flip", and it is flipped.

The migration decision: default to `home`, keep `notes` reachable, and decide **per
install** rather than storing a flag — `notes` while it still holds files, `home`
otherwise. Silently switching would show a returning user an empty home directory and
read as "my notes are gone", which is worse than the inconsistency being fixed. The
store now holds `{ root, path }` instead of a bare path, because a path alone became
ambiguous the moment the app stopped being hardwired: `Documents/todo.txt` exists in
both roots, and a window remembering only the path would read one and save to the other.

Find/replace is pure and tested because each piece has a silent failure in it: an empty
query must not report a match at every position; `aa` in `aaaa` is two matches not
three; and **replace-all scans the original and assembles a new string**, because
replacing in place re-searches text that already contains the replacement, so `a` → `aa`
never terminates. The query is literal, not regex — typing `(` into a find box must not
throw. The size guard refuses >1 MiB and **hands the file to Code Editor** rather than
just saying no, reading the size from the directory listing (downloading a 200 MB log to
discover it is too big to open is the problem the guard exists to avoid).

Measured in the shipped bundle: double-clicking `note59.txt` in home opens Notepad and
the toolbar badge reads `home`; Ln/Col tracks the caret (`Ln 1` → `Ln 3` after two
ArrowDowns); find reports `1 of 8` and a miss says **"No results"** in words rather than
colour alone; the dirty `•` appears and **the file on disk is still unchanged at that
point**, proving autosave is gone; Ctrl+S writes it and the marker clears; a 1 MiB `.log`
is refused with an explanation and Monaco opens it. No page errors.

Probe lesson worth keeping: a **>1 MiB JSON `PUT` to `/files/content` silently 413s**, so
the first version of that test was exercising a file that had never been created. Big
fixtures go through multipart `/files/upload`.

Tests: frontend vitest **353 → 389**, backend unchanged at 208 + 46.

## 2026-08-05 — brief 60, Markdown Editor: an authoring tool, not a preview pane

Toolbar, keymap, scroll sync, draggable split, outline rail, images into the real
filesystem, and lazily-loaded syntax highlighting. Brief moved to
done/60-markdown-editor-authoring.md.

**The first brief in this run whose problem list was accurate.** Five apps in a row
had briefs that misdescribed their own code; this one's six problems were all real.
What it got wrong was one-directional: it framed images as a missing *input* ("no
image paste"), and the *output* path was broken too — a document that already
contained an image at `docs/shot.png` never showed it, because the src went to the
**web origin** rather than the filesystem. In an OS whose selling point is real files, the
markdown app could not see them. Two neighbours fell out of the same fix: remote
images are refused by the shipped CSP with no explanation (now a labelled chip), and
inline `data:` images rendered as nothing because react-markdown's own sanitizer
strips the scheme (now permitted for image `src` only, `data:text/html` in an `href`
still stripped, both pinned by tests).

Not in the brief at all: **links in the preview navigated the whole desktop away.**
An `<a href>` in there is a live link inside the single-page app hosting the entire
OS, so clicking one in someone's README replaced the desktop, unsaved buffer
included. External links now open in a new tab with `noopener` — this page holds an
authenticated session — `#anchors` scroll the preview's own container (headings
gained `id` slugs, so a document's table of contents works), and relative links are
intercepted.

Scroll sync is anchored on **every** block, not the brief's headings-only proposal: a
checklist or a changelog has no headings and would get no sync at all. The editor
half is the part nobody plans for — a textarea exposes `scrollTop` and nothing else,
and `line * lineHeight` is wrong as soon as a line wraps, which in prose is every
line — so line tops are *measured* with a mirror element, capped at 4000 lines.
Measured on a 2800px document with one full-width image: anchored sync lands the
target heading 0px from the top, proportional would be **140px** out. On pure prose
the two agree, which is precisely how this ships broken.

The toolbar does not go through React state, and that is deliberate: assigning
`textarea.value` — which a state update does — **clears the element's undo history**,
so one Bold click would cost the user every undo step they had. Edits apply as a
selection plus `execCommand('insertText')` over the minimal changed span. Measured:
Ctrl+Z reverses a toolbar edit and keeps going into the typing before it.

Found in the browser and not in review: **Ctrl+K inserted a link and opened the
command palette on top of it**, because the shell binds `mod+K` globally on `window`.
`stopPropagation` at the React root fixes it; the shadowing is now a documented row
in the shortcut registry, with the same "only while X has focus" note File Manager's
`mod+H` carries. Headings are on `mod+shift+1..3` because `Ctrl+1..9` is a reserved
browser accelerator a page cannot cancel, and shifted digits match on `event.code`
since `Ctrl+Shift+8` arrives as `key: '*'`.

Highlighting adopted with the numbers the brief asked for: the lazy chunk is
**53.68 kB gzipped** (167.79 kB raw) plus 0.32 kB of CSS, loaded only when a document
turns out to contain a fence, and the loader costs 0.26 kB in the editor's own chunk.
Dropping eight of sixteen grammars saved **0.19 kB** — the engine is the entire cost,
so a shorter list buys nothing and extending it later is nearly free; lowlight's
`common` (37 grammars) would not be. The theme is hand-written against the OS tokens
rather than an imported highlight.js stylesheet, which hardcodes a palette that looks
wrong in half the desktop's themes and contradicts the locked B&W + accent identity:
comments recede, declarations are bold, literals take the accent.

Two more, unasked: **task checkboxes are clickable** (remark-gfm renders them
`disabled`, which is right for a static preview and useless in an editor), and
`md-preview` — a class with no CSS anywhere in the repo — is now load-bearing for
the anchor lookup and the highlight scope.

An environment note worth keeping: installing a dependency with the **default node22**
rebuilt `better-sqlite3` against the wrong ABI, and 37 backend tests started failing
with "Module did not self-register" — nothing to do with the code. `PATH=/opt/node24/bin
npm rebuild better-sqlite3` restores it. Use node24's npm for installs in this repo.

Tests: frontend vitest **389 → 492** (103 new in a package that had none), backend
unchanged at 208 unit + 46 e2e, `turbo typecheck lint test format:check build` green
across 94 tasks. New dependency: `rehype-highlight` (pulling lowlight + highlight.js),
justified by the measurement above.

## 2026-08-05 — brief 68, Media Player: remember the queue, name the codec, keep the volume

Persistence (volume, mute, rate, repeat, shuffle, per-file resume), shuffle and repeat on a
derived order, durations in the queue, sidecar subtitles, and the deferred keys from brief
89. Brief moved to
done/68-media-player-playlist-and-codecs.md.

Six of its seven problems were real. The seventh — "an unplayable codec is a black box" —
was **half-fixed already** by the work around brief 89, which the brief predates: the error
mapping, the overlay and the "Download instead" button existed. What was missing was
naming the file (the queue auto-advances, so the message was about an unidentified one of
twelve tracks), a container hint, a `notify()` for when the window is behind others, and a
test. Deliberately still not done: skipping a failed track and carrying on, which VLC does
and which here would make the diagnosis invisible again.

Two bugs the brief did not know about. **The Open dialog offered formats the app rejects** —
its extension list had drifted from `mediaKind`, offering `avi`/`weba` (pick one and you got
"Unsupported file type", a dead end reached through the app's own dialog) and omitting
`oga`/`ogv`; it is now derived from the same constants. And the icon-only transport buttons —
Prev, Next, Play/Pause, Mute — carried a `<Tooltip>` and **no accessible name**, which a
tooltip is not. Found because the probe could not address them.

Subtitles have no `<track>` element, for two measured reasons: `/files/download` serves
`application/octet-stream` and a text track is only parsed as `text/vtt`, and the usual
`blob:` workaround is refused by the shipped CSP — there is no `media-src`, so `<track>`
falls back to `default-src 'self'`. Cues are therefore parsed in-app (one parser for WebVTT
and SubRip) and pushed in with `addTextTrack` + `VTTCue`: no new route, no dependency, and
**no CSP relaxation**, which matters because widening the policy is human-gated here.
Whether a cue is actually painted is not queryable — `activeCues` stays populated when a
track is `hidden` — so it was measured by screenshotting the video frame with subtitles on
and off and comparing bytes.

Three design errors the browser caught, all mine:

- **Shuffle pinned the playing track first** so switching it on would not "jump away". That
  re-derives the order on every track change, so Next re-permutes the queue: a three-track
  folder played **b, c, b**. The pin is gone; the order depends only on paths + seed, and a
  full cycle provably returns to its start.
- **Repeat-one did nothing.** Re-selecting the path already playing changes no state, so
  nothing remounted and the track just stopped. The element replays itself now.
- **Repeat-one disabled Next** on the last track. A repeat mode that disables navigation is
  a bug; manual moves wrap, only `ended` replays.

Resume remembers nothing under 60s and treats the last 15s as finished, so short clips
accumulate no state and the credits are never offered as a resume point; writes are
throttled to one per 5s (a `timeupdate` fires ~4×/second) and the map is capped at 200 with
the least-recently-written dropped. Durations come from a detached element with
`preload="metadata"` — sequential, capped at 60 tracks, cached per session, because this is
the one feature here that can otherwise fire dozens of requests nobody asked for.

Prefs are hand-rolled localStorage (still zero non-core dependencies in this add-on). The
brief wants them on brief 49's durable dotfiles and it is right, but **`CONFIGS_DIR` is
declared in the backend env schema and used by no module** — there is nowhere durable to put
them yet. One function to move when 49 lands.

Probe technique worth keeping: all the media was generated **in the page** — WAV bytes
written by hand (a 150-second file for the resume test) and a canvas recorded with
`MediaRecorder` for real vp8 video — then uploaded through the API. Real decodable files the
backend range-streams, with no binary fixtures in the repo.

Tests: frontend vitest **492 → 550** (58 new here, which had 7), backend unchanged at 208 +
46. All 94 turbo tasks green.

## 2026-08-05 — brief 69, Snipping Tool: say what it can capture, and destroy what it redacts

A launcher instead of an ambush, delay capture, an opaque redaction beside the pixelate one,
per-region detection of what a DOM raster cannot see, and reopening a saved capture. Brief
moved to done/69-snipping-tool-honest-capture.md.

**The question the brief asked to have answered — is the Terminal actually captured? — is
yes.** Measured against ground truth rather than asserted: the browser's own screenshot of a
rectangle over a text-filled Terminal, versus the tool's capture of the same rectangle. The
per-row ink profiles correlate **0.986 at a 0px offset**, with total ink 31% vs 39%; that gap
is subpixel versus grayscale antialiasing, not missing glyphs, and the stacked pair reads
identically by eye. It is contingent, as the brief suspected: xterm runs its DOM renderer
here (measured: zero canvases inside `.xterm`) and `@xterm/addon-webgl` would silently
invert the answer — which is why the new detection looks at what is in the region rather than
at a list of apps.

Two probe bugs produced a confident wrong answer before that number: opening a Terminal
window does not focus xterm's textarea (so the first comparison was of two empty prompts),
and taking the ground-truth screenshot *after* launching the tool put the tool's own window
inside the rectangle (so the two images were of different desktops, and correlation fell to
0.5). Both are the same lesson: when a measurement disagrees with the picture, suspect the
measurement.

**Item 3 was wrong.** "Five annotation tools exist, but not the one with a real purpose" —
the fifth *was* the redaction tool, pixelate, sampling from the pristine base image. But the
brief's reasoning survives its own error: it argues for opacity because a blur can be
reversed, and so can a mosaic — recovering pixelated text is a solved exercise, and the old
`8×ratio` blocks were squarely in range. So **Black out** (flat, opaque, fixed colour, first
in the toolbar) now sits beside a much coarser pixelate, and the labels say which is which.

**`getDisplayMedia` is rejected**, which the brief flagged as its one contested call. It
captures the host browser surface — chrome, other tabs, whatever the user picks in the
browser's own picker — and the illusion this project rests on is that the tab *is* the
display; it also needs a permission prompt per capture, which is the same ambush the
launcher exists to remove. The gap it would close is now *visible* instead: the region is
scanned for canvas, video and cross-origin images, and the capture carries a dismissible
banner naming what may be missing. Deliberately "may not" — whether an element survives
depends on the browser and on how it draws itself.

The hijack is fixed (the app opens to Region / Whole desktop / after 3s / after 5s / Open a
saved capture, and arms only on a choice), and Escape now returns to that launcher instead of
closing the app. Half of the brief's complaint there was already false: the overlay has
always carried a "Drag to select a region · Enter for the whole desktop · Esc to cancel"
hint. Delay capture's countdown badge is `pointer-events: none` — load-bearing, since the
whole purpose is photographing things that vanish when clicked — proven three ways, including
opening a real menu mid-countdown.

The `calc(100vh - 140px)` line was real but not for §16's reason: this stage is a full-screen
portal, so `100vh` genuinely is its height. The bug is the hardcoded 140px of chrome under a
**wrapping** toolbar. Now flex-sized; measured at 1280×577 the canvas sits 13px inside its
stage instead of overflowing.

The redaction check is the brief's verify-bar item, done as a browser measurement rather than
a unit test: the saved PNG is fetched back off the filesystem, decoded, and the pixel inside
the redacted rect read out — `[11,11,13]` where it was `[236,236,233]`. A unit test could
only have checked a canvas mock; this checks the file.

Tests: frontend vitest **550 → 568** (18 new in a package that had none), backend unchanged.
All 95 turbo tasks green, no dependency added.

## 2026-08-05 — brief 70, Calculator: every key reachable, then worth reaching

Scientific mode on the existing evaluator, memory keys and a tape, a measured `minSize`, and
full precision through a chained calculation. Brief moved to
done/70-calculator-reach-and-depth.md.

**Item 4 was already done, and was hiding a worse bug.** The brief says `0.1 + 0.2` renders as
`0.30000000000000004`; `formatResult` had been rounding to 12 significant digits all along, so
it read `0.3` before this brief started. But the brief's *reasoning* — "keep full precision
internally" — pointed at a real defect nobody had spotted: only the rounded **string** was
kept, and the next operation re-parsed it, so `1÷3` then `×3` gave `0.999999999999`. A number
token now carries an optional `exact` value beside its display text: the expression shows
`0.333333333333×3` and evaluates to exactly `1`. The display says when it is rounded and a
copy button hands over `0.30000000000000004`.

**The layout diagnosis in the brief is backwards.** It blames the keypad for losing the flex
fight, but `flex-1` on the display already meant the display shrinks first and `flex-none` kept
the keypad at its natural height. What was missing is a floor for the display and, mainly, an
**honest `minSize`** — the manifest's 280×420 predates Programmer mode and was never measured.
Scientific is the tallest mode: 276px keypad + 27px memory row + 36px display floor + ~29px
tabs + ~32px chrome = 400px before the display shows anything, so `minSize` is now 300×430.
Verified by measuring every key's rect against where the taskbar starts, at 1400×900, at
1280×577, and at exactly 300×430.

One measurement to pass on: a window **opened** at 1280×577 is fine; a window opened tall and
then squeezed by shrinking the desktop puts its keypad ~200px below the taskbar. That is brief
52's own recorded follow-up (reflow-on-resize, and `restoreLayout` not re-clamping), left alone
deliberately — it belongs to the window manager, not to this app.

Scientific mode extends the **same** tokenizer rather than forking one, so Basic is unchanged
by construction (its expressions are a strict subset) and the two tabs cannot drift. Three
details the tests forced out: `^` must be right-associative (`2^3^2` is 512, and the loop that
was there would have said 64); factorial cannot be folded into the number as it is read,
because at the closing paren of `(2+2)!` the value does not exist yet — it is a postfix token
emitted straight to RPN; and function names must be matched before constants, or the `e` in
`exp` is read as Euler's number. Domain errors explain themselves (`sqrt(-1)` → "sqrt needs a
value that is not negative") instead of returning NaN, and `=` closes parentheses the user left
open. **No `eval`, no `new Function`** — grepped as well as read.

Memory and tape are session-scoped and live at the `Calculator` level so they survive a Basic ⇄
Scientific switch. **Programmer mode takes neither**: BigInt at a fixed 64-bit width, where a
double from the register would be right in one tab and wrong in another.

Probe lesson: the Programmer check reported "base conversion is broken" and it was not —
**Programmer mode opens in HEX**, so typing `255` and pressing HEX changes nothing. Diagnosed by
writing a unit test for `setBase`. That mode now has 9 tests of its own (all four bases and
back, AND/OR/XOR, shifts, `NOT 0` = `18446744073709551615`, division by zero), because it is on
the must-preserve list and had none.

Tests: frontend vitest **568 → 647** — 79 new in a package that had **zero**, which is worth
naming: 1123 lines of arithmetic engine had shipped untested.

## 2026-08-05 — Brief 71: Clock, the countdown off-by-one and the storage decision for two apps

Brief 71 done. The first
brief in this run whose problem list was **accurate in every item**: the `Math.round`
was exactly where it said, the disclosure it told me not to touch was already there
and already right, and the storage complaint was correct for the reason it gave. The
work was to do it, not to correct it.

`Math.round` → `Math.ceil` in `formatClockDuration`, with the comment the brief asked
for on **both** formatters explaining why they differ — a countdown answers "how long
until it fires?" so any non-zero remainder reads at least `00:01`; a stopwatch answers
"how much has passed?" so unelapsed time must not be shown. Sampled from inside the
page on a 6-second timer: `00:06` for 1036ms, then 983 / 1018 / 993 / 992 / 1013ms,
and `00:00` first at 6036ms — the instant it fires, not 400ms early.

The brief's verify bar asks to watch a **5-second** timer, which the app could not
express: presets are whole minutes and the custom box parsed minutes, so `1:00` was
the floor. `parseDurationInput` now keeps a bare number meaning minutes (what the box
always meant) and reads a colon form as clock parts — `0:30`, `1:30`, `1:02:03`.

**Found by the probe, in no brief:** pressing Start on that 6-second timer flashed
`00:08` for 263ms. `useNow` freezes while inactive, so the first render after `active`
flipped true used a `now` from before the click and `endAt - staleNow` exceeded the
duration. Fixed twice: a zero-delay catch-up tick beside the interval, and
`remainingMs` clamped to `durationMs` — a countdown can never have more time left than
its own length, which is worth asserting in code whoever calls it.

**The storage decision, landed once for Clock and Calendar (brief 72): there is no new
mechanism.** A typed table per domain plus a NestJS module, exactly as `todos`,
`sticky_notes` and `bookmarks` already do. A generic key-value blob store was
considered and rejected — it would accept a malformed alarm time silently, where DTOs
reject `7:00`, `25:00` and `MTWTF..` at the door. Brief 72 should copy this shape
rather than invent a second one. Two deliberate choices inside it: rows map to
**camelCase at the service boundary** (the older modules leak `pos_x` and `created_at`
into React props; new surface starts clean, old ones keep their shape because changing
them is a client-visible break for no user gain), and **`lastFiredAt` is opaque to the
server** — a "07:00" alarm is due by the *viewer's* wall clock, so a server clock
deciding it would be a second, disagreeing source of truth.

The migration is a `POST /clock/import` that refuses a non-empty table, in a
transaction, so two tabs opening at once cannot double every alarm. Imported alarms
get the **every-day** mask because that is what they did before repeat existed;
importing them as one-shots would quietly change what the user had. Unreadable
entries are counted and reported rather than dropped. Verified by seeding the exact
zustand blob the old app wrote: both alarms and the world clock adopted, the legacy
key removed, two notifications raised, and everything still there after a reload with
no clock `localStorage` at all.

**Snooze has to live in the window**, because `notify()` raises a toast and there is
no notification-action API — a Snooze reachable only from the notification centre is
one the user cannot press. A ringing alarm banners above the tab strip, visible from
every tab. Snoozing patches `enabled: true` as well as `snoozedUntil`: a one-shot
alarm has just disabled itself, and without the re-arm the snooze silently never
arrives. A pending snooze also suppresses the scheduled time, or snoozing at 07:00:10
rings again at 07:00:11 while the clock still reads 07:00. Waited for a real minute
boundary to check all of it, including the one-shot disabling itself with
`lastFiredAt` set and the row reading "Snoozed — rings again at 17:29".

Multiple timers without reintroducing drift: the transitions moved into `timerModel`
as pure functions taking `now`, one shared interval for the tab, nothing counting
ticks. Against a genuinely backgrounded tab (a second page brought to the front, so
Chromium really throttles) the display read `03:49` after 72s away where the wall
clock said `03:49`.

Two UI facts worth carrying: **core's `Input` forwards `className` to the `<input>`**
and leaves its own wrapper div intrinsically sized, so sizing the component does
nothing to its footprint — the width must go on a wrapper you own; and **the spacing
scale is rem against a 13px root**, so `w-36` is 117px, not 144, which is why the
original `w-28` (91px) clipped the time field to `:24 PM` in a 12-hour locale.

The core scheduler stays unbuilt, as the brief directs — a closed app has no code
running and the honest fix is OS-level, so no half-scheduler went into Clock. The
existing disclosure stays, extended by one sentence now that the alarms genuinely are
in the container.

Tests: frontend vitest **647 → 701** (54 new in a package that had **zero**), backend
e2e **46 → 59**, unit unchanged at 208. All 97 turbo tasks green. Zero new
dependencies.

## 2026-08-05 — Brief 72: Calendar, the storage mechanism reused and recurrence that stays a rule

Brief 72 done. The storage
complaint and the recurrence gap were exactly right; two smaller items were not — one
was **already implemented**, and another had been **fixed by a different brief** since
this one was written.

**Storage reuses brief 71's shape on purpose.** A `calendar_events` table, camelCase at
the service boundary, class-validator DTOs, global `SessionAuthGuard` (the e2e asserts
401 on all five routes). Fifth app to persist here, nothing invented: the DTOs reject
`FREQ=HOURLY`, `interval: 0`, a `2026-7-6` exception date and an off-palette colour at
the door, which is the whole argument against the generic blob store that brief 71
already rejected. `POST /calendar/import` serves both the one-time `localStorage`
hand-over and ICS import, differing only by an `onlyIfEmpty` flag.

**`reminderFired` is deliberately not migrated.** It was a persisted boolean per event
and that model cannot survive recurrence — the first ring would silence every later
occurrence of the series forever. The guard is now `eventId:YYYY-MM-DD` in a
session-scoped Set; `FIRE_WINDOW_MS` already prevents replaying old triggers, so
persistence would only add silence for a reminder that is still due.

**Recurrence stays a rule.** No library, `dayjs` remains the only date dependency, and
instances are never materialised — a weekly standup is one row and the views ask for the
occurrences in the window they paint. Two behaviours that look identical and are not,
both now pinned: a month too short to hold the date (Feb for a "31st" rule) generates
nothing and therefore **consumes no `count`**, while an instance removed by an
**exception does** consume its index and its count. My first test asserted the opposite
of the former; the implementation was right and the test was wrong. Jan 31 also does not
slide to Feb 28 — sliding invents an occurrence on a date the user never picked.

**The three edit scopes are pure plans** (`seriesEdit.ts` returns patch/create/delete
rather than mutating), which is what made the subtle case obvious: "all events" must
apply the change as a **delta**, so editing the third Monday to 10:00 moves the series to
10:00 *on its own original date*. Setting the series start to the edited occurrence is
the obvious implementation and it silently deletes every earlier occurrence. "This
event" detaches (exception + standalone event, no override table). "This and following"
splits, dividing a `count` — 10 split at the third leaves head-ends-on-a-date and
tail=8, still ten in total — and collapses to "all" at the first occurrence, because
truncating a series to end before its own start leaves an empty series behind. A test
expands both halves and asserts they cover the original dates exactly once each.

**ICS refuses to pretend.** All-day `DTEND` is written exclusive as the spec requires
(the classic off-by-one), times are floating local with no `TZID`, and an RRULE outside
the subset — `FREQ=MONTHLY;BYDAY=-1FR` — imports as a single event and increments a
counter rather than becoming "monthly on the 26th", which would be wrong every month
with no way to notice. Round-tripped through the real filesystem via the OS save/open
dialogs.

**Two brief items that were not what the brief said.** "No all-day events" is wrong —
`allDay` was in the type, the dialog and both views since Wave C. The real gap was
multi-day **rendering**: both views filtered on `isSame(event.start, day)`, so a
three-day trip was visible on its first day and invisible on the other two (measured: 1
cell, now 4). And "the bottom row clips at 1280×577" was **already fixed by brief 52's
window clamp** — measured at that viewport, the window is clamped to 533px and the last
row's bottom is 513 against a taskbar top of 533. The `minSize` was still dishonest
though, for a different reason: the grid compresses rather than overflows, so the
question is not "does it fit" but "does it still say anything", and at 480×380 a week row
is **25px** — the date number and nothing else, six times over. Below 520px wide the
toolbar also wraps and eats 31px of grid. Now 520×400, where a row is 46px.

**Found while probing, in no brief.** A midnight-crossing timed event was drawn as an
all-day banner, turning a 22:00→02:00 night shift into a two-day bar with no times; the
banner is now all-day only and timed events clip per day (measured as two blocks,
`top:1056 h:96` and `top:0 h:96`). And unticking "All day" on a month-cell creation left
a midnight-to-midnight 24-hour block — it now snaps to 09:00–10:00, unless the event
spans more than one day.

Also delivered: an **Agenda view** (the more useful reading of "day or agenda" — a day
view is a week view with one column) which is the only place **search** is meaningful,
and a six-colour palette shared by all three views through one module so an event cannot
be amber in one and blue in another.

Tests: frontend vitest **701 → 782** (81 new in a package that had **zero**), backend
e2e **59 → 80**, unit unchanged at 208. All 98 turbo tasks green. Zero new dependencies.

## 2026-08-05 — Brief 73: Todo, and an ordering bug hiding under a wrong problem statement

Brief 73 done. Due dates, priority, one
level of lists, bulk actions and keyboard-first adding all landed as specified. Two of
the six problems were **not what the brief said**, and the one it got half wrong was
sitting on a real bug it had not noticed.

**"No ordering" is half wrong.** Manual drag-to-reorder has been there all along and
works end to end — a `useDrag` handle, `PATCH /todos/reorder`, a transaction writing
`position`, `ORDER BY position ASC`. What was missing is the **priority flag** and
**sort options**. But the brief's instinct that ordering was unreliable was right for a
reason it did not give: `reorder(ids)` wrote positions **1..N onto whatever ids it was
handed**, and the client hands over the *visible* rows. Reordering on the Active tab
therefore stamped 1..N over the completed rows' positions, two todos ended up sharing
position 3, and `ORDER BY position` was free to pick either. It looked correct because
the list being renumbered was exactly the list on screen. `reorder` now treats the ids
as a **relative** reordering of a subset — normalise to 1..N, find the slots those ids
occupy, place them into those slots in their new order — so rows the client cannot see
keep their exact places. Measured with `b`/`d` completed: Active `[a,c]` swapped gives
`c@1 b@2 a@3 d@4`, positions still unique, surviving a reload.

**The `position` column shipped with `DEFAULT 0`**, so every row predating it tied at
zero and the reorder above wrote over ties. The migration normalises to 1..N by
`(position, id)` and runs only when there is something to fix. `DbService.migrate()`
became public to test that: a `:memory:` database is per *connection*, so re-running
`onModuleInit` silently hands back an empty one, whereas `migrate()` is idempotent by
construction and can just be called again.

**Item 5's clipped input measures fine, and I did not prove why.** At 1280×577 with a
26-row list the add input sits 66px *above* the taskbar. I tried to isolate whether
this brief's `min-h-0` is what fixed it by stripping the class live, the strip hit a
nested element inside core's `ScrollArea` (which has its own `overflow-hidden`, so its
min-content was already zero), and **that experiment proved nothing** — so no cause is
claimed. Most likely brief 52's clamp, same as Calendar's equivalent item. The
`minSize` did need changing for a different reason: two new header rows mean 130px of
measured chrome, which left the old 280×300 with 138px of list, under four rows. Now
300×340.

**Due dates store the deadline instant, not the day.** A date-only due date is
`23:59:59.999` of that day, so `isOverdue` is a plain `dueAt < now` — correct across a
day boundary by construction, with no special case in any caller. The alternative
(store midnight and remember to treat it as end-of-day) pushes that reasoning into
every call site, which is where off-by-a-day bugs live: a todo due "today" would read
as late from 00:01. The cost lands on *display* instead — a `23:59:59.999` value is
shown as a bare date, so someone deliberately picking 23:59 gets a label off by a
minute. Cheaper than being off by a day in the comparison, and taken deliberately.
Overdue uses `error` tokens only; due-today gets a plain emphasis and the two states
are exclusive.

**Manual order does not float priority.** Priority leads the `due` and `created`
comparators and is purely a marker in `manual`, because a list that reorders itself
after you drag it is not a list you can arrange. Dragging is disabled outside manual
order for the same reason, and the toolbar says so instead of leaving a dead handle.

The module also moved to **camelCase at the service boundary** with `completed` as a
real boolean — it arrived as `0 | 1` and the frontend type read
`completed: boolean | number`, which is a type admitting it had a problem. Brief 71
deliberately left older modules alone, but this brief rewrites both sides in one
commit and Todo is the only consumer, so the exception is bounded.

**Found while probing, in no brief:** "Clear completed" was a **dead button on the
Active tab** — its count came from the loaded list, which by definition has no
completed todos, so it was disabled exactly where a user would reach for it. It now
asks without a number and reports what the server deleted. Write failures also
notified nowhere: a rejected PATCH rolled back and the row silently sprang into its
old state. And a query-key collision caught while writing it — lists under
`['todos','lists']` would be swept up by `peekTodos`'s `['todos']` prefix and
flattened into its `Todo[]`.

**Handed to brief 75 (Bookmarks):** `PRAGMA foreign_keys` is never enabled on this
connection, so `bookmark_links … ON DELETE CASCADE` is decorative, and
`removeGroup` deletes the group without its links — deleting a bookmark group
**orphans every link in it**. Not fixed here; enabling the pragma globally would change
behaviour for a module this brief has no business touching. Todo's own list deletion
therefore unfiles its todos and deletes the list in one transaction rather than
trusting an FK — which is the right behaviour anyway.

Tests: frontend vitest **782 → 811** (29 new in a package that had **zero**), backend
e2e **80 → 101** (21 new), unit unchanged at 208. All 99 turbo tasks green. Zero new
dependencies.

## 2026-08-05 — Brief 74: Sticky Notes are sticky, and on-style

Two halves, and the first one mattered for the whole repo:
`wiki/ui-conventions.md` §45 named this file as "NOT a template", and it was still
the app a newcomer would copy. Rows were `<div onClick>` (unreachable from a
keyboard), delete was a raw `<button>`, scrolling was a raw `overflow-y-auto`, and
`console.error` was the only signal a write had failed — three briefs after
`notify()` shipped. All four are fixed, and the row controls are now **siblings** of
the row button rather than nested inside it, which also avoids the
`<button>`-in-`<button>` trap (§42). That was the better answer to the brief's
suspicion that clicking delete also opened the note: it did **not**
(`stopPropagation` was already there), and with siblings there is nothing to
propagate. This was also the last console-only failure path in any add-on.

The second half gave core a new seam. `desktopLayer` went onto **`AppConfig`**, not
`AddonManifest` — the shell reads `AppConfig[]` from `useEnabledApps()`, so the
manifest type typechecks in the add-on and fails in core. Core still imports no
add-on package; it knows only "some app contributed a layer", exactly as it knows
only "some app contributed a command source". The layer sits **above** the icon grid
(which spans the whole desktop and would otherwise intercept every click aimed at a
note) and **below** every window, inside one `pointer-events-none` wrapper that each
interactive element opts back out of. `ui-conventions.md` §47–48 now carry that
contract, and §45 was rewritten from a defect list into a fix record.

**The colour decision the brief asked to be grilled: it was already settled one brief
earlier.** Brief 72 gave Calendar a six-name palette applied as a tinted border plus
a low-alpha fill, on exactly the reasoning this brief re-raises — enough hue to tell
two things apart, not enough to read as a saturated block. So this reuses that
palette and treatment rather than inventing a second scheme. Rejected: saturated
sticky yellow (off-identity), and the brief's own suggestion of surface-container
steps alone (on-identity but five near-identical greys, which defeats the only
organisational affordance a note colour has). The map is duplicated deliberately —
the rule promotes a shared helper to core on the *third* copy, and this is the
second.

`pos_x`/`pos_y` were **reused** as the desktop position rather than replaced, so the
migration moves no data, and existing notes default to list-only: putting a note on
the desktop is a user action, never a migration's decision. Drag and resize persist
**once on release** via `setPointerCapture` in about twenty lines rather than a new
dependency, and the clamp is a pure tested module because it is the one thing here
that can lose data — a note dropped past the edge is unreachable after a reload.

**Found while probing, in no brief:** the layer mounts the notes query at **page
load** instead of when the window opens, so the cache now lives for the whole
session and a stale cache is reachable for the first time (a second tab, or brief
80's restore). Verified it degrades correctly: a delete on a vanished id 404s, the
user is told, and the list converges to the server's truth instead of showing a
phantom row. It also invalidated an assumption in my own probes, which seeded via
raw `fetch` and then drove the UI — safe when the window mounted the query
afterwards, wrong now. The probes reload after seeding and say why.

Tests: frontend vitest **811 → 828** (17 new in a package that had zero), backend
e2e **101 → 115** (14 new), unit unchanged at 208. All **100** turbo tasks green —
the 100th is this package's new `test` task. Zero new dependencies.

## 2026-08-05 — Brief 75: Bookmarks becomes a model, and three bugs surface

The brief existed because brief 50 (web browser) plans to **reuse this app** as the
OS's bookmark store rather than build its own, which turns a flat one-level model into
a load-bearing limitation. So: nested folders via `parentId` with a cycle guard,
`href` → `url` renamed all the way to the SQLite column, Netscape-HTML import/export,
search that keeps the path to a match, and duplicate detection on a normalised URL.
The contract brief 50 will consume is written into this app's `index.ts` — the field is
`url`, only `http(s)` can be stored, the tree is flat + `parentId` with reusable
helpers — so it is settled once instead of translated at that seam forever.

**The bug brief 73 handed over is fixed.** `deleteGroup` relied on
`ON DELETE CASCADE`, and even carried a comment saying SQLite handled it — but
`PRAGMA foreign_keys` is never enabled on this connection, so the constraint was
decorative and every folder deletion silently orphaned its links, invisibly and
forever. Now an explicit subtree delete in one transaction, plus a migrate-time sweep
for what the shipped bug already produced: orphaned links are **deleted** (the user
confirmed "delete the group and all its links", so undoing that would be the wrong
repair) while a folder whose parent is gone is **promoted to the root**, because
nobody ever confirmed losing that. The pragma stays off — flipping it globally would
change behaviour for every module at once — so each column that would want a foreign
key now carries a comment saying why it has none.

**Found while probing, in no brief: `@IsUrl()` was wrong in both directions at once.**
Measured, it rejected `http://localhost:3000` and `http://imbatranim` — the OS is
itself a localhost web app, so a user could not bookmark their own dev server — while
accepting `ftp://x.com`, a scheme nothing here can open. Replaced with an explicit
`http:`/`https:` allow-list parsed by the platform's `URL`. That became
security-relevant the moment this brief added import: a Netscape file is untrusted
input, bookmarks render as `<a href>`, and a `javascript:` URL in the table would be
stored XSS. The whole import is refused rather than partially applied if one URL fails.

**Found while probing, in no brief: core's `Select` showed values instead of labels.**
The new folder picker read `6` rather than `Work / Specs`. `<Select.Value>` with no
children renders the raw value, because base-ui can only resolve a label when
`Select.Root` gets an `items` map — so **every** Select whose value differed from its
label was affected, including git-gui's repository picker and Calendar's reminder
offsets. Fixed once in `ui/Select.tsx`; verified in the browser that git-gui's picker
now reads "Home". No jsdom added: core's vitest config explicitly defers component
tests until a brief needs them, and a browser check is the stronger evidence anyway.

**And one of mine:** the new delete confirm said "the empty folder Work" about a folder
holding a subfolder and two bookmarks — the subtree walk recursed with the same "is
this the target?" predicate and so kept looking for the target instead of collecting
its children. A confirm that understates what will be lost is the one direction that
must never happen; it is now a tested pure function.

The app also owed the same style debt brief 74 just paid for sticky-notes: raw
`<button>`s, a `<span onClick>` rename no keyboard could reach, and **no failure signal
at all** — every mutation had `onSuccess` only, so a rejected write did nothing
visible. Kit `Button`s, real rows, one `reportFailure()` per mutation.

Tests: frontend vitest **828 → 886** (58 new in a package that had zero), backend e2e
**115 → 138** (23 new), unit unchanged at 208. All 101 turbo tasks green. Zero new
dependencies.

## 2026-08-05 — Brief 76: the Git allowlist grows, without loosening

The git backend was already the most carefully built thing in the repo — one `execa`
seam, array args, never a shell, a `--` pathspec guard, `GIT_LITERAL_PATHSPECS=1`, a
jailed cwd, and an adversarial security review behind it. Brief 76 is the **first
extension of its subcommand allowlist since that review**, from 7 to 12, so the point
was to add capability without adding surface. Grepped afterwards to be sure: still
exactly one `execa(` call site, still one `shell: false`.

**The crux is that a ref is not a pathspec.** `--` separates options from *pathspecs*;
there is no equivalent for `git switch <name>`, so a branch name beginning with `-`
would simply be read as a flag. `assertRefName` enforces git's own ref-format rules
in-process and refuses such input **before it becomes an argument** — 27 hostile names
are tested, `--upload-pack=/bin/sh` among them. The existing pathspec guard is
deliberately not reused: it permits `-` and `..` on purpose, which is precisely what
must not pass for a ref. `stash@{n}` is built from a validated integer for the same
reason: the client names an item, never a revision expression.

**Per-hunk staging is `git apply --cached` with the patch on stdin**, which is the one
new capability the seam gained. Stdin is itself the safety choice — a patch is the only
large structured client-supplied text here, and this way it is never an argument, never
a temp file, never anything a shell sees. The path safety is git's own default, and it
was **measured on git 2.43 before the code was written to depend on it**: `../outside`
is refused with "does not exist in index", `../../etc/x` with "invalid path". So
`--unsafe-paths` must never be passed, and a test asserts its absence.

**Two considered departures from the brief**, both now locked in `decisions.md`.
No server-side dirty-tree block on a switch: git already refuses a switch that would
overwrite local changes and deliberately allows one that carries clean changes across,
which is a normal safe workflow — blocking it would make the app worse than the
Terminal it exists to replace, so the warning lives in the UI and git's refusal is
surfaced verbatim. And discard is tracked-files-only: discarding an untracked file
means *deleting* it, which is `git clean`, a different and more dangerous verb, so the
user is told that instead of getting a silent no-op.

**Push/pull/fetch are explicitly out**, with the reason written down rather than left
as an implied gap: they need a credential living in the container and an outbound path,
which is a real security design owed its own brief alongside brief 50's SSRF stance.

**Found while probing, in no brief:** the 10 MB output cap **failed silently** — with
`reject: false` an overrun arrives as a result with empty stdout, indistinguishable
from "no changes", so a big diff read as "this file has no changes". Fixed with a 413
carrying a real sentence… and then my own frontend swallowed it, because I put the
message into the `diff` state where the parser found no files and rendered "0 hunks"
over an empty body. Found only by actually opening a 16.7 MB diff instead of trusting
the backend test. Also: a phantom context line in every parsed hunk (a bare `''` from
`split('\n')` treated as context, when git writes an empty context line as a *space*)
which corrupted every rebuilt patch's `@@` counts — caught by the parse → patch → parse
round-trip test before it ever reached git.

Recents got their own `git_recent_repos` table rather than reusing Notes'
`recent_files`: that one is a bare path with no root, and folding two meanings into one
table is the pattern this repo has refused since brief 71.

The security review was run through the **real HTTP API**, not only unit tests: every
case on the brief's list refused, all 13 new routes 401 without a session, and zero of
8 candidate artefacts created anywhere outside the work tree.

`decisions.md` passed its 200-line cap and was split — the 2026-07-16/17 pivot-era
decisions moved to `decisions-pivot-era.md`, unchanged and still locked.

Tests: backend unit **208 → 282** (74 new), frontend vitest **886 → 916** (30 new in a
package that had zero). Backend e2e unchanged at 138. All 102 turbo tasks green. Zero
new dependencies.

## 2026-08-05 — Brief 77: the REST client gets a workflow

Environments are the feature that makes a REST client usable rather than a curiosity:
`{{var}}` in URL, headers and body, substituted **at send time and never stored**, so
one saved request works against localhost and a deployed instance without editing.

The security-relevant part is that a variable ends up inside a URL the proxy fetches,
so the reviewer's trick is a value that smuggles a scheme — an innocent
`{{base}}/users` with `base = file:///etc/passwd`. That is refused in the client **and**
by the proxy: defence in depth, where the shallower layer exists to give the better
message (which scheme, and where to fix it) rather than an opaque backend error. Same
for a variable injecting `\r\n` into a header. A *missing* variable, by contrast, is
only a warning — sending is still the user's call — and the strip offers to add it to
the environment in one click.

Secrets are stated plainly to be **unencrypted on disk**, at the top of the editor,
because encrypting them needs a key and the honest home for that key is brief 50's
account-derived one. What the flag buys is real and listed: masked, excluded from an
export by default (name kept so the recipient fills in their own), and never baked into
a saved request.

**The brief's item 2 was half wrong, and the half that was right hid a real bug.**
History *was* surfaced with a replay handler — but `HistoryEntry` stored only method,
url, status and ts, so replay set those two fields and left whatever headers and body
were already in the builder. Click a GET from history while a POST body and an
`Authorization` header are loaded, press Send, and you send a different request with
the previous request's credentials attached. Worse than no replay. History now carries
headers, body and elapsed time.

curl in and out is hand-written with 40 tests, and explicitly **not a shell**: `$(…)`
and backticks stay literal, because a pasted command is untrusted data. **The
round-trip test earned its keep immediately** — the tokenizer only handled a backslash
before a newline, so `shellQuote("it's")` (which emits `'it'\''s'`) came back with a
stray backslash. Import previews what it parsed before applying it and names anything
dropped, so a `-o out.json` cannot vanish silently.

Multipart and raw binary needed one backend change: `bodyBase64` on the proxy DTO. It
bypasses nothing — the scheme allowlist, size cap, timeout, redirect cap and header
sanitising are all upstream of the body — and the review re-checked that a
`bodyBase64` request to `file://` is still refused. The envelope is built client-side,
keeping the proxy a dumb relay whose guardrails are about *where* a request goes.

**Found in my own work:** the Bearer helper defaulted to the first variable, which in
a normal environment is `base` — producing `Authorization: Bearer {{base}}`, wrong in
a way that still looks plausible. It now prefers a secret-looking name. Also, every
`notify()` in this app was missing `appId`, so its toasts had no icon (§23).

The **SSRF stance is unchanged and was re-verified**: private ranges stay allowed here
because the owner types every URL, and `decisions.md` explicitly forbids "harmonising"
it with brief 50. The review also confirmed the pre-existing guarantees still hold: a
redirect that changes host drops `authorization` and `cookie` while an ordinary header
travels, and a 14 MB response is capped at 10 MB and flagged rather than hanging.

Tests: frontend vitest **916 → 1022** (106 new in a package that had zero), backend unit
**282 → 287**. e2e unchanged at 138. All 103 turbo tasks green. Zero new dependencies.

*(Housekeeping: brief 76's outcome recorded its frontend totals as "828 → 858". The
baseline was carried over from brief 74 rather than brief 75; the true figures are
886 → 916, corrected in place. The "30 new" count was right, and no other number in
that entry was affected.)*

## 2026-08-05 — Brief 78: Archive Manager stops being a progress bar

The most defensively written module in the repo got a new surface, and the whole job
was making sure the new surface routes *through* the existing guards rather than
around them. The shape is unchanged: same `execFile` with array args, same
`resolveSafe` jail, same temp-dir-then-realpath-walk, same ratio caps.

**The format question was checked, not guessed** — the brief said so explicitly,
because this is the class of assumption that broke `ps` and `git`. Docker pulls are
blocked here, so it was cleared the way brief 68 cleared `--no-same-owner`: busybox's
own source plus `aports@3.22-stable main/busybox/busyboxconfig`, cross-read on
`3.21-stable`. **The answer is asymmetric, which is exactly why a guess would have
been wrong.** Reading uses busybox's *built-in* decompressors, and
`CONFIG_FEATURE_SEAMLESS_GZ/_BZ2/_XZ/_LZMA` are all `=y` — so `.tar.xz` lists fine.
Creating is a different mechanism entirely: tar `vfork`s and `execlp`s a separate
compressor applet (`archival/tar.c:573-621`), and Alpine sets `CONFIG_GZIP=y`,
`CONFIG_BZIP2=y`, but **`# CONFIG_XZ is not set`**. A `tar -cJf` would have died at
exec time with a message about `xz` that says nothing about the real cause. So xz is
offered for extraction only. (The brief's item asking to "add `.tar` and `.tgz`" was
**half wrong** — `detectFormat` already had them.)

**Browse-inside is the headline.** `GET /archive/list` reads a zip's central directory
or runs `tar -tv`, and extracts nothing — proved by a test that snapshots the directory
before and after, not by reading the code and believing it. The load-bearing choice:
**a refused entry is reported, not hidden.** Every declared name goes through the same
`resolveEntry` a real extraction uses, and a failure lands in `refused` with its reason
rather than being quietly dropped. A listing that hid the dangerous entries would be a
listing that lies about the file; the UI turns it into a banner naming them, so the user
learns the archive is hostile *before* pressing anything.

**Selective extraction is a new road into the zip-slip machinery**, since a selection is
client input. Three guards, all tested. Each chosen name goes through the jail. A name
the archive does not declare is refused outright instead of being handed to tar and
hoped over. And **every** declared entry is still checked, not just the selected ones —
otherwise not-selecting the bad entry *is* the bypass. Verified: a zip holding one safe
file and one `../` entry is refused even when only the safe file is picked. Chosen tar
members go after `--`, tested with an archive containing a member literally named
`-rf.txt`.

Progress is a **polled job, not a new transport** — a WebSocket for one feature would be
a second realtime channel to secure, while an id plus a status endpoint reuses the guard
that already exists. The id is a CSPRNG UUID rather than a counter, because it is the
only thing naming a result; jobs are TTL-swept and capped. The failure path got as much
attention as the progress: a job that dies minutes in reports `state: 'failed'` carrying
the service's own sentence, instead of ending in silence.

Non-UTF8 names are decoded lossily and the row is flagged **repaired** — deliberately
not a CP437 guess, because the "names are UTF-8" flag is frequently wrong in the wild
and a mis-guessed codepage yields a *different* wrong name with no warning attached. A
replacement character is visibly wrong, which is the honest failure, and the repaired
text is slash- and NUL-free so it cannot become a traversal the raw bytes were not.
Encrypted zips are detected from the general-purpose bit and declined with the reason,
rather than failing cryptically part-way through.

Add-to-existing-archive was **dropped, with the reason recorded**: appending means either
re-packing (which is "compress" with extra steps) or mutating the file in place, and both
give up the property that a failed operation leaves the original untouched.

Verified against real fixtures — a 43-entry zip, a `.tar.gz`, a `.tar.bz2`, and an
`evil.zip` built with fflate containing `../../ESCAPED.txt` — through the production
bundle on the real backend: listing extracted nothing, the traversal entry was reported
then refused with nothing escaping anywhere, `../../etc/passwd` / `/etc/passwd` / an
invented name were each refused, 2 of 43 files extracted meant exactly 2 on disk, the
job reached 100% with its result, a failing job named its reason, an unknown id 404'd,
a created archive re-opened, and all three new routes 401 without a session.

Tests: backend unit **287 → 319**. Frontend vitest unchanged at 1022, e2e unchanged at
138. All 103 turbo tasks green. Zero new dependencies.

## 2026-08-06 — Brief 80: the OS learns to back itself up

The README's answer to "how do I back this up" was a host `docker run`, and its answer
to a forgotten password was "delete the volume". A product that tells you to delete
your data as a recovery step should be able to back it up first — and the shell command
is **impossible for two of its own audiences**: the kiosk ISO has no host shell, and
nobody handed a VPS instance has docker access. Settings → Backup replaces it.

**The archive never touches disk.** `tar -czf -` streams straight to the response.
Writing the tarball into the tree being archived is both a recursion trap and a
disk-space trap on a volume that may already be near full — and if tar fails after the
headers are out, the socket is destroyed, so the client gets a truncated gzip that
fails its own CRC. A partial backup can never look like a complete one.

**Brief 78's habit paid twice more, and both answers changed the design.** Reading
busybox's source rather than assuming GNU behaviour turned up that `-C` is
*single-valued* — it parses into one `base_dir` and calls `xchdir` once, after option
parsing — so the GNU idiom of several `-C` interleaved with paths would have produced a
differently-rooted archive on Alpine, discovered at the worst possible moment. The
manifest and the database snapshot therefore ride *inside* the tree being archived.
Then `--exclude` turned out to be unanchored in both tars, matching at every `/`
boundary: a bare `.imbatranim/db.sqlite` would also have silently eaten a user's own
`Documents/.imbatranim/db.sqlite`. Every pattern is `./`-prefixed, which anchors it
because member names keep their `./` — `strip_unsafe_prefix` strips a leading `/` and
`../` but deliberately not `./`. Measured on GNU tar 1.35, read out of busybox for
Alpine, and there is a test that plants exactly that file and asserts it survives.

**The database is snapshotted, not copied.** It lives inside the volume, in WAL mode;
tarring it hot gives a torn file *and* omits the `-wal`, so the archive would look fine
and restore to a database missing its most recent writes. `VACUUM INTO` — bound as a
parameter, never interpolated — builds a checkpointed single-file copy from a read
transaction. A test extracts it, opens it read-only, and reads back a row.

**Restore reuses the hardened extractor by splitting it, not by copying it.**
`extractTar` became `stageTarExtraction()` + `mergeTree()`; restore calls the staging
half and does its own swap. A second copy of a traversal check is a second place for it
to rot. One resource bound moves and is stated: the 512 MB zip-bomb cap is right for an
archive a user found somewhere and wrong for a home volume, so restore's cap comes from
actual free disk. Traversal, symlink, hardlink, entry-count and `--no-same-owner` are
unchanged, and the review confirmed it by throwing a crafted `../ESCAPED.txt` archive
and a symlink-to-`/etc` archive at the live server: both refused, nothing planted.

**The swap detail that matters:** the undo list records **one entry per completed
rename, not one per name**. A failure between parking the live entry and moving the new
one leaves that name missing from the home directory entirely, and a per-name record
would not know to put it back. Restore also replaces only what the backup declares and
deletes nothing else — making home exactly match the archive would mean deleting files
created since, which is a bigger blast radius than the word "restore" implies.

**Refusal happens before staging.** No manifest, a manifest naming another product, an
unparseable date, or a snapshot missing from the staged tree — all refused before
anything moves. That last one is not paranoia: discovering it after the swap would
leave a restored tree whose database is not at the path the process reopens, i.e. an OS
booting into its setup screen with the user's data present but unreachable. Free space
is checked against an exact figure from `tar -tzv` (parsed with brief 78's
`parseTarListLine`, reused), so the preview can say "this will not fit" before the user
commits rather than filling the volume and dying halfway.

Two access decisions, both written down. **No password re-prompt on the download**,
despite it being the most sensitive route in the OS: it grants nothing the session
lacks, because `db.sqlite` — password hash and TOTP secret included — is inside the
home volume and already readable through `/api/files`. A prompt would be theatre.
**A typed `RESTORE`, enforced with `@Equals` on the server** and not only in the UI,
because a stray POST to that route replaces a home directory. Afterwards every session
is revoked and the cookie cleared: the restored database carries the backup's password,
so whoever holds this session is no longer necessarily the owner of the machine.

Progress is the browser's own download UI, not a byte counter of ours — reading the
archive through `fetch` to draw one would mean holding the entire volume in the tab's
heap before a byte reached disk, which is exactly the failure the streaming backend
exists to avoid. What the panel adds is the number the browser cannot know: how big the
backup will be, and what is deliberately left out of it.

Verified end to end in a browser against the real backend: take a backup, delete a
file, restore, the file comes back byte for byte, the session is gone, `auth/status`
agrees, and signing in again works. Zero page errors, no scratch directories left
behind.

Tests: backend unit **319 → 356** (37 new). Frontend vitest unchanged at 1022, e2e
unchanged at 138. All 103 turbo tasks green. Zero new dependencies.

## 2026-08-06 — Brief 47: a faulty app can no longer take down the OS

Pulled forward out of order because brief 84 lists it as a prerequisite — a caught
app crash needs somewhere to land. It is small, grilled and standalone, so doing it
first was the cheap correct order rather than a detour.

Every windowed app renders into core's shared React tree, so one uncaught `throw`
unmounted **the whole desktop**. Apps here are first-party and built in, so the
threat is a buggy app rather than a malicious one, which a boundary addresses
completely at no API cost.

**Reload had to be a key change, not a state reset.** The obvious error boundary
exposes `reset()` — clear the error, render the children again. That ships a Reload
button that visibly does nothing: the same child re-renders in the same state that
just threw, throws again, and the panel comes straight back. Recovery therefore
belongs to the caller — `WindowSlot` owns a remount counter and Reload bumps the
boundary's `key`, so the app genuinely remounts. The prop is `fallback(error)`, with
no `reset` to misuse. That is also why the container's map became a component: a key
needs state, and a map callback cannot hold a hook.

**The boundary is inside the chrome, and that is load-bearing.** A crashed app keeps
a title bar that drags, a taskbar button that focuses it, and a close button that
works — wrapping the chrome would remove the exact controls needed to deal with the
crash. Verified by dragging a crashed window 137px. `Suspense` sits inside the
boundary too: a lazy chunk that fails to load throws, and that deserves the same
handling as any other crash.

Crash toasts are deduped per app, because a render loop turns the notification centre
into a denial of service against itself. The guard started as a module-scoped `Map`
inside the boundary file and **eslint's `react-refresh/only-export-components`
rejected it** — the same rule that caught a real defect in brief 83. Moving it to its
own module fixed fast refresh and made the policy testable without mounting anything,
which is the only reason the window-expiry case has a test.

**A DOM test, and still no new dependency.** `vitest.config.ts` had said component
tests "would need jsdom plus @testing-library/react; add those the day a brief
actually requires them". This brief required the DOM; jsdom was already there, so
`.test.tsx` is now included with a per-file `// @vitest-environment jsdom`. RTL was
**not** added — `react-dom/client` plus React 19's `act` covers the whole surface in
a dozen lines.

Two React 19 behaviours had to be understood rather than papered over, and both had
already made my first draft of the spec **pass vacuously**. Dev mode re-invokes a
component after it throws to build a better stack, so a "throw once" test app
succeeds on the retry and the boundary never latches; the broken state is now the
test's to control. And a *caught* error is re-reported to `window.onerror`, which
vitest counts as an unhandled failure — `onCaughtError` is the supported way to say
the boundary handled it. A third came from the spec itself: rendering two boundaries
one after another into the same root does not test per-app dedupe, because the same
element type in the same position means React reuses the instance, which is already
latched and never catches again.

Verified with a real deliberate crash — a temporary `throw` in Calculator, a
production build, the real backend — and the blast radius held: both windows alive,
the taskbar intact, the desktop root at 364 elements, one notification rather than a
storm, Reload recovering the app, and Close closing that window and no other. Two
compositor-internal test hooks fell out of writing the probe (`data-window-id` /
`data-app-id` on the window root, `data-testid` on the taskbar); every UI probe so
far has had to find a window by its text.

The documented limit stands and is not half-solved: this catches throws, not hangs.
An app in an infinite loop still freezes the tab. That needs brief 48's transport
swap, and a watchdog here would be a worse version of it.

Tests: frontend vitest **1022 → 1032** (10 new). Backend unchanged at 356 unit, 138
e2e. All 103 turbo tasks green. Zero new dependencies.

## 2026-08-06 — Brief 84: the machine gets a memory of itself

`/var/log` is empty and nothing runs there — `entrypoint.sh` execs node as PID 1, so
Nest's output goes to stdout where only `docker logs` sees it, which is to say nowhere
at all on the kiosk ISO. "Was anyone trying to log in as me last week?" was
unanswerable on a product whose README suggests exposing it to the internet.

**The brief's own argument overruled the brief's own proposal.** It asks for a Nest
logger transport writing JSONL. Two paragraphs earlier it says the thing that rules
that out: *"an audit trail assembled from incidental log lines is not a trail."* A
transport would pour every `RouterExplorer` mapping line into the file, pushing the
events that matter out of the 2 MB rotation window faster, and swapping the global
logger risks the stdout path the brief separately asks to preserve. So Nest's logging
is untouched and `record()` is called on purpose at each site that matters. Backend
errors come in through an exception filter that records **only 5xx** — a 404 is the
system working, and logging refusals buries real incidents within minutes — and it
extends `BaseExceptionFilter` and delegates, so no response changes. An audit trail
that alters behaviour is a liability, not a record.

**Never logging a secret is enforced, not promised.** Redaction lives inside
`record()`, not at the call sites: a rule applied in one place is a rule, and a rule
each caller has to remember is a leak waiting for the one caller who forgets. It
denies by key name and errs towards dropping, including **`hash`** — an argon2 hash is
not a password but it is the input to an offline cracking attempt, and a log file is a
far easier thing to end up in a bug report than a database is. The failed-login site
goes further and never hands the DTO to the logger at all. Verified against the
running server: three refused sign-ins are in the file and neither the attempted nor
the real password appears anywhere in it.

Writes are **fire and forget** through a serialising queue, so a full disk cannot fail
the request that triggered it — a login must not stop working because the audit log
cannot be written; that turns a disk problem into a lockout. Reads walk **backwards in
64 KB chunks**, filter the raw line before paying for a JSON parse, and stop the moment
`limit` matches are in hand: a size cap is pointless if reading it needs the whole file
in the heap. A line torn by a crash mid-append is skipped rather than poisoning the
rest. Both routes are authed, and that is not boilerplate — log content names the
addresses that tried to sign in and the files that were deleted, so an open read would
be a reconnaissance endpoint for the exact attacker the log exists to catch.

Brief 47's boundary makes **the browser a writer**, and it is handled as one: a DTO
with an app id and 300 characters and nothing else, because a client-controlled object
in a log file is log injection with no upside; a per-process budget so a render loop
cannot fill the volume; and `source: 'client'` on the entry so it can never be read as
something the server saw for itself. A request that also sent `source: 'server'` and
`event: 'auth.login.ok'` had both silently dropped by the whitelisting pipe.

**Two dependency bugs the tools caught, both real.** `@Global` on the logs module was
*not enough* — the e2e suites build partial module graphs, and a global module that was
never imported does not exist, so all twelve failed to boot. Modules whose providers
require the logger now import it explicitly; services that unit tests construct with
`new` take it `@Optional()` so rate limiting does not stop working because nothing is
listening. Then core's eslint refused `RecentSignIns` importing `toSignIns` from the
add-on — correctly: that inverts the dependency the composition root exists to keep
one-way. The log's *shape* is a backend contract, so it moved into core; the
presentation stayed in the app.

Ships the **System Log** app (virtualized rows, level chips, debounced text filter,
Follow, click-to-expand raw JSON, dotted events shown as English) with filtering done
**server-side** — pulling the whole log down to filter in the browser would undo the
point of a capped tail. And **Settings → Security → Recent sign-ins**, placed first in
that section because "has anyone been trying to get in?" is the question people open
Security to answer, with refusals shown beside successes.

Tests: backend unit **356 → 385**, frontend vitest **1032 → 1044** in a package that did
not exist this morning. e2e unchanged at 138. All 107 turbo tasks green. Zero new
dependencies.

## 2026-08-06 — Feature exploration: seven new ungrilled briefs (93-99)

Charter: "do code exploration and a deep research; write a brief for new features
or add-ons we should implement." A platform-capability map of the code plus an
external landscape pass (Puter, daedalOS, AnuraOS, CasaOS/Umbrel) went into
[wiki/feature-exploration-2026-08-06.md](wiki/feature-exploration-2026-08-06.md).

The sharp finding: **the OS keeps building capabilities and giving them exactly
one consumer** — the HTTP proxy (REST client only), content search (palette
only), the recents table (Notepad only, with git-gui growing a parallel one),
`desktopLayer` (sticky notes only), `commandSources` (2 of 23 apps). And Clock,
Calendar and Todo each apologise in their own UI for the same missing core
scheduler. So the sweep proposes mostly second consumers for existing seams,
plus the two missing app categories: an image editor and games.

New briefs, all ungrilled: **93** core reminder scheduler (desktop-lifetime; the
SW variant stays gated on brief 50), **94** OS-wide recent files (one service,
three consumers: Start menu / FilePicker / palette), **95** Paint (lift the
snipping tool's annotation layer), **96** desktop widgets (generalise
`desktopLayer`; clock / agenda / system sparkline), **97** auto-lock on idle
(the cheap VPS security win), **98** Minesweeper + Solitaire (the
identity-affirming tier every comparable ships; zero deps), **99** diff tool
(Monaco's DiffEditor is already in the bundle; second manifest in the
code-editor package).

Kept out of brief form, with reasons on the wiki page: a cheap-wins list (more
palette sources, find-in-files UI, hotkey-registry coverage), a grill-first tier
(RSS reader, PWA installability, sound recorder, hex viewer, image wallpaper +
custom accent as a decisions.md revisit, disk treemap, file share links vs
"auth everywhere"), and an explicit no-relitigation pass over
[wiki/real-os-gaps.md](wiki/real-os-gaps.md) — no emulators, no multi-user, no
i18n, no email/sync. The sweep endorses the two standing todos
(install-apps-from-github as the strategic add-on story, gated on 47→48 + a
kill-list revisit; TOTP recovery codes).

## 2026-08-06 — Briefs 93-99 BUILT: the exploration sweep shipped the same day

Full-auto run in the proposed order (97 → 93 → 94 → 99 → 98 → 95 → 96), one
commit per brief, every gate green at each commit. The desktop is **28 apps**
(Diff, Minesweeper, Solitaire, Paint joined; Settings counted as ever), the
eager bundle moved 121.5 → **122.1 KB gzip** (+0.6 for three background
services, the widget host and five manifest entries — the lazy discipline
held), backend tests 287 unit + **144 e2e** (3 new), frontend gained ~80
tests across six packages. Two new packages (`games`, `paint`), zero new
dependencies anywhere.

The run's architectural yield is two new platform seams, both born from
brief 93's implementation forcing a rethink. The brief proposed a backend
read-model; the code refused it — alarm times and calendar epoch-ms carry
**local wall-clock meaning and the container deliberately knows no timezone**
— so occurrence math stayed client-side and the seam became general:
`AppConfig.background`, a headless desktop-lifetime service the shell mounts
for every enabled add-on. Clock/Calendar/Todo moved their tested watchers in;
their three "only while this window is open" apologies are deleted. The
backend got the one thing tabs cannot decide alone: `POST /api/schedule/claim`,
an atomic INSERT-or-lose on (domain, item, occurrence) that fails open. The
clock's minute-equality due check would skip alarms in throttled hidden tabs
— found and replaced with a windowed `dueOccurrence` whose occurrence instant
doubles as the claim key. The second seam is `AppConfig.widgets` (brief 96):
hosted Win7-gadget-style widgets where core owns placement/drag/clamp/
persistence and apps own content — the desktop also grew its first context
menu to toggle them.

Brief 94 promoted recents to `/api/files/recent` and deleted the two-route
notes module (all it had left after brief 25). Brief 97's idle lock shipped
at 15 min with the media inhibitor. Brief 99 put Monaco's DiffEditor in a
window as a second manifest from the code-editor package — a pattern brief 98
then reused for one `games` package exporting two apps. Brief 95's Paint kept
the snipping tool separate on a real distinction (object-annotations vs
bitmap) and built the 'Edit in Paint' pipeline instead.

Found in my own work during the run, before commit: `useRegisteredHotkeys`
captures handlers once per key set, so closures over state go stale — F2 in
Solitaire would have dealt at the first render's difficulty forever; routed
through refs in 98 and the trap then avoided in 95/96. Also a
setState-inside-updater that would have double-pushed the undo stack under
StrictMode.

Deferred, recorded in the outcome notes: Solitaire free drag (click-to-place
is the accessible model), Diff↔Git-GUI integration (`git show` is a new
allowlist argument deserving brief-76-grade scrutiny), the missed-while-away
digest (contradicts the apps' grilled stale-toast refusal), and brief 96's
Settings duplicate list.

## 2026-08-06 — Brief 85: four virtual desktops, and two bugs that were already there

24 apps share one browser tab with no second monitor to escape to. The compositor
already owned z-order, focus and the window list, so this is mostly a filter over
state that exists — which is exactly why the interesting parts were the three places
the obvious implementation is wrong.

**Switching must hide windows, not unmount them.** Filtering the list in
`WindowContainer` looks identical and would tear down the Terminal's PTY socket,
discard an editor's unsaved buffer and restart every in-flight request, once per
switch. A window on an inactive workspace uses the same `display:none` a *minimised*
window already used. Verified rather than reasoned about: a digit typed into the
Calculator on workspace 2 is still on its display after switching to 1 and back.

**The brief was wrong about persistence, and wrong in the invisible direction.** It
calls workspace assignment "session state" and puts persistence out of scope — but
the window layout is *already* persisted to localStorage and restored on boot,
geometry and all. Omitting `workspaceId` would silently collapse four workspaces onto
one on every reload, destroying the arrangement the feature exists to create with no
error and nothing to undo. That is worse than either option the brief weighed. The
active workspace is persisted too: reloading a session whose windows all live on
workspace 3 and landing on an empty workspace 1 reads as "everything is gone".
`clampWorkspace` is where the hard invariant lives — a hand-edited `workspaceId: 47`
lands on 4, not nowhere.

**Focus follows the window**, which is where "reachable" actually is. One change to
`focusWindow`, at the single place the taskbar, Alt+Tab, `openApp` and notification
clicks all funnel through. Without it, clicking a toast raised by an app on another
desktop raises the z-index of a window you cannot see and appears to do nothing.

Then the probe found **two bugs that predate this brief entirely**.

`Ctrl+Alt+←` did not fire, and the cause was that **no `ctrl+…` binding had ever
worked off a mac**. The matcher computes `modPressed = mac ? metaKey : ctrlKey` and
then rejected any event with the mod key held when the binding did not say `mod` — so
on Linux and Windows an explicit `ctrl+` binding was refused by the very key it asked
for. Invisible for as long as it existed, because every binding in the OS used `mod`.
Fixed, with eight tests on the matcher itself.

And **desktop icons and the Start menu both bypassed the single-instance rule**. Each
had grown its own three-line "open an app" calling `openWindow` directly, skipping the
check `intents/openApp.ts` exists to enforce. Before workspaces that was untidy — two
Calculators stacked on one desktop. With them it is much worse: the duplicate opens on
whichever desktop you are on while the original sits invisible on another, so the app
looks lost and the pip counts lie. Both now call the shared `openApp`.

Smaller calls, all stated in the brief's outcome: all four window hotkeys are scoped to
the active workspace rather than just Alt+Tab (the same selector drives `Ctrl+W`, which
could otherwise close something you cannot see); focus is computed per-workspace;
moving a window un-minimises it on arrival; switching wraps in both directions; empty
pips stay visible with an occupancy dot; and the taskbar context menu stays local
rather than being promoted to core, since this is the second use and the rule is to
promote on the third.

Tests: frontend vitest **1044 → 1071** (19 on the store, 8 on the hotkey matcher).
Backend unchanged at 385 unit, 138 e2e. All 107 turbo tasks green. Zero new
dependencies.

## 2026-08-06 — Browser walkthrough of briefs 93-99: all verified live

Ran the production build for real (backend serving the built desktop on
:8080, scratch home volume) and drove it with headless Chromium. Verified
end-to-end, with screenshots: first-run wizard and lock screen; **an alarm
firing as a toast with the Clock app never opened** (claim `{claimed:true}`,
firedPatch and the schedule_fired row all stamped at the occurrence's exact
second); widgets added from the desktop context menu, dragged with a live
preview and the position persisted; Minesweeper's first click flooding 36
cells; Solitaire dealing and drawing; Paint drawing a stroke and saving a
real PNG into the home volume; that PNG then appearing in Start → Recent;
two files selected in the File Manager showing Compare and opening a
rendered Monaco diff with Save right armed; the Auto-lock control live in
Settings → Security.

Every failure the first pass reported turned out to be the test script, not
the OS (a `text=Start` selector for an icon-only button, ctrl+right-click
toggling the selection before the menu opened, a wrong localStorage key).
**One real, bounded caveat surfaced:** an alarm created from *outside* the
app — another device or raw API — for less than ~60s in the future can be
missed entirely: the background service's cache refetches every 60s, and a
one-shot occurrence more than 90s stale refuses to late-fire by design.
In-app creation invalidates the cache immediately, so normal use is
unaffected. Recorded here rather than fixed: tightening it means either a
faster poll (chatty) or server push (the killed daemon's shape).
## [2026-08-06] todo | Brief 100 — code-health sweep filed from a six-lane audit

Deep exploration at commit aaa128b: six parallel audit lanes (backend, core
shell, heavy add-ons, light add-ons, @pdfcore/engine, infra/build) with all
gates green at baseline. ~75 verified findings filed as
brief 100, ranked in tiers.
Headlines: the prod Docker image cannot build (packages/ never COPYed — proven
by npm-install simulation); pdf-lib's stale page cache makes delete→reorder
resurrect a deleted page (proven by executed repro); Sheets converts every
Excel date cell to ISO text on save; the backend's default 100 KB JSON body
cap silently breaks Notepad/REST-client/git-apply; norPDF never writes back to
the opened file and has no unsaved guard; calendar recurrence dies after 750
occurrences from series start and "does not repeat" doesn't (both proven by
repro tests); turbo can serve stale desktop bundles (core declares no add-on
deps — hash-proven). Audit lanes also recorded what came up clean so it is not
re-audited. All items are ungrilled proposals; grill before building.

## [2026-08-06] done | Brief 100 — code-health sweep implemented (10 commits, 75/75 gate)

Worked the full brief 100 backlog end to end on `claude/code-exploration-improvements-0epjig`.
Structure: a foundation commit (T3-1 turbo stale-cache fix via a core-scoped
`inputs` override — a topological `dependsOn` is impossible, core↔add-on is a
package cycle — plus the `useTopWindowKeydown`/`isTopWindow` seam), then six
package-disjoint lanes run as parallel subagents in two waves (wave 1: backend,
core, pdfcore-engine, infra — none read each other's source mid-edit; wave 2:
heavy + light add-ons, against the committed core), each verified per-package
and committed as a unit, then a final cross-cutting config pass.

Every Tier 0–2 finding shipped. **T2-10 (pdf.js dispose) was missed in the
initial dispatch and caught in a self-audit** — engine + norPDF now release
worker-side documents. **T3-7 (strict) was free**: strict across all add-ons +
core and backend `noImplicitAny` produced 0 errors (config lagged, not code).
**T3-8's backend TS6/eslint10 half is deferred** (a real migration; see
[decisions.md](wiki/decisions.md) 2026-08-06) — its dev-compose half shipped.

Verification: forced `turbo typecheck lint test` = **75/75** after each wave and
the final pass. New regression tests in every lane. Prod-image unbuildability
(T0-1) reproduced then fixed; Docker/ISO not built here (no daemon). Brief moved
to done/ with a full outcome
note; wiki folded below.

## 2026-08-06 — Brief 49: the session becomes per-tab, the config becomes an account

The grilled split from the layering session, finally built: **a session is per-tab
and dies with the tab; user config belongs to the account and follows you to any
browser.** Two of the brief's implementation instructions changed, both because the
brief's own reasoning points somewhere better once you read the code.

**`sessionStorage`, not "delete the persistence".** The brief says to hold each
session purely in memory. That ends the two-tab stomp, and it also throws away
reload survival for the overwhelmingly common single-tab case — refresh and your
whole arrangement is gone. Under the brief's own SSH analogy that is the wrong cut:
closing the tab is logging out, reloading is the terminal redrawing.
`sessionStorage` is exactly that boundary, meets every acceptance criterion the
brief lists, and needs no server state, no reattach and no GC because the browser
drops it. One word changed and the bug class went with it — `localStorage` is
shared by every tab of an origin, which is why two desktops fought over one key.
It also **preserves brief 85** instead of reverting it: workspace assignment rides
in the same per-tab store, which is simultaneously the answer to "a reload must not
collapse four workspaces onto one" and "two tabs must not fight over the active
one".

**Server as source of truth, localStorage as a first-paint cache.** The brief says
to replace each dotfile store's `persist(localStorage)` outright. For appearance
that is structurally impossible: `main.tsx` applies theme and accent synchronously
before React mounts, so the lock screen is branded — and that paint happens
*before* authentication, while `/api/prefs` is behind the session guard, as it must
be. There is no server to read at the moment the value is needed. So paint from the
mirror, hydrate once there is a session, re-apply, keep the mirror fresh. A browser
that has never seen this machine shows the default behind the lock and picks up the
real values on sign-in — correct, because your wallpaper lives behind your password.
The mirror is also why the adapter is synchronous: an async `StateStorage` makes
zustand hydrate a tick later, and every visual store would flash its default first.

**The step that was easy to miss, and it did not work without it.** `persist`
hydrates once, at store creation — at import, long before there is a session.
Filling the cache afterwards changes nothing on its own; the stores are still
sitting on what they read at import. `rehydrate()` on each dotfile store after the
fetch is what makes the server's copy take effect. Without it the feature *appeared*
to work in the tab that made the change and silently did nothing in a fresh browser
— the only case it exists for. The probe caught it; reasoning had not.

**And the bug the unit test could not see.** `PrefsService.put` handed the DTO
straight to better-sqlite3 and every real request 500'd with "Named parameters can
only be passed within plain objects", while the spec stayed green: the global
`ValidationPipe` runs with `transform: true`, so the controller receives a class
*instance*, and a spec naturally writes object literals — a shape production never
produces. Destructured, with a test that builds a real DTO instance.

Smaller calls: the stored value is **opaque to the server** (a backend that knew
each client store's schema would need changing every time one gained a field); the
migration *is* the hydrate, because "the server has not got it yet" and "this is a
legacy local value" are the same condition; writes are debounced, coalesced, and
flushed on `visibilitychange` and `beforeunload`; a non-dotfile key is refused at
the adapter so window layout can never reach the server by accident; and a failed
fetch keeps the desktop running on the mirror, because refusing to render over an
unreadable wallpaper would be the worse failure.

Verified with two real tabs: tab A keeps its two windows while tab B opens its own
and neither disturbs the other, a reload keeps each tab's own arrangement, a browser
that has never seen this machine gets the theme and accent but no windows, and no
prefs request is made while the lock screen is showing.

Tests: backend unit **385 → 408**, frontend vitest **1071 → 1147**. e2e unchanged at
141. All 115 turbo tasks green. Zero new dependencies. **Unblocks briefs 81 and 82.**

## 2026-08-06 — Brief 81: default apps, and the end of the dead double-click

Association moved out of a constant inside one add-on and into the manifests. Each
app declares `opens?: string[]`; core derives ext → candidates from `APP_REGISTRY`
and resolves **user override → declared candidate → text fallback → nothing**. The
100-line `EXTENSION_APP_MAP` is deleted, so adding an app no longer means editing a
different app — the coupling `manifest.ts` exists to avoid, and the reason brief 65's
PDF mismatch sat unnoticed.

`resolveOpener` returns *why* it chose, and that is what makes the UX honest.
Text-ish files open in Code Editor; an unknown binary opens the **Open with**
chooser with "No app claims this file type" at the top. The brief wanted a
Properties card there first — one extra click to reach the only action it offers, so
the chooser opens directly and Properties stays a right-click away.

Text-ishness is **derived from what the text apps claim**, not hand-listed. The
first cut listed extensions by hand, missed `.md`, and so reintroduced the exact
dead click this brief exists to remove the moment Markdown Editor was disabled.
`.pdf` needed pinning for the opposite reason: both PDF apps claim it and
`pdf-viewer` is registered first, so "first candidate wins" would have quietly
undone brief 65.

**The bug only a second browser could see.** The override was wired to brief 49's
`prefsStorage` and passed every same-tab check, reload included — while never
leaving localStorage, because `writePref` silently drops any key absent from
`DOTFILE_KEYS` and `imbatranimos:file-associations` was not in it.
`rehydrateDotfileStores` was missing the store as well, so even with the key
registered a fresh browser would have kept its import-time default. A same-tab
reload cannot distinguish "dotfile" from "localStorage", which is exactly why it
went unnoticed. Registering a store in `DOTFILE_KEYS` is load-bearing rather than
bookkeeping, now said so in the code and pinned two ways: a unit test on the key,
and a probe that sets the default in one browser profile and reads it in an empty
one.

Archives are the single **new** mapping, and it nearly shipped broken. Archive
Manager drains a typed intent and ignored the generic `{ openPath, root }` payload
every other opener gets, so a double-click launched it *idle and empty* — worse than
a dead click, because it looks like the app is broken rather than the association.
Fixed inside the app that owns the knowledge, mapping "open" onto brief 78's
list-and-wait browse. The general rule: **`opens` is a promise that the app can act
on the generic open payload**, and reading its intent handler is the check.

Not built as brief 48's `system.intents` — 48 has not landed — so it ships as a core
export shaped as free functions over a store, which 48 can re-export and delete
without touching callers. Recorded debt, not a resolution.

Also removed core's declared dependency on `@imbatranim/logs` (brief 84), the only
add-on it declared, which made turbo print a circular-dependency warning on every
build.

Verified with three Playwright probes on a production bundle behind the real
backend, 23 checks green: `.csv` → Sheets, `Dockerfile`/`nginx.conf` → Code Editor,
`firmware.bin` → the chooser; Open-with once vs "always", the choice appearing in
`/api/prefs` and surviving a reload; Settings listing the types, reporting
`Reset all (1)` and clearing the server copy; a second empty profile on the same
account opening `.md` in Code Editor; and a real `bundle.zip` double-click landing
in Archive Manager **already listing** its two files.

Frontend vitest **1147 → 1150**. Backend unit 408 and e2e 141 unchanged. All 115
turbo tasks green. Zero new dependencies.

## 2026-08-06 — Brief 82: startup apps, and a brief whose premise had expired

An ordered list of apps that open when you sign in, stored as a brief-49 dotfile.
Cheap feature; the interesting part is that **the brief was wrong about the code it
was written against**, and following it literally would have shipped a bug on every
reload.

Brief 82 says brief 49 "deliberately deletes" the layout restore, so every load
lands on a bare desktop and startup apps are the honest replacement. 49 did not
delete it — it moved the layout to `sessionStorage`. A reload of the same tab still
comes back with its windows; only a *new tab* starts bare. "Open the set once per
session, after authentication" would therefore have re-opened everything **on top
of** the restored windows: a second Notepad, a second Code Editor, and focus yanked
to the end of the list every time anyone pressed F5.

The corrected rule: never when a layout was restored, because those windows *are*
this session's arrangement; and never twice in one tab even when the desktop is
empty, because otherwise an app on the startup list can never be got rid of. The
marker lives in `sessionStorage` so it shares its lifetime with the layout it
guards, and a duplicated tab — which copies `sessionStorage` — inherits both
together. That is 49's own session/dotfile split applied one level further in than
82 could see. A consequence worth writing down: **a reload is not a test of this
feature.** Every meaningful probe check opens a fresh browser context.

`imbatranimos:startup` was registered in **both** `DOTFILE_KEYS` and
`rehydrateDotfileStores` — the pairing brief 81 learned the hard way, where a store
had the first without the second and the setting silently never left the browser.

`startupCandidates()` skips ids the registry no longer has and apps disabled in
brief 46, and Settings shows that same function's result — so the "2 apps will open
at startup" line cannot drift from what boot does. A disabled entry stays in the
list, struck through, saying it will be skipped: silently dropping it would lose the
setting, and re-enabling the app should bring its entry back.

Three judgement calls against the brief's letter. **No hand-rolled cascade**: the
brief asks that several startup windows respect brief 52's clamp, which `openWindow`
already does, and it also scatters new windows ±100px around centre — a wider spread
than any stagger worth writing, so `runStartupApps` calls plain `openApp` with no
placement argument. **Buttons, not drag, for reordering**: for a two-to-four item
list, move-earlier/later is keyboard-accessible, screen-reader-legible, needs no
gesture library and cannot half-complete. **Two lists rather than one checkbox
list**: order is the only reason this is a list rather than a set — the last app
opened is the one in front — and an alphabetical checkbox list would hide exactly
that. "Use my current windows" takes **z-order**, so the arrangement you are looking
at is the one you get back.

Verified with one probe, 19 checks green: a new session opens exactly the two
configured apps and nothing else; a reload leaves two windows and not four; closing
them and reloading leaves the desktop empty; the snapshot button rewrites the list
and the next session honours it; a disabled app is skipped while its entry is kept;
and two tabs of one account each open their own set, keep their own layout, and
closing everything in one leaves the other untouched across a reload — brief 49's
model intact.

Frontend vitest **1272 → 1286**. Backend unit 423 and e2e 141 unchanged. All 115
turbo tasks green. Zero new dependencies.

## 2026-08-06 — Brief 48: the protocol seam is live

The largest brief in the backlog, closed. Apps import **nothing** from the OS
any more: the UI kit and pure helpers come from the new `@imbatranim/ui` SDK
package, and every runtime ability arrives through one injected `system` handle
whose TypeScript interface — `packages/ui/src/system.ts` — is the versioned
protocol spec. Core's public barrel shrank to the add-on contract's types, and
eslint in every add-on now rejects a value import from core (planted one to
watch it fail; type-only passes). Swap the in-process transport for a sandboxed
iframe someday and no app changes — which is the entire point.

Departures from the brief, each recorded in the outcome: the spec lives in the
SDK rather than core (both sides must resolve the same context, and it makes
the eslint rule absolute); the file dialog became a **portal capability**
(`system.fs.pick*` — the OS renders its one dialog, apps await pure data, and
seventeen apps' copy-pasted `{fileDialog}` render line is gone); and three
namespaces the 2026-07-19 grilling did not foresee were added as API decisions
(`shortcuts`, `appearance`, `schedule`), plus a `ctx` parameter on
`CommandSource.search` because palette sources run with no mount.

Scoping is the security model, and it caught a real design flaw: `notify` has
no appId field — the handle stamps it — which forced File Manager's habit of
recording OS recents *attributed to the app it launches* into the right place.
Core's `openApp` now records "file X opened with app Y" at the one choke point
every launcher shares.

Mechanically: seven commits, gates green at each. Package split with core-side
re-export shims (core's ~200 internal `cn` imports never moved); protocol +
per-window injection + ten scoping tests; sticky-notes proof (including the
windowless desktop-layer path); file-manager stress test (the brief-81 probes
pass through the handle unchanged); then the remaining **24 apps in a parallel
agent fan-out** — one agent per app on a shared recipe, structured results,
interrupted once by the session usage cap and resumed with the finished half
replayed from cache; then the flip. The shrink exposed one genuine latent bug:
pdfcore-engine's `isNodeEnvironment()` only ever type-checked through an
accidental import-graph leak into `@types/node`.

Verified: 119/119 turbo tasks (the ui package adds four), backend unit 423 and
e2e 141, frontend vitest **1286 → 1292**. Boot bundle **byte-identical** across
the flip (36,476 KB dist, 396 KB entry chunk) — the brief's no-growth bar met
exactly. In the browser, production build: all 29 apps open clean from search
with zero page errors, and the four regression probes (brief 81 ×2, the
sticky-notes seam probe, brief 82's startup probe) all pass.

## 2026-08-06 — Brief 51: the contained dev pipeline, and a broken image build caught statically

`npm run dev` is now `docker compose --profile dev watch`: source syncs from
`apps/` AND `packages/` into the container's own filesystem, dependency changes
rebuild the image, and the hand-list of per-add-on anonymous volumes is gone.
It had rotted **twice** — 7/24 covered when the brief was grilled, then a
23-entry rewrite that was already missing `games`/`logs`/`paint` and never
covered `packages/*` at all, which since brief 48 means host edits to the
`@imbatranim/ui` SDK silently did nothing in the dev container. The dev image
also never copied `packages/` — `turbo dev` inside it has been unbootable since
the SDK split. Lists that cannot glob rot; compose `watch` enumerates nothing.

The grill found a worse bug than the brief asked about: **the prod image build
has been silently broken since the documentation site landed.** `apps/docs`
joined the workspaces, the deps stage copies no manifest for it (tolerated —
`npm ci` skips an absent dir), but the builder's `COPY apps ./apps` brings the
site in afterwards and `turbo build` then runs `@imbatranim/docs-site#build`
with its Astro deps never installed. Proven by simulating a fresh-clone
install from exactly the Dockerfile's manifest set. Fixed in `.dockerignore`:
the documentation site is not product runtime, so it never enters the build
context.

`install:tooling` (`npm install --ignore-scripts`) verified in a scratch clone:
no native compile, no C toolchain, and `tsc --noEmit` on a real app — which
transitively typechecks the whole manifest graph — passes against that install.

The container-run half of the verify bar is **environment-gated**: this
sandbox's egress policy denies Docker Hub's blob CDN, so the images cannot be
built here. The exact commands, and why `games` + `packages/ui` are the right
HMR probes (both dead under the old list), are in the outcome note.

All 119 turbo tasks and backend e2e 141 green; the prod runtime path is
untouched by design.

## 2026-08-07 — Research sweep: the 101-136 backlog

With the autonomous backlog empty (only human-gated 15 and 50 remain from the
old numbering), a new exploration ran: five parallel read-only lenses over the
code and corpus — deferral harvest, shell UX, app depth, platform resilience,
fit-and-finish — each returning evidence-cited candidates. The synthesis is
[wiki/backlog-2026-08-07.md](wiki/backlog-2026-08-07.md): 36 rows in three
waves. Brief files 101-113 were authored the same day, each re-verified
against the code before writing; rows 114-136 get their brief at grill time.

Findings worth logging on their own, because they are bugs, not just briefs:

- **Desktop right-click leaks through window interiors.** Windows are DOM
  children of the desktop container and nothing stops `contextmenu`
  propagation, so Terminal right-click-paste and Minesweeper flagging each
  ALSO open the desktop's widgets menu on top, and the File Manager's
  background menu opens two menus at once. The icons/widgets guard is dead
  code — no element ever sets the attributes it checks. (Brief 106.)
- **The PTY revoke sweep would defeat sliding sessions naïvely built**: it
  calls `sessions.validate()` every 30 s per live terminal, so renewal inside
  `validate()` would let any open terminal immortalize its own session. And
  the session cookie's Max-Age is set once at login, so server-side sliding
  alone is theater. Both traps are in brief 101's decisions.
- **`mod+alt+arrows` cannot be the snap binding**: on non-Mac, `mod` IS ctrl,
  colliding with brief 85's workspace arrows; and `Shift+1` produces `!` in
  `e.key`, so digit combos need an `e.code` matcher. Both in brief 103.
- **Alt+Tab today lands on the least-recently-used window** (ascending z sort
  wrapping to 0), so pairwise quick-toggle has never worked. (Brief 104.)
- **The files search endpoint has no folder-scope parameter** — briefs 112/113
  spec one additive jailed `path` param they share.

The sweep + authoring ran as two agent fan-outs (~1.7M tokens); the second hit
the session usage cap after 5 of 11 authors finished, which is why 114-136 are
rows without files. The five explorers' corrections are folded into the briefs
they touched.

## 2026-08-07 — Brief 101: lock keeps the desktop, sessions slide

Brief 101 **DONE** — the first of
the new backlog. Locking (idle or Start menu) and session loss are now an
opaque overlay over a still-mounted desktop (`visibility:hidden` + `inert` +
`aria-hidden`, behind an `everAuthenticated` per-tab latch): PTY sockets stay
open, dirty buffers survive, and typing at the password field reaches no app —
keyboard gated at exactly three chokepoints via `isShellSuspended()`, with
`topVisibleWindowId()` returning null to silence every app-side save/keydown
hook at once. Explicit log off clears the window store and the per-tab layout,
staying the honest teardown contrast. Backend: sliding expiry as a guard-only
`renewIfDue` (min(now+TTL, created_at+`SESSION_ABSOLUTE_MAX_HOURS`, default
720 h); sub-hour gains skipped so it writes at most hourly) that re-issues the
cookie Max-Age — never inside `validate()`, so the 30 s pty revoke sweep can't
immortalize sessions; login over a still-valid session renews in place so the
terminal's upgrade-time cookie survives lock/unlock. Verified: 7 new unit
tests (auth suites 53; e2e 141; turbo 119/119) and a 10/10 Playwright probe on
the production bundle — same shell ticked 9→20 across lock, buffers survived a
hard 401, the reaped shell printed "Session ended", log off left nothing.

## 2026-08-07 — Brief 102: the last native dialog is gone

Brief 102 **DONE** —
protocol v2. `onCloseRequest` guards may now settle asynchronously
(`boolean | Promise<boolean>`); `closeWindow` keeps the same-tick sync fast
path and holds a promise-guarded close in a `pendingCloses` set (second
request = no-op, cleanup exactly once, rejection keeps the window open). The
kit gained `UnsavedChangesDialog` — Save / Don't Save / Cancel, Win7 phrasing,
two-button form when the app has no save — and `useUnsavedGuard` returns the
dialog node with an optional `onSave`; save-and-close proceeds only when the
dirty flag actually cleared, with the verdict read in a post-commit effect
(reading the ref right after `await onSave()` would see the stale dirty and
abort every successful save — the one trap the spec missed). All nine editor
call sites migrated (notepad's save became awaitable `mutateAsync`;
code-editor saves every dirty tab that has a home; norpdf's guard moved
inside `EditorProvider` to reach `saveToDisk`); image-viewer's
sibling-navigation discard rides kit `useConfirm`. `window.confirm` greps to
zero under `apps/` + `packages/`; ui-conventions §43 now says so as the rule.
Verified: 11 new units (6 windowStore async-guard, 5 SDK hook through a real
React root), turbo 119/119, and probes 12/12 + 6/6 against the production
bundle — the themed dialog up while the Terminal behind it kept streaming
(10→13 ticks), Save-and-close wrote the bytes, Don't Save didn't, Cancel kept
the dirty marker, nothing stacked, zero native dialogs observed.

## 2026-08-07 — Brief 103: the desktop reflows, and the missing reflexes ship

Brief 103 **DONE** — the
brief-52 deferral is paid: `reflowToViewport()` re-fits every window when the
browser viewport changes (200 ms trailing debounce + one boot pass after
`restoreLayout`, and `restoreWindow`/`unsnap` re-clamp saved geometry too).
Maximized windows refill the usable desktop exactly, snapped windows retile,
floaters shrink only when overflowing and keep their title bar reachable —
minSize still wins, resolved through an injected `setMinSizeResolver` so the
store never imports the manifest graph; a no-op reflow returns the same array
so nothing persists. The reflexes: double-click-titlebar maximize/restore,
keyboard snapping on `mod+alt+shift+arrows` over a pure `nextSnapState`
Windows-semantics table (the obvious `mod+alt+arrows` genuinely collides with
brief 85's workspace arrows off a mac), show desktop on `ctrl+alt+d` with a
per-workspace stash that restores stacking order, and the pips' advertised
`ctrl+alt+1..4` finally fires (plus `ctrl+alt+shift+1..4` carry) via an
`e.code DigitN` matcher extension — Shift+1 produces `!` in `e.key`, so the
carry family could never have matched otherwise. Taskbar right-click menu
gained Maximize/Restore. Verified: 24 new units, turbo 119/119, Playwright
14/14 against the production bundle including the exact-fill reflow numbers
and the ?-overlay listing every new row.

## 2026-08-07 — Brief 104: Alt+Tab shows you where you are going

Brief 104 **DONE** — the blind cycle is
replaced by a visual MRU switcher. The ordering costs no new bookkeeping:
`focusWindow` mints a monotonic z on every focus, so z-descending IS the
recency list — minimized windows included, which makes them keyboard-reachable
for the first time. Hold Alt: Tab advances, Shift+Tab retreats, arrows move,
Enter or releasing Alt commits, Esc cancels; a window blur commits the shown
selection (the host OS stealing focus mid-switch would otherwise eat the
switch). Opening selects the SECOND-most-recent entry, so a quick tap toggles
the last two windows — the single most common switch on any desktop, which
today's `(idx+1)%len` over ascending z had turned into lands-on-LRU. Selection
is component state: the store is untouched until commit (Esc leaves z-order,
persist payload and focus byte-identical), and commit is showWindow-if-
minimized + focusWindow, the taskbar's own path. The component owns its
listeners (keyup semantics; gated on isShellSuspended per brief 101) and its
two bindings are documented rows with the host-OS interception note; the old
`window.cycle` registration is deleted. Verified: 10 model units, turbo
119/119, Playwright 15/15 against the production bundle.

## 2026-08-07 — Brief 105: one context menu, promoted at last

Brief 105 **DONE** — the OS had three
hand-rolled right-click menus and they already disagreed on positioning,
dismissal, shadow, surface and danger styling; none of them had a keyboard
contract. `@imbatranim/ui` now owns the only one: a thin wrap of base-ui's
Menu primitives with a point `VirtualElement` anchor at the cursor, so edge
clamping and flipping come from floating-ui instead of three sets of
hand-maintained size guesses (`MENU_WIDTH = 190`, `(available.length + 1) * 28
+ 16`, and the file manager's none-at-all), and `role="menu"` +
Arrow/Home/End/Enter/Escape + focus management come free. Items stay data:
the file manager's union plus `checked?` (real `menuitemcheckbox` with
`aria-checked`) and a `custom` escape hatch for the taskbar's workspace grid.
All three call sites migrated, the file-manager's local component deleted,
and `Desktop.tsx` now hands over raw viewport coordinates because the menu
portals to body. Verified: 8 kit units, turbo 119/119, and 16/16 in a browser
— the bottom-right corner right-click that used to clip off-screen now flips
up-and-left and sits fully inside the viewport. ui-conventions §27 rewritten:
never hand-roll one again.

Two pre-existing bugs the probe confirmed, both owned by brief 106: an
in-window right-click ALSO opens the desktop's widgets menu (windows are DOM
children of the desktop and nothing stops propagation), and the `[data-widget]`
half of that handler's guard matches nothing — no element sets the attribute.

## 2026-08-07 — Brief 106: the desktop answers the mouse

Brief 106 **DONE** — four
defects in one 12-line handler, plus the user's marquee todo. The exclusion
guard was dead code: nothing in the repo sets `[data-desktop-icon]` or
`[data-widget]`, so right-clicking an app icon opened the *Widgets* menu and
the desktop had no Open verb anywhere. Worse, windows are DOM children of the
desktop, so any app that called `preventDefault` without `stopPropagation` —
the Terminal's right-click paste, Minesweeper's flag — ALSO summoned that menu
on top of its own. The guard is now an early-return on
`closest('[data-window-id]')`, an attribute that actually exists, and both
probes confirm no desktop menu appears. Icons stop their own bubble and open
an Icon menu (Open, acting on the whole selection, plus Auto-arrange icons =
`clearPins()` + the hoisted `place()`, which round-trips through the existing
dotfile). The background menu can no longer swallow a click: the `null` return
is gone and Change wallpaper is always there. And the 2026-07-19 marquee todo
is shipped — selection lifted to ephemeral component state (deliberately NOT
the persisted store), press-drag on bare wallpaper draws the band with a 4px
threshold and pointer capture, intersected icons highlight live, Ctrl+click
toggles, Ctrl+drag adds, Escape clears, Enter opens the set. Escape/Enter had
to be a window listener rather than a container handler: after a marquee drag
nothing inside the desktop holds focus. Verified: 11 marquee units, turbo
119/119, Playwright 24/24 first run.

## 2026-08-07 — Brief 108: `onIntent` finally has a consumer

Brief 108 **DONE** — the shell's half
of re-delivery always worked (`openApp` on an open single-instance app focuses
the window and re-sets its intent), but Archive Manager drained its intent once
behind a `startedRef` and never looked again. It is the only manifest that is
both single-instance and declares `opens`, so it was the one app where a user
hit it: open zip A, double-click zip B in Files, and the window focuses still
showing A with B's payload rotting in the intent map. It now subscribes
through `system.intents.onIntent` — the seam's first caller since brief 48
shipped it — with a ref-indirected callback so the subscription is made once
per handle. `startedRef` retires because `onIntent` consumes the pending
launch payload on subscribe, leaving a StrictMode remount nothing to re-run.

The delivery rule moved out of the component into a pure
`lib/intentDelivery.ts` (`normaliseIntent` + `deliveryFor(phase, intent)`),
which is what made it unit-testable without mounting React; archive-manager
gained its first vitest config for the 6 units. A payload arriving
mid-extraction defers rather than aborting — there is no job-cancel endpoint,
so "abandon" could only orphan a running backend write — and several arrivals
collapse to the newest, because the intent map holds exactly one slot per
window. Everything else resets totally and runs at once. Verified: turbo
120/120, Playwright 10/10 — the A→B switch happens in one window, Extract all
still completes afterwards, and a delivery in the `done` phase switches back.

## 2026-08-07 — Brief 107: a toast you can actually answer

Brief 107 **DONE** — a live
toast was strictly less capable than its own history entry: the panel row for
an item opened the raising app, the toast had only a dismiss X, and it
auto-dismissed in six seconds while the user hunted for the window.
`RingingBanner.tsx` said the cost out loud — "a toast has no buttons — so a
snooze offered only from the notification centre would be a snooze the user
cannot press" — and since brief 93 alarms fire with no Clock window open at
all, which is exactly when that hurts.

`SystemNotifyInput` now takes `actions: {label, payload}[]`. They are
intent-shaped DATA, never closures: activating one calls
`openApp(<raising app>, payload)`, which survives postMessage, the persisted
history, and the window that raised it being closed — none of which a callback
can do. The handle needed no change, because it already spreads the input
while stamping `appId`, so an app can only press buttons in its own name. The
addition is optional, so `PROTOCOL_VERSION` stays at 2, and `notify` only
writes the key when non-empty so existing callers' persisted JSON is
unchanged. Toasts also gained click-to-open, a shared `NotificationIcon` used
by BOTH surfaces (ui-conventions §23 promised the raising app's icon and
neither surface had ever rendered one), and a hover/focus-within hold on the
auto-dismiss — a button must not be a race against six seconds. History rows
deliberately render no actions: a stale Undo pressed hours later is a footgun.
Clock is the first adopter, applying the snoozed alarm through `onIntent`.

The probe caught a real regression of my own from brief 106: its
Enter-opens-selection listener called `preventDefault` on Enter **globally**
whenever a desktop icon happened to be selected, so a focused button anywhere
in the OS silently stopped working. It is now scoped to
`e.target === document.body` — the after-a-marquee case it was written for —
and brief 106's probe still passes 24/24. Verified: 8 new units, turbo
120/120, and 13/13 in a browser.

## 2026-08-07 — Brief 109: dotfile writes that actually stick

Brief 109 **DONE** — the
dotfile pipe every registered store shares had a quiet data-loss bug:
`flushPrefs` cleared `pendingWrites` *before* the PUT and swallowed the
rejection, so one blip, one 500 or one badly-timed expiry meant the write
simply never happened. Worse, `hydratePrefs` merges server-over-local, so the
change looked applied — the localStorage mirror lied — until the next sign-in
snapped it back to the stale server copy. Exactly the class of bug brief 81
recorded as invisible: only a second browser can see it.

The batch now leaves the queue only on confirmation, and only for keys whose
queued value is still the one that was sent, so a mid-flight rewrite keeps the
newer value. Failures are classified rather than swallowed: 401 holds the
batch and stops retrying (the write is fine, the session is not), any other
4xx drops it with a single notification rather than looping on a body the
server will never accept, and 5xx/network backs off from 5 s to a 60 s cap. An
in-flight guard plus a follow-up flag replaces the accidental
one-request-at-a-time protection the old clear-before-PUT provided. The unload
path is now `fetch(..., {keepalive: true})` on `pagehide` — the previous
`beforeunload` + XHR was an aspiration, since browsers routinely abort
in-flight XHR as the page goes away — and AuthGate re-flushes on the
authenticated transition, which is what makes a 401-held batch land after
re-login. The backend PUT echoes per-key `updated_at` so a two-browser
conflict has a timestamp to reason with; last-writer-wins stays the merge rule.

Verified: 5 frontend units + the backend echo test (turbo 120/120, backend 431
+ 141 e2e) and 12/12 in a browser — under a simulated 503 outage the wallpaper
applied locally while the server kept the old value, the retry landed it when
the outage lifted, hiding the tab inside the debounce window still delivered,
and a 401 held the batch without hammering until re-auth flushed it.

## 2026-08-07 — Brief 110: the migration ledger, and Wave A closes

Brief 110 **DONE** — `migrate()` ran
all of history on every boot behind six bare `try/catch` blocks whose
catch-all swallowed SQLITE_FULL, SQLITE_IOERR and SQLITE_READONLY exactly as
it swallowed a duplicate column. A disk-full boot left the schema silently
half-migrated, every later INSERT naming the missing column 500'd, and the
audit filter dutifully recorded `server.error` lines pointing nowhere near the
cause.

`PRAGMA user_version` is now the ledger: six numbered steps carved out of the
old body verbatim, each run with its stamp inside one transaction, so a
throwing step leaves the stamp behind it and the next boot resumes exactly
there. A current database boots on a single PRAGMA read. The historical
catches became narrow matchers through one shared `isAlreadyApplied` helper —
duplicate-column for the ADD COLUMNs, no-such-column for the href→url rename —
and steps added from now on get no catch at all, because the ledger already
guarantees once-only execution. A failure is state rather than a crash:
throwing out of `onModuleInit` would give a restart-looping container with no
UI and, on the kiosk ISO, no host shell to read why. Instead the flag is set,
the reason is recorded (audit + stdout), boot continues, every API request
answers 503 naming the failed step, and `/health` says `degraded` at HTTP 200
so a compose healthcheck cannot flap the container and hide the message.

Two findings from writing the fixtures. `chmod 444` cannot simulate a write
failure in this container because we run as root, so the failure case
obstructs the schema instead — a VIEW named `sticky_notes` slips past
`CREATE TABLE IF NOT EXISTS` and fails step 2's ALTER with a plain
SQLITE_ERROR, which is precisely the class the old catch ate. And a column
that exists only in the baseline CREATE is never backfilled onto an older
table, so a new column must always ship as its own step — recorded in the
brief because it is a standing rule now, not a one-off.

Verified: a new 5-case db.service spec (including an old-shape database
migrating to a schema byte-identical to a fresh one, and a `VACUUM INTO`
snapshot carrying the stamp so brief-80 restores stay current), turbo 120/120,
backend 431 + 141 e2e, and a live check — an obstructed database served
`degraded`/503 with the step named, and the real in-use dev database, a
genuine pre-ledger version 0, converted in place on boot with its 14 tables
unchanged.

**Wave A of the 2026-08-07 backlog (101-110) is complete.**

## 2026-08-07 — Brief 112: the file manager gets the search box its backend has had since brief 45

The endpoint was already jailed, bounded and authed; it just could not be
pointed at a folder. One additive optional `path` on `SearchQueryDto` fixes
that — the walk starts at `resolveSafe(root, opts.path ?? '')` and still emits
`relative(rootDir, abs)`, so hit paths stay root-relative and the command
palette's responses are byte-identical. Seven new spec cases hold that line,
including a `../..` scope rejected by the same resolver as every other path.

The interesting part was not the box, it was where the results go. Rendering
them inside the existing list pane would have inherited four things that belong
to the *current directory* — the upload dropzone, the clear-on-click, the
background context menu and the listing's arrow-key handler — so ArrowDown
would have moved an invisible selection through a hidden folder and a dropped
file would have landed in the wrong place. The results view is a sibling that
replaces the pane outright.

Three corrections the code demanded over the brief. The brief asked for a
hand-rolled fetch with a request-id guard; this app already has exactly one
data-fetching dialect, and a keyed react-query IS the out-of-order guard, so
that is what it uses. The brief said bind Ctrl+F "exactly like Ctrl+H" —
Ctrl+H's app-root handler is dead until something inside the window has focus
and bails on INPUT, which would have made Ctrl+F dead inside the very box it
focuses and given the key to Chrome; `useTopWindowKeydown` is the real window
scope. And the status bar and preview pane were both quietly lying under
results — "47 items" over three hits, and a blank preview because a hit is not
in `orderedEntries`. Both now tell the truth, the preview by resolving the hit
through its own parent listing rather than a synthesized `size: 0`.

One toolchain fact worth remembering: **React Compiler bails on a component
that passes a module-level-constant-derived value into an imported function
during render.** `scopeLabel(rootCfg.label, path)` — `rootCfg` comes from the
module's `FS_ROOTS` — silently cost FileManager.tsx its whole memoization, with
the error reported against an unrelated `useCallback` 300 lines away. The same
call inside a child that receives `rootLabel` as a prop is fine. Formatting
moved into `SearchBox`/`SearchResults`/`SearchStatus`, all reading one pure
`searchPresentation.ts`, which is where it belonged anyway.

Verified: turbo 120/120, backend 443 + 141 e2e, an 11-test presentation spec,
and a 27-check browser probe on the production bundle — scoped hits, the
"Results in /docs" header, Enter opening Markdown Editor through the
association registry, Esc restoring the listing byte-for-byte, content mode
waiting for Enter, Ctrl+F from both the listing and inside the box, the palette
unchanged, console clean — plus a `FILES_SEARCH_MAX_RESULTS=2` run proving the
truncation banner the palette drops on the floor.

## 2026-08-07 — Brief 111: the file manager grows a keyboard

Every verb in the flagship app was right-click-only, and the menu itself had no
keyboard route into it. F2, Delete, Shift+Delete, Ctrl+C/X/V/A, Shift+F10 and
the menu key are all bound now — on the list wrapper that already hosts the
arrow keys, never on the window, because the kit's dialogs portal to body and a
window-level Delete would fire while a confirm dialog has focus.

The clipboard had to go multi-entry to make Ctrl+C honest: copying five
selected files and silently taking one is a trap. It pastes with
`Promise.allSettled`, reports "2 of 3" rather than all-or-nothing, and extends
the old cut-clears-only-after-success rule to a batch by keeping exactly the
entries that failed.

Range selection needed two refs, not one. The anchor is obvious. The **cursor**
— where the next arrow moves from — is not, and the browser probe is what
proved it: with a range on screen there is no single "current row", and picking
an end of the range by direction of travel makes Shift+Up after Shift+Down walk
off the *start* of the range instead of pulling its end back. Both live beside
the selection rather than one level up, because `clear()` must reset them and
`clear()` is called from four places.

The probe also caught a crash this brief introduced: the new `verbCount` called
a helper that reads `selectedEntries`, which is derived fifty lines further down
the component — a temporal-dead-zone throw that fires only at the instant a
context menu opens. Types, lint and 36 new unit tests were all green. Opening
the menu in a real browser is the only thing that found it, which is the whole
argument for the verify bar.

Verified: turbo 120/120, backend 443 + 141 untouched, 36 new pure tests
(range maths in both directions and with a vanished anchor; every verb key and
every key that is deliberately not ours; inertness for all eight verbs across
rename, modal, open-menu and text-field), and a 27-check browser probe covering
ranges, F2, both delete dialogs, a two-file copy-paste, a cut that clears only
after landing, the row-anchored menu key, "Copy 2 items", and a splitter that is
finally the same `role="separator"` markdown-editor has always had.

## 2026-08-07 — Brief 113: find in files, and the loader finally has one door

Brief 88 deferred this with a condition ("should follow the File menu"), and
the File menu shipped in 88. The grep has been live since 45; what it could not
do was say *where* in a file it matched, so there was nothing to group a
results panel under. `SearchHit` now carries an optional `matches` array behind
a second opt-in flag, which keeps the palette's and the file manager's
responses byte-identical — a test pins that literally.

The interesting change is `contentMatches` → `contentLines`. The old boolean
answered "did this file match", conflating it with "could this file be
searched at all" — unreadable, oversized and binary files all returned false.
The new function returns `null` for never-looked and an array for looked, and
the caller needed that distinction the moment it had to decide whether to
render a group with no rows under it.

Two smaller honesty calls. A file matched only by its NAME is kept in the
results and labelled as such, because typing a filename into find-in-files and
being told "no matches" for a file you can see is a lie about the search, not
about the file. And `truncated` renders a banner rather than being dropped, the
same rule brief 112 applied to the file manager.

The loader hoist is the structural part: the effect body became `openTargets`,
and `openPath(root, path, { revealLine })` is the panel's only door — the same
one the launch intent and the session restore use. Reveals queue in a ref and
are applied after `restoreViewState`, because in the other order the restored
scroll position silently undoes the reveal. One case the brief did not
anticipate: re-clicking a hit for the tab that is already active changes no
state, so the activation effect never re-runs and the queued reveal would sit
there forever; that path applies it inline.

Two environment facts worth keeping. Hoisting the loader made the setState
calls traceable to the React Compiler lint, which correctly flagged the
everything-already-open path as synchronous — the effect now hops a microtask
explicitly, which is what the old inline async IIFE was doing implicitly. And
Monaco 0.54 focuses a contenteditable `div.native-edit-context` (the EditContext
API), not the historic hidden textarea; the close path needs a rAF so the focus
call lands after the unmount commit rather than before it.

Verified: turbo 120/120, backend 451 + 141 e2e, 9 new frontend unit tests, and
a 17-check browser probe — Ctrl+Shift+F, Enter-only search, grouped line
numbers, a click landing on line 3, an unsaved edit surviving a re-click, Esc
returning focus to Monaco, and the palette unchanged — plus a capped run for
the truncation banner. Eager-chunk delta: none; the panel imports no Monaco.

## 2026-08-07 — Brief 114: Compare with HEAD, and a teardown bug the console found

Git GUI is the one app whose whole job is comparing versions of a file, and it
could not open the OS's real side-by-side diff editor — the only door into it
needed two files on disk, and "what is committed" is not a file.

`show` joined the exec allowlist the way every other subcommand did: one more
literal at one more call site, no generic route. The revision is the hardcoded
`HEAD`. A `rev` parameter would have been easy and would have widened the
surface to every object in the repository for nothing the UI asks for.
`HEAD:<file>` is also the one place a path becomes part of a *revision*
argument rather than a pathspec after `--`, so it gets a stricter guard on top
of the usual one: no leading dash, never absolute, no `..` segment. Six cases
against real git, including a filename full of shell metacharacters that stays
literal.

A file with no blob at HEAD returns `{ content: '', exists: false }` rather
than 404. Newly added is a state, not an error, and the caller renders it as an
empty left side labelled "new file".

The Diff tool's intent gained `leftText`/`leftLabel`. Git GUI already speaks to
the git API, so it fetches the blob and hands the text over; teaching the
editor package about git would have been the wrong coupling, and writing HEAD
to a temp file would have put a file in the user's home that they never asked
for.

The console-clean bar earned its keep twice. It caught that the Diff tool's app
id is `diff`, not `diff-tool` — the intent went nowhere, silently. And it
caught a real teardown bug: with models loaded, @monaco-editor/react disposes
both text models while the widget still points at them, and Monaco logs
"TextModel got disposed before DiffEditorWidget model got reset". The Diff tool
now detaches with setModel(null) in its own unmount cleanup, which React runs
before the child's on a deletion. It reproduced in this brief's flow and not in
brief 99's two-file flow, so it was latent rather than universal.

turbo 120/120, backend 457 + 141 e2e, a 9-check browser probe against a real
repository.

## 2026-08-07 — Brief 115: the terminal grid learns how wide an emoji is

xterm's default cell-width table is Unicode 6, which predates emoji being
double-width. The consequence is not cosmetic: the grid is laid out from that
table, so a character measured one column narrower than the font draws it
displaces every cell after it on the row, and the shell's own cursor
arithmetic — which assumes the terminal agrees with it — then eats characters
while you edit a command line containing one.

`@xterm/addon-unicode11` fixes it, from the same sanctioned addon family the
app already loads three members of. The catch: `term.unicode` is a proposed
API, so without `allowProposedApi: true` the addon throws on activate and the
entire terminal lands in the error boundary. That failure is how the flag got
found — the app crashed cleanly and said why, which is the error boundary doing
its job.

Measured, not asserted: print `🎉X` and `AAX` and compare rendered widths.
Before, 15.7px vs 23.5px. After, 23.5px vs 23.5px. Both from the production
bundle against the real PTY.

## 2026-08-07 — Brief 117: refiling a task stops meaning retyping it

The smallest kind of gap: the backend has accepted `listId` on a todo patch
since brief 73, and the app had no control that sent one. Moving a task between
lists meant deleting it and typing it again, which threw away its due date, its
importance and its manual position.

A per-row chip strip — "No list" plus every list, the current one pressed —
reusing the slot and shape the due editor already occupies, plus a Move beside
Complete and Delete in the bulk bar. Chips rather than a dropdown because they
show where the task is filed without being opened, and there are rarely many
lists. Picking the list a task is already in closes without patching: the user
answered the question, and a no-op write is not an answer.

Verified with a probe that stars a task before moving it and checks the star is
still there afterwards — the thing delete-and-retype destroyed.

## 2026-08-07 — Brief 119: a link to a CSV opens the CSV

The markdown preview handled relative links to other markdown files and told
the reader to go to Files for everything else — the app declining to do its own
job, in a system that has known which app opens a `.csv` since brief 81.

Those links now go through `assoc.resolveOpener`, reached straight off the
handle, so no add-on had to import from another. Markdown links still stay in
the markdown editor even if the user has associated `.md` with something else:
following a link inside a document set is reading, not launching, and there is
a test that pins it against a registry that maps `md` to Notepad.

The third answer matters as much as the first two. When nothing claims an
extension, the toast now names the file and says so, rather than implying the
reader should have known where to look — and, verified in the browser, it opens
no app at all rather than guessing one.

## 2026-08-07 — Brief 116: the calculator's fourth tab

A converter is a table, so this is mostly `engine/units.ts` and its tests. Two
things kept it from being a rote one.

The shape follows the physics. Length, mass and data convert through a base
unit by one multiplication; temperature does not, because its scales have
different zero points. Forcing temperature into the factor table would have
been the easy move and would have been wrong, so it is modelled as functions
pivoting through Celsius, and a test asserts that a same-unit temperature
conversion is identity — the thing a stray factor would break.

And data lists decimal *and* binary prefixes side by side, which is the reason
the category earns its place: a "500 GB" disk really is 465.66 GiB. A converter
that quietly conflates the two is worse than not having one.

The tests assert definitions rather than outputs — an inch is 25.4 mm, a mile
is 5280 ft, a pound is 0.45359237 kg, −40 is where the two temperature scales
cross — plus table integrity: exactly one base unit per category, unique ids,
both defaults present, no factor anywhere in temperature. `convert` returns
null for an unknown unit or a non-finite input rather than 0 or NaN, and the
pad shows nothing plus "That is not a number" instead of a stale result.

Like Programmer, the tab takes neither the memory register nor the tape: a
conversion is a pair of numbers with units attached, and half of it on the tape
would record something never computed.

## [2026-08-13] maintenance | Out-of-repo working tree folded back in

Development had forked after brief 51. The work of briefs 52–119
(2026-07-24 → 2026-08-06) had been done in a working tree kept outside
version control, while the repo itself held the history and the remote and
had continued independently for three briefs.

That tree was adopted wholesale, area by area — root config, packages,
core, add-ons, backend, infrastructure, corpus, tooling. The result is the
out-of-repo tree's state, not a reconciliation of both.

**What the repo side contributed, and why nothing was lost.** Its briefs
52–54 collided by number with different briefs on the other side, but were
superseded in substance rather than dropped: the Tooltip nested-button fix
(`render={children}`) is in the adopted `packages/ui` **plus** a
non-element-child fallback and a `z-[1100]` layer over dialogs;
`apps/core/src/lib/desktopBounds.ts` reappears as
`shared/store/clampToDesktop.ts` + `desktop/widgetGeometry.ts`;
`AppErrorBoundary` moved under `shared/components/window/`; `OpenFilePicker`
became `shared/components/files/FilePicker.tsx`. The stale `todo/48` was
dropped because brief 48 is **done** in the adopted tree.

**The one genuine loss avoided:** brief 55, the grilled-but-unbuilt app
marketplace, had no counterpart on the other side — which still carries
todos/install-apps-from-github.md open,
never having promoted it. It survives as
briefs/done/120-app-marketplace-install-from-url.md,
renumbered off the taken 55 and otherwise unchanged. This is the one
deliberate exception to the never-renumber rule: the number was not free on
both sides, so keeping 55 would have overwritten unrelated shipped work.

The `.claude/` skills directory came across with the tree.

## [2026-08-23] maintenance | Corpus realigned to personal-skills 0.29.0

The skills library at `my-personal-skills` moved 0.23.0 → **0.29.0**
(a marketplace plugin now; the vendored copy under `.claude/` was deleted from
this repo the same day). The corpus was written against the old roster, so:

- **`routing.md` rewritten** to the current `orchestrate` template — the
  `**Implement/Review/PR skill:**` header block, an intent table covering the
  new skills (`improve` for audits, `impeccable` + the taste presets for design,
  `web-design-guidelines`, `writing-guidelines`/`unslop`, `diagram-design`,
  `thermo-nuclear-review`, `corpus-docs-site`, `bootstrap-vps-deploy`,
  `corpus-flow` §9 for vocabulary), the knowledge-routing table, and a per-task
  READ/SKIP/SKILLS table using the real tree (`apps/core`, `apps/add-ons/*`,
  `apps/backend`, `packages/ui`, `infrastructure/`, `iso/`, `apps/docs`) —
  the old one still said `frontend/` + `backend/`. Dropped the route to
  `web-research`, a skill 0.29.0 pruned; research is now inline and **gated**.
  Added the standing note that **the identity lock overrides the design
  skills** — they work inside Win7-classic/B&W/one-accent/zero-radius, never
  propose a replacement for it.
- **`wiki/glossary.md` created** (corpus-flow §9's domain-modeling layer): the
  add-on/manifest/composition-root/registry/widget/desktop-layer/background-service
  vocabulary, the seam terms (`system` handle, capability vs library, kit,
  syscall bridge, compositor, intent, association), state and identity
  (dotfile, session, accent, token, friend-run bar, real-not-simulated), each
  with the synonyms it displaces — plus the three words that carry **two live
  meanings** here: *core* (type-only package vs the shell directory), *session*
  (browser tab vs the `imb_session` auth cookie) and *manifest* (the exported
  object vs `apps/core/src/manifest.ts`). Registered in the docs site
  (`apps/docs/scripts/sync-corpus.mjs` + the Starlight sidebar).
- **`CLAUDE.md`** gained the two-graph rule (corpus = why, grep/eslint/tests =
  what, no code graph here yet), the domain-modeling section with the
  three-part test a decision must pass to be recorded, and the
  TodoWrite-vs-corpus and one-commit-per-corpus-change conventions.
- **`wiki/ui-conventions.md` §1 corrected.** It still told add-ons to import
  values from `@imbatranim/core` and listed a surface that brief 48 deleted on
  2026-08-06 — the rule is now `@imbatranim/ui` for the kit and the injected
  `system` handle for everything that touches the OS, with `@imbatranim/core`
  type-only and eslint-enforced. Rule 4's "still missing" list lost the two
  items that have since shipped (the file-open picker, `useTopWindowKeydown`).
  Verified against `packages/ui/src/index.ts` and
  `apps/add-ons/calculator/eslint.config.js`.

`bash corpus/lint.sh` passes; `index.md` regenerated. **Not done, needs a
decision:** the `codegraph` layer (corpus-flow §0b) is still unbootstrapped, so
structural questions fall back to grep.

## [2026-08-23] maintenance | Code-graph layer bootstrapped (corpus-flow §0b)

The *what* layer now exists alongside the corpus's *why*. `routing.md` had sent
every structural question to grep since the pivot.

**Wired:** `@colbymchenry/codegraph@1.5.0`, installed globally and **pinned**
(MIT but effectively single-maintainer — a supply-chain surface even offline);
telemetry off, which it defaults on. `.codegraph/` gitignored at the root; the
tool writes its own inner ignore too, but the anchored rule is the committed
statement. **`.mcp.json` committed** with an env-overridable path
(`${CODEGRAPH_INDEX_PATH:-.}`) rather than a per-dev `codegraph install` — a
manual per-dev step never gets run and the layer dies silently, the exact
failure §0b exists to prevent. Verified the server over a real stdio handshake:
it initializes and advertises `codegraph_explore`; the other seven tools exist
but are unlisted behind `CODEGRAPH_MCP_TOOLS`, so the CLI is the primary
interface here. `npm run codegraph:init` / `codegraph:sync` added. Index: 808
files, 9,290 nodes, 27,643 edges, ~35 MB, ~3s full rebuild, 0.3s sync, on the
native `node:sqlite` backend (not the 5–10× slower WASM path).

**Benchmarked, because the vendor's numbers only hold where the tool is good**
(details + method in [wiki/code-graph.md](wiki/code-graph.md)):

- **100% caller recall on imported functions** — `useSystem` (53 files),
  `useFileDialog` (16), `useSaveHotkey`, `useUnsavedGuard`, `useOpenIntent`. The
  cross-package barrel through `@imbatranim/ui` resolves correctly; `impact
  useSystem` returns 219 symbols across 78 files. This is the query grep is
  worst at and the graph is genuinely good at.
- **~35% on anything called through the `system` handle.** 35 of `notify`'s 42
  caller files write `system.notify(...)`, and the resolver does not connect a
  member expression to the SDK definition. Since brief 48 that *is* the app↔OS
  surface, so **the graph is weakest exactly where this project is most
  interesting.** Rule: anything with a dot before it goes to grep.
- **0% on `manifest`** — "No callers found" while `apps/core/src/manifest.ts`
  imports 25 of them. **26 export names collide across add-on packages**
  (`manifest` ×25, `APP_NAME` ×5, `formatBytes`/`errorMessage`/`ViewMode` ×3,
  plus 21 two-way); parallel packages with parallel roles produce parallel
  names, and the resolver conflates them. Scope those by path or don't ask.
- Two mechanical traps worth writing down: `callers`/`callees` **default to 20
  results** and print `(20)` as though it were the total; and the `kind:"file"`
  entries must be counted, because a call inside an anonymous callback (a test
  body, an inline arrow prop) produces no named caller node. Three symbols read
  as 33–50% recall until those were counted, then 100%.

**Written:** [wiki/code-graph.md](wiki/code-graph.md) (the numbers, in the
corpus) and `.claude/skills/codegraph/SKILL.md` (the operating rules, in the
**project** — the envelope is per-repo and cannot be written once and reused).
`routing.md`'s knowledge table now splits structural questions three ways:
graph for impact and named-function callers, grep for `system.*` and for
duplicated names, `grep -rnw` for rename completeness.

Not filed as a `decisions.md` entry: the install is reversible (`codegraph
uninit`) and the load-bearing rationale — committed `.mcp.json` over per-dev
install, pinned over floating — is recorded above and in the wiki page.

## [2026-09-06] change | imbatranimOS moves to Ward; the lock screen becomes an honest privacy screen

Identity is Ward's. Deleted: the `imb_session` cookie and its server-side
session store, the sliding-expiry renewal, the argon2 password check, the login
throttle, TOTP enrolment, the first-run setup wizard and its `SETUP_TOKEN`, and
the whole `modules/auth` service layer. `WardModule` registers the global guard
in `AuthModule`'s place.

**The `@Public()` convention and the CSRF Origin check both survived intact.**
They were the good parts: authenticated-by-default with an explicit opt-out, and
an Origin check on state-changing requests that deliberately runs *before* the
public check, because a public route that mutates is the one an attacker picks.

**The most interesting casualty is the lock screen, and it needed a real
decision rather than a port.** Brief 101's lock covered the desktop while
keeping everything mounted — PTY sockets open, dirty editor buffers alive — and
unlocking re-proved the local password. There is no local password now, and
re-proving Ward's means navigating to Ward, which tears the desktop down and
destroys the exact property the lock existed to protect.

So the cover was kept and **the claim was dropped**: it obscures the screen, and
dismissing it asks only that the Ward session is still live. That is a
screensaver, not a lock. It is worth keeping — walking away from a shared room
and returning to a live shell is the real use — but calling it "Lock" would be a
claim this app can no longer honour, so the Start menu now says **"Cover
screen"** and the panel says so in words. A genuine lock would need something
Ward does not offer: a re-authentication that does not leave the page.

**Two consequences fell out that are worth naming.**

*A restore no longer revokes anything.* `BackupService` called
`sessions.destroyAll()` because the restored database carried the **backup's**
credentials, so whoever held a session was no longer necessarily the owner of
the password now guarding the machine. Credentials are not in this database at
all now, so a restore cannot change who may sign in — and a restore that signed
somebody out of the whole estate as a side effect would be this app
overreaching. The test that asserted the revocation was **inverted rather than
deleted**: "a restore does not touch the session" is a real property now, and a
future change reintroducing one should have to argue with a failing test.

*The login lockout was removed, not retuned.* Tightening it on exposure would
have solved a problem this app no longer has: there is no credential here to
brute-force. Ward has its own lockout on the one login page the estate shares —
the right place for it, since a per-app counter guarded one of six front doors
to the same accounts.

**The WebSocket path got the check it needed.** `authorizeUpgrade` now
authenticates *and* requires an `imbatranimos` grant. Both halves are load-bearing:
prm's registration is open to the public, so a live Ward session held by a
complete stranger is an ordinary thing to receive at this handshake, and
authenticating without the grant check would hand that stranger a shell. The
30-second revocation sweep now lines up exactly with Ward's introspection cache,
so a revoked grant closes an already-open terminal within the same window it
stops working everywhere else.

**Tests use a fake Ward client, not stubbed guards** (`modules/ward/testing.ts`),
so the real guard still decides — otherwise every "rejects without a session"
test in the repo would be tautological. Two mechanical notes for the next
person: `jose` is ESM-only and had to be added to Jest's
`transformIgnorePatterns` (there was already a precedent), and `test-setup.ts`
supplies the three required `WARD_*` variables rather than defaulting them in
the schema — the production guarantee that a missing one stops the boot is worth
more than three lines of test setup.

403 unit tests, 116 e2e, 272 frontend — all passing; typecheck clean. Nothing has
been run against a real browser or a deployed Ward.

## [2026-09-06] change | The docs moved to `/imbatranim-os/docs`, and gained an archify diagram

**The URL changed; nothing on disk did.** The estate adopted a
`/<project>/docs` convention, so these docs moved from the sibling prefix
`/imbatranim-os-docs` to `/imbatranim-os/docs`. A clean cut — the old prefix is
gone, not redirected. The served directory (`/var/www/imbatranim-os-docs`) is
what the convention produces anyway, so nothing was copied or renamed.

The new path is **nested inside the app's own `/imbatranim-os/*`**, which used to
be the one thing this pair was carefully avoiding: the old comment in
`vps-deploy/stacks/imbatranim-os.ts` explained that the two prefixes were disjoint
only because Caddy matches literally and the character after `/imbatranim-os` was
`-` rather than `/`. That coincidence is no longer what protects the docs — the
docs route is now written *above* the app route, pinned by the `DocsSite`
construct's route order, and the synthesizer fails the render if it is ever
violated. `astro.config.mjs`'s stale comment was updated to say so.

**One archify diagram added** — one container, one port, the browser is the
display — sitting beside the existing hand-built `LayerStack`. The two do
different jobs: the stack shows the shape, the diagram shows the wiring, and the
diagram's right-hand column is the project's central claim made visible (a real
PTY, a real filesystem, a real home volume, not simulations of them). Sources are
typed JSON in `apps/docs/diagrams/`, compiled by `scripts/build-diagrams.mjs` and
validated before they ship; the rendered artifact is committed because archify is
a per-machine agent skill rather than an npm dependency.

Docs build clean: 16 pages.

## [2026-09-27] done | Brief 137 — Ward sign-in reaches the desktop; local dev signs in through a local Ward

Brief 137 in full: `GET /api/me`, the grant slug corrected to `imbatranim-os` (the
old `imbatranimos` matched nothing Ward issues, so every granted account was
refused), `APP_ROOT` from the build's base instead of the literal `/os/` Ward
rejected, a no-access screen for a 403 instead of a sign-in loop, and the
Terminal's refusal diagnosis on `/me`. Outcome note on the brief.

Alongside it, on the owner's call for every Ward app at once, local dev runs a
real Ward in Docker (`wzd_auth/infrastructure/local`). `apps/core/vite.config.ts`
now serves the desktop under `VITE_BASE` in dev too (read through `loadEnv`, so
`.env.development` can set it while the container build's own value still wins)
and proxies `<base>api` (WebSockets included, the base stripped as Caddy's
`handle_path` does) and `/ward` + `/ward-api` to `WARD_PUBLIC_ORIGIN` from the
repo-root `.env`. Local `.env.development`: `VITE_BASE=/imbatranim-os/`,
`VITE_API_URL=/imbatranim-os/api`. The proxy rewrites `Origin` to Ward's only for
requests from a page on the dev server, which Ward's same-origin check on
`/refresh` and `/logout` needs.

That answers the **local development** half of brief 152 (it was option D there),
not the standalone, friend-run or kiosk half, so 152 stays open for those. Still
true and brief 144's: the session is not refreshed, so the desktop drops to the
sign-in cover about 15 minutes after sign-in. Also unchanged: `npm run dev` (the
compose `watch` profile) runs the backend in a container, where `localhost:8792`
is not Ward; `npm run dev:local` is the path that works.

## [2026-10-03] done | Brief 138 — terminal upgrades: no crash on reset, no held sockets, no Ward secrets in the shell

A client resetting the connection while Ward was being asked crashed the whole backend: Node drops its own socket `'error'` listener before `'upgrade'`. The handler now listens until `handleUpgrade`, and drops a socket that left mid-authentication. Upgrades to other paths get a 404 instead of being held open. Shells start with the backend's environment minus every `WARD_*` name (a denylist, reason in the code). New `pty.gateway.spec.ts` plus an e2e environment round-trip; both fail on the old code. Found while closing it: the git module does not scrub its environment as the brief assumed (todo captured).

## [2026-10-03] done | Brief 139 — the REST client never overwrites collections it failed to read

`loadData` turned every failure into empty data, so after a 401, a 503 or a typo in `collections.json` the next Send saved one history entry over every saved request. Loads now report `ok`, `missing` (404 only) or `failed`, and every write is refused until one succeeds, behind a banner with Retry. Malformed JSON is never overwritten and Notepad is offered for the repair. The add-on's first component test (jsdom, no testing library) covers it.

## [2026-10-03] done | Brief 140 — text saves are atomic

`PUT /files/content` (Notepad, file-manager text writes, the REST client's collections) wrote in place, and a full disk mid-save emptied the file. `uploadFile`'s stage-then-rename became a shared `writeAtomically` helper that `writeFile` now uses too. A mocked mid-write ENOSPC proves the original survives with no staging file left. A save now needs write permission on the directory, as uploads already did.

## [2026-10-03] done | Brief 141 — relaunching a minimized app shows it

`openApp` focused an open single-instance window but never showed it, so every launcher that funnels through it (desktop, taskbar, Start menu, notifications, Files) did nothing visible for a minimized app. It now shows the window after focusing it. An unknown id is refused with `''` instead of throwing, as the protocol documents. Browser-checked with Todo against the local Ward. Notepad, the brief's example, is multi-instance and never takes this path.

## [2026-10-03] done | Brief 142 — an interrupted backup download frees the backup slot

A browser that disconnected mid-backup left tar blocked on a paused pipe, so the slot never freed and every later backup answered 409 until a restart. The download now awaits `pipeline` together with tar's exit, and whichever side fails first reaches `dispose()`. A real-HTTP spec aborts after the first chunk and sees tar killed, the staging copy removed and the next backup succeed.

## [2026-10-03] done | Brief 143 — norPDF asks before replacing an edited document

Open PDF, an intent from Files and a drop each replaced an annotated document without asking. All three now go through `useReplaceGate` (Save / Don't Save / Cancel, Save loading only if it landed), and the file intake moved inside the providers to reach `saveToDisk`. norPDF has a test runner now. Browser-checked: a drop and a pick onto an annotated PDF both ask, and Cancel keeps the edits.

## [2026-10-03] done | Brief 147 — `npm test` runs the backend e2e suite

A turbo `test:e2e` task, with the root `npm test` running `turbo test test:e2e`, so the HTTP-level guard tests (11 suites / 122 tests now) gate the default command. A deliberately broken e2e assertion made it exit 1. The README's command list was corrected on the way: `dev:local`, not `dev`, is Nest watch + Vite.

## [2026-10-03] done | Brief 144 — the Ward session outlives its 15-minute access token

Nothing refreshed Ward's session, so the desktop dropped behind the sign-in cover every 15 minutes and the way back cost a page load. The axios interceptor now refreshes on a 401 and replays once. A timer refreshes a minute before expiry. An unreachable Ward is never read as a sign-out. Taken on the brief's recommendation without the step-3 grill. Checked against the local Ward: a corrupted access cookie heals silently, and 20 idle minutes leave an unsaved Notepad buffer and the session alive.

## [2026-10-03] done | Brief 145 — open terminals survive access-token rotation

The terminal sweep re-checked the cookie the WebSocket opened with, so every terminal closed 15 minutes in. The REST guard now records the newest cookie per Ward session (`WardFreshness`), and the sweep asks Ward with that one. Browser testing found a timing gap in brief 144's first proactive refresh, closed by refreshing on sign-in and re-probing `/me` after each refresh. A terminal then ran 47 minutes across three token lifetimes, and ending its session in Ward's console closed it within one sweep. Ward's own Sign out still revokes nothing (its known bug).

## [2026-10-03] done | Brief 146 — the Ward client fails closed on a key-set outage, and is tested

A key-set fetch failure (Ward down after a restart, or past the 10-minute JWKS cache) read as "signed out", a 401. Only jose's token-validity codes are authentication errors now; everything else is a 503. The client's injectable `fetch` serves the key set too, so the reference client's tests could be ported (25 cases). The same fix is owed upstream in Ward's reference client.

## [2026-10-03] done | Brief 148 — extracting a tarball never deletes existing files

A second "Extract here" of the same tarball `rm -rf`'d the first extraction's folders, edits included. The default destination is now `name (2)`… when `name` exists. An explicit destination is merged file by file, for zip and tar, and a folder in the way of an archive file answers 409.

## [2026-10-03] done | Brief 150 — scrub the pre-Ward credential tables

Ledger step 7 drops `auth_user` and `auth_sessions`. Upgraded installs no longer keep the owner's argon2id hash and TOTP secret, so backups stop carrying them, and a restored old backup is scrubbed when it migrates. **Backups downloaded before this change still contain them** on installs older than 2026-09-06.

## [2026-10-03] done | Brief 149 — restore stops asking for a password that no longer exists

Backup settings still said a restore signs you out because the backup brings its own password, and it put the desktop behind the sign-in cover. A restore now reloads the desktop and leaves the session alone, with copy that says so. The apply route drops `signedOut` and the two unused parameters that kept backend eslint red. Browser-checked with a real backup and restore.

## [2026-10-03] done | Brief 154 — a restore that cannot open its database puts everything back

A corrupt `db.sqlite` in a backup used to be swapped in, fail to open, take the pre-restore tree with it, and crash-loop the next boot. The snapshot is now checked (`quick_check`, ledger version) before anything moves. A failed install undoes the swap and reopens the old database. `replaceWith` keeps the old file until the new one opens, and an unopenable database at boot means degraded mode (503), not a crash.

## [2026-10-03] fix | The backup audit line no longer races tar

Found while landing brief 154: `openBackupStream` wrote its `backup.taken` audit line into `.imbatranim/logs` just after spawning tar. GNU tar then failed the backup about one run in three ("file changed as we read it"), and the brief-80 spec flaked inside `npm test`. The line is now recorded and flushed before the spawn. Writes from other requests during a backup could still trip GNU tar. The Alpine image uses busybox tar, which does not check for that.

## [2026-10-03] done | Brief 151 — delete what the Ward cutover orphaned

The cutover's leftovers are gone: argon2, otplib, qrcode and cookie-parser (35 packages out of the lockfile), the auth DTOs, the password-change helper, sign-in history and the `auth.*` log labels, a dead notes service, and every comment describing a login, a first-run wizard or `SessionAuthGuard`. The prod image went from 264 MB to 260 MB with no `argon2` inside. All gates green.

## [2026-10-03] done | Brief 155 — saves ask when the file changed on disk

A line appended in the Terminal while Notepad had the file open was destroyed by the next Ctrl+S. Every file write now accepts the version the editor read (mtime + size) and answers 409 when the file has moved on. Notepad, Code Editor and Markdown Editor then ask Overwrite / Reload from disk / Cancel, through a new kit dialog. Writes without a token behave as before; the office editors are not in this cut. Later the same day it was walked in the browser against the real local Ward: Notepad asked, and Reload and Overwrite each did what they say.

## [2026-10-04] fix | The Git app no longer hands Ward's secret to git hooks

Git ran with `extendEnv`, so a repository's own hooks, pager or credential helper could read `WARD_APP_KEY`; brief 138 had only closed the terminal. Its scrub is now a shared `childEnv()` (`apps/backend/src/child-env.ts`), used by the terminal, git (with `extendEnv: false`), backup's tar and every archive tar call. Fixed directly from the todo, with the owner's go-ahead; a test checks git gets no `WARD_*` name.

## [2026-10-04] decide | Owner answers: local sign-in returns, the ISO is a server, 50 and 120 go ahead

Asked directly, recorded in the new [decisions-estate-era.md](wiki/decisions-estate-era.md), which also finally records the 2026-09-06 Ward move as a decision. **Brief 152: option C.** With Ward unconfigured, a single-user local sign-in returns, so the friend-run bar stands again; inside the estate Ward still owns identity. **The kiosk is dropped:** the ISO becomes a plain Alpine image with the web server's packages pre-installed, reached from the LAN over HTTPS, so the `--no-sandbox` todo is removed as moot. **Brief 15 is parked** on its owner-run QA and deploy. **Briefs 50 and 120 go ahead.** **Old backups holding the deleted login's hash are deleted**, starting fresh. **Briefs 144, 145 and 155** get their grill after the fact.

## [2026-10-04] maintenance | Brief 18 superseded by the server-ISO decision

The kiosk ISO brief moves from done/ to superseded/ with a one-line note: the owner dropped the kiosk, and the ISO becomes a LAN server OS ([decisions-estate-era.md](wiki/decisions-estate-era.md)). A note prepended to it earlier today was taken back out (done briefs are immutable), and index.md was regenerated rather than hand-edited.

## [2026-10-04] decide | Briefs 144, 145 and 155 grilled after the fact: all kept

Asked directly, the owner confirmed every call the runs took: 144's proactive refresh plus a refresh-and-replay on 401, 145's freshness registry over a heartbeat route, 155's Overwrite / Reload / Cancel dialog, and its first cut of the three text editors. The office editors' turn is captured as a todo.

## [2026-10-04] done | Briefs 152 and 153: a local sign-in without Ward, and docs that say so

With no `WARD_*` set, the backend now runs its own single-owner sign-in behind the same `WardService.authenticate`, as the owner decided (option C):
- first-visit setup, optionally gated by `SETUP_TOKEN`;
- scrypt hashes, and an `imb_session` cookie whose hash is stored;
- per-address backoff;
- a restore that ends local sessions again.

The desktop shows its own setup and sign-in screens, and Settings changes the password. The README's `docker run` boots again: a no-environment run of the image came up in local mode, where it used to die at config validation. Walked in a browser: claim, terminal, log off, wrong and right password. Brief 153 rewrote the README, infrastructure docs, architecture and glossary from that. status.md was split: history to 2026-08-06 went to status-history.md, and status is a current snapshot. The two stale todos are closed, and same-origin exposure inside the estate is now an open question.

## [2026-10-04] decide | The server ISO waits; work stays in the Docker container

Asked how the ISO should install, serve HTTPS and be found, the owner chose install-to-disk, Caddy's internal CA, and the IP shown on the console. Then they deferred the ISO itself: for now imbatranimOS is developed and used only in the Docker container. The choices are kept in [decisions-estate-era.md](wiki/decisions-estate-era.md) as the plan for when the brief is written; status.md marks it deferred.

## [2026-10-04] done | Brief 50 — the Browser, on an origin of its own

Real websites through the machine: Scramjet in the viewing browser and a Wisp relay in the backend. The brief put the proxy under a `/proxy/` scope on the desktop's origin. It runs on a second backend port instead, because Scramjet runs pages on whatever origin serves them, and on the desktop's one rewriter escape would hold the session and the terminal. The relay allows only public unicast addresses on web ports, checked on every DNS answer and dialled by address. That is the stricter stance, opposite to the REST client's (brief 43) on purpose. Site cookies are kept by the machine, AES-GCM encrypted, with the key left out of backups. Verified in the Docker dev container: pages, click-through, a YouTube video, cookies surviving a restart in a fresh browser, metadata refused, nothing loaded before the Browser opens. Search engines answered the headless browser with CAPTCHAs; that check and audio are the owner's.

## [2026-10-06] done | Brief 120 — apps from other repos, installed from an in-repo catalog

`marketplace/<id>.json` describes an app in another repository: repo, full commit id, argv build commands, the module to load, and for a service app the server to run. Settings → Marketplace clones that commit into the home volume, builds it in the container and mounts the module natively in a window, with `system` cut down to the descriptor's capabilities. A service app's server runs on loopback while its window is open and is reached only through the desktop's port, with the terminal's checks. Three locked decisions were revisited as the brief required (runtime package manager, supervisor, native external code; recorded in [decisions-marketplace.md](wiki/decisions-marketplace.md)), and the brief's own example changed: commit ids instead of tags, argv instead of shell strings, and a third `host` argument to `mount`. Security-reviewed; the residual risk named is that builds run as the desktop's user. Verified by tests against a real repository, build, server and WebSocket, and a real module mounting in the window host; all 94 turbo tasks and 148 backend e2e tests pass. Not walked in a browser: the dev container's sign-in was out of reach (status.md, owed by the owner). The dev container now reaches the API through Vite's proxy, and a separate commit keeps local `.env` files out of the image build context.

## [2026-10-06] verify | Brief 120 walked in the dev container; the dev image gets git

The owner had the dev volume deleted and the machine set up again with a documented dev-only password (`infrastructure/README.md`, "local development only"). Walked in Chromium with two test apps from a local repository: both installed from Settings → Marketplace at the pinned commit, Ping Pong with a real `npm ci`. Orbits animated in its window with no iframe, set its title, raised a notification on click, was refused `system.fs` by name, and left nothing behind after `unmount`. Ping Pong's server started on 127.0.0.1 when its window opened; the app reached it over HTTP and WebSocket through the desktop's proxy, the server never saw the session cookie, and it stopped within one sweep of the window closing. Uninstall removed both builds and logs. The walk found one bug: the first installs failed with `spawn git ENOENT`, because only the prod stage of the Dockerfile installs git (the Git app had the same gap in dev). The dev stage installs it now.

## [2026-10-06] done | Brief 156 — the office editors ask before overwriting

Sheets and Docs now read with a version and save through a new kit helper,
`saveOverRead`, which runs brief 155's Overwrite / Reload from disk / Cancel
question. Slides never writes the deck, so it needs none. Walked in the dev
container with a CSV and a `.docx`; every branch held. The walk found an older
Sheets bug: edits were notified once per load, so after the first save the
sheet never became dirty again and closing it could drop work silently. It now
notifies on every edit. Todos: office-editors-save-conflict done, totp-recovery-codes
closed (TOTP lives in Ward now), install-apps-from-github marked partly built by
brief 120.


## [2026-10-06] decision | Arbitrary-URL app installs stay unbuilt

Asked whether to start the sandboxed iframe runtime that installing from any
URL needs, the owner chose to leave it: the pinned catalog from brief 120 covers
the real use. Recorded on the install-apps-from-github todo, which stays partly
built. On the game side, Hollow now builds a marketplace module
(`games/hollow/client/dist/os/hollow.mjs` in game-engine); `marketplace/hollow.json`
waits for that commit to be pushed so it can be pinned.

## 2026-10-06 — Owner answers: Ward dropped, shared origin accepted, no registry

The three open questions, asked one at a time. The crimson accent was already
confirmed in decisions.md; the open-questions page had not caught up.
Build-from-source is final, with no registry image even at v1. On the shared
origin the owner chose to stay at `/imbatranim-os` and to drop Ward:
the desktop keeps brief 152's own sign-in everywhere. Written up as brief 157,
which also touches vps-deploy and wzd_auth. The same-origin risk is recorded as
accepted, not fixed. See decisions-estate-era.md.

## [2026-10-07] decision | v1.0.0 declared; every commit now bumps the minor version

The owner dropped brief 15's bar: no friend-run QA and no VPS deploy before v1.
v1.0.0 is the code as it stands (still 1.0.0 in `package.json` and the
Dockerfile; no tag, per 2026-07-19). Brief 15 moved to `done/` with that
outcome. New rule: every commit after this one bumps the minor version.
`scripts/bump-version.mjs` (`npm run version:bump -- --stage`) computes the next
version from HEAD and rewrites the root `package.json`, both lockfile fields and
the Dockerfile's label and `IMAGE_VERSION`. A pre-commit hook was written and
removed: the agent's permission check blocked installing it, so automation is the
owner's call. Recorded in decisions-estate-era.md and corpus/CLAUDE.md.

## [2026-10-07] build | Brief 157: Ward dropped, the desktop signs in on its own

Built across three repos. imbatranimOS lost the `ward` module, the `WARD_*`
variables, the token refresh and the terminal's freshness registry; a new
`identity` module holds the guard and `/api/me`, and brief 152's sign-in is the
only path. A leftover `WARD_*` boots with a one-line notice. vps-deploy passes
`SETUP_TOKEN` as a required secret and drops imbatranim-os's ward edge. Ward no
longer registers `imbatranim-os` or offers it as a `?next=` destination. The
Alt-Tab switcher needed nothing: it never had a Ward source. Walked in the dev
container from the first-run claim to Log off. The decisions, open-questions,
architecture, overview, glossary and status pages say the same. Owner steps
(secret, deploy, claim, delete the app in Ward's console) are in the brief's
outcome and on status.md.

## [2026-10-07] walk | Brief 120's gate met: Hollow from the marketplace

`marketplace/hollow.json` pins game-engine `0d83f70` (GitHub main, with the
mount build from `9575089`). It loads through the real catalog loader with no
problems. In the dev container, on a fresh volume: Settings, Marketplace,
Install cloned the commit, ran `npm ci` (18 s) and `build:os` (under a second)
at the repository root, and served 1.5 MB from
`games/hollow/client/dist/os/`. Open showed the setup screen; Start ran the 3D
town at 45 to 58 fps with the tick advancing. Closing the window removed it and
lost its WebGL2 context; reopening mounted a fresh one and ran again. Two
cosmetic things seen in the window, reported to game-engine rather than fixed
here: the floating label layer draws over the Chronicle and Metrics panels, and
the setup screen's Start button sits over the founders list. Some labels showed
as empty boxes, likely fonts missing in headless Chrome. The walk used the WSL
address on port 5173, since another project's dev server held
`127.0.0.1:5173`; the dev container serves the desktop at `/`.

## [2026-10-07] decision | Arbitrary-URL app installs: built after all

The owner reversed the 2026-10-06 call ("leave it unbuilt") and asked for it
now. No separate grill: the design calls were made from the todo's own
recommendations and written into brief 158
and [decisions-marketplace.md](wiki/decisions-marketplace.md#brief-158-apps-from-a-url-2026-10-07)
for the owner to veto. They are prebuilt only, a same-port opaque-origin
sandbox, per-window token URLs, `notify` as the only capability, GitHub only,
and consent on every install and update. The todo moved to
todos/promoted/.

## [2026-10-07] done | Brief 158 — apps install from a GitHub URL into a sandboxed frame

A public repo with an `imbatranim.json` and its built module installs from
Settings → Marketplace after a consent card. Nothing from it runs on the
machine.
- **The frame.** It has an opaque origin (the iframe `sandbox` plus a CSP
  `sandbox` header). Its files are served under a per-window token, and its
  `system` handle runs over a MessagePort: `sandboxBridge.ts` on the desktop,
  the backend-served `runtime.js` in the frame.
- **Backend.** URL parsing and ref resolution (`source-url.ts`),
  `app-manifest.ts`, pending inspections, tokens, the sandbox routes, and
  migration 11.
- **Desktop.** `SandboxedAppHost.tsx`, the pane's "Install from a URL", and
  `keyboardGuard.ts`.
- **Hardening from an adversarial review** (no Critical or High):
  - the click shield, rate limits and pressing close twice;
  - measuring the clone before checkout;
  - a bare commit must be a branch or tag tip;
  - the listing is robust to a bad row, and tokens are redacted in logs.
- **The Chrome walk then found three more things:**
  - a background frame can keylog;
  - WebRTC is an exit;
  - raising a window reloaded its iframe, because windows were sorted by
    z-index in the DOM.

  Each is fixed and walked again. Verified: typecheck, lint, format; backend
  727 unit and 168 e2e tests; core 452; and the Chrome walk with Hollow and a
  hostile probe app.
- **Owed by the owner:** push game-engine's `imbatranim-app` branch, then
  install Hollow from `https://github.com/<owner>/game-engine/tree/imbatranim-app`.

## [2026-10-07] maintenance | Hollow's URL install now comes from game-engine's main

At the owner's request, game-engine merged the `imbatranim-app` branch into `main` as a subtree,
`games/hollow/os-app/` (merge `8db15ad`), so the app is tested from a stable main rather than a
side branch. The branch is gone. Checked through this repo's installer against the local
checkout (`file:` under the test flag, ref `main`, subdir `games/hollow/os-app`): it resolved to
`8db15ad`, installed, served all four files under its token, and uninstalled. The install URL
once game-engine is pushed: `https://github.com/<owner>/game-engine/tree/main/games/hollow/os-app`.
This replaces the branch URL in brief 158's outcome note; status.md now carries this one.

## [2026-10-09] capture | Brief 159 filed; architecture page's add-on list refreshed

The README screenshot pass saw desktop icons overlap after a viewport resize in
headless Chrome, staying so until reload. Not investigated; filed as
brief 159 with reproduction as
step one and four leads from the code (the `requestAnimationFrame`-debounced
re-placement, pinned icons never re-flowed, the one-cell `taken` check).
[architecture.md](wiki/architecture.md) listed seven add-ons; `apps/add-ons/` holds 27
packages and `APP_REGISTRY` carries 30 windowed apps, so the page now says that and
stops naming a list. The docs site's tour page was refreshed in the code repo's own
commit. `apps/docs/src/content/docs/wiki/` is gitignored, so no synced output changed.

## [2026-10-18] todo | Brief 160 filed: the docs site moves from Starlight to Docusaurus

The owner's call (2026-10-18), one brief in every repo with a docs site. 160 ports the splash landing, AppGrid, LayerStack and the Starlight cards to React, keeps TypeDoc and Compodoc under `static/reference/`, and keeps the URLs. The new sync discovers pages, so the owner picks which of twelve wiki pages the old list left out stay unpublished. The docs workspace stays out of the image. The deploy waits on vps-deploy brief 11.

## [2026-10-19] build | Brief 159 done: desktop icons stay apart after a resize

Reproduced in headless Chrome: 1440x900 to 1440x500 left all 29 icons squeezed together
while the store held the right grid. framer-motion's ref-based `dragConstraints` stops
an icon's animation on every window resize and rescales it within the new bounds, so
each icon froze part way. The limits are now numbers from the measured desktop size
(`ad7bc2e`). The same walk confirmed two `layoutIcons` faults: a pinned icon between
cells blocked one cell instead of all it covers, and a pinned icon below a shrunken
desktop was clipped. Both are fixed, with four unit tests and a headed and headless
walk. Brief 159 carries the
outcome.

## [2026-10-19] todo | Brief 161 filed: the craft suite in sandboxed windows

The owner asked for ArtCraft's crafting apps in the OS, five for v1: WordCraft, GridCraft, CADCraft, PdfCraft and DeckCraft. Read-only clones showed all five are Rust/egui apps whose web build is one wasm canvas, MIT OR Apache-2.0, two to three weeks old and changing daily, with nothing to import into a React add-on. CADCraft, GridCraft and PdfCraft have a postMessage host bridge, but only for a same-origin parent, so none works in brief 158's opaque-origin frame; WordCraft and DeckCraft have no bridge at all. 161 proposes the sandboxed route over a same-origin frame, because a same-origin frame would give an unreviewed release the owner's session and terminal. It also proposes catalog entries pinned to release zips by SHA-256, a "document" grant in place of `fs`, and upstream bridge PRs, with a spike first. The real gaps it fills are CAD (we have none) and slide editing (Slides only views). Six decisions wait on the owner.

## [2026-10-19] build | Brief 160 done: the docs site is on Docusaurus

`apps/docs` moved from Starlight to Docusaurus 3.10 with the same base, URLs and `dist/`
(`2442aaf`). The owner chose to publish all twelve wiki pages the old sync list left out,
so `DENY` is empty and each page has a sidebar entry. The port found that the backend
reference had never been built: Compodoc exits as soon as a `--coverageTest` run passes,
before it writes HTML. The gate is now a separate run, and the threshold is still 35%.
A stale `#the-seam` anchor was fixed, and the architecture diagram no longer names the
production host (`d275b42`). Route parity holds, with `/search/`, the twelve pages and the
backend reference added. An `npm ci` on the image's manifests installs no `@docusaurus`
package. Brief 160 carries the outcome.
The deploy waits on vps-deploy brief 11.

## [2026-10-21] decision | The office suite moves out to imbatranim-office (brief 161 not taken)

Grilled with the owner. They turned down all four of brief 161's routes: the OS should behave like an OS whose apps are all web UI, and a craft's wasm canvas in a sandboxed frame is not that. Research that day showed the crafts' engines are UI-free and already headless (MCP and CLI), but the cost of the owner's first idea, Rust engines behind an API, is the React UI that has to be rebuilt anyway, plus a network hop on every keystroke and two more revisits to run a Rust binary in a compiler-free image. Settled, in [decisions-office-suite.md](wiki/decisions-office-suite.md): Docs, Sheets, Slides, PDF (PDF Viewer and norPDF merged) and a new CAD app move to a separate repo, `imbatranim-office`, in TypeScript with editing in the browser and a server only for one-off jobs, and come back through one marketplace entry that installs all five. The crafts are the reference for behaviour and features. "Client-side JS engines only" is narrowed, not dropped. The owner chose the name over openBureau (taken) and created no remote yet; `imbatranim-office` exists as an empty repo on main. Brief 161 moves to `superseded/` when the suite's briefs are written.

## [2026-10-21] todo | Briefs 162–164 filed for the office suite; 161 superseded

161 moves to `superseded/` with an outcome note carrying the day's research (the crafts' engines are UI-free and already headless; a Rust server needs a compiler or prebuilt binaries; the desktop's CSP has no wasm). Three OS briefs replace it. 162 teaches the catalog "one descriptor, several apps": schema version 2 with an `apps` array, one build and at most one server per descriptor, per-app `multiInstance` and `opens`, and an office set of icons checked against every committed descriptor; Hollow's v1 descriptor stays as it is. 163 adds kit apps: the desktop lends its React and `@imbatranim/ui` on a frozen global, versioned as `SHARED_KIT_VERSION`, and renders the app's component in its own tree with a scoped handle; an import map was rejected because it needs an inline script under `script-src 'self'`. The theme tokens move into the kit so an outside repo can build against a snapshot. 164 is run once per app at parity: it moves the user's choices to the new id, removes the add-on, and replaces two hard-coded ids (`newFileTemplates.ts`, `PREFERRED_DEFAULT`). The glossary's marketplace terms moved to [glossary-marketplace.md](wiki/glossary-marketplace.md), which adds suite descriptor, kit app, shared kit and imbatranim-office; brief 161's "craft app" and "document grant" are recorded as never adopted.

## [2026-10-21] build | Brief 162 done: one catalog entry, several apps

A schema-2 descriptor lists its apps in an `apps` array and installs them in one build: one clone, build directory, log, row and server per descriptor (`9394ea6`, 1.21.0). Version 1 normalises to one app, so Hollow is unchanged. Each app has its own id (unique across the catalog), window, icon, `opens` and `multiInstance`, so marketplace apps can open several windows and appear in Open With after the built-in that claims the same extension. A new `entries` column records what the build produced, and the listing reads it rather than the descriptor; a build that leaves an entry out fails and keeps the previous build live. Walked in Chrome in the dev container with a local two-app fixture copied in with `docker cp` (the dev profile now passes `MARKETPLACE_ALLOW_LOCAL_REPOS`, off by default). The build calls are on a new page, [decisions-marketplace-suites.md](wiki/decisions-marketplace-suites.md), split from decisions-marketplace.md at its line cap. Brief 162 carries the outcome.

## [2026-10-21] build | Brief 163 done: kit apps share the desktop's React and kit

A catalog app can now export a React component, `App`, that the desktop renders in its own tree with its own React, React DOM and `@imbatranim/ui`, lent on a frozen `globalThis.__imbatranimShared` set before the first kit module loads (`5f3f5aa`, 1.23.0). `useSystem()` inside it returns the capability-scoped handle, and the kit's dialogs and save helpers work because they are the desktop's instances. `SHARED_KIT_VERSION` (1) is the contract; a descriptor's `sharedKit` that differs refuses the app with both versions named. Per-app stylesheets are linked once per build. The theme block moved to `packages/ui/src/theme.css` as `@theme static`, so imbatranim-office can snapshot the token names and every token exists at runtime (18 previously unused variables now emitted, no value changed). No import map, no inline script, CSP unchanged. Walked in Chrome with a two-app fixture suite; Hollow unchanged. Brief 163 carries the outcome and two known rough edges.

## [2026-10-22] todo | Brief 164 split into one retirement per app; two todos from the suite's walks

imbatranim-office has all five apps built; Docs and CAD were walked in this OS, and the Slides, Sheets and PDF walks are that repo's briefs 07–09. Brief 164 is now the Docs run, which builds the migration and commits the Office catalog entry (`marketplace/imbatranim-office.json`, the suite's template pinned to the walked commit); 165, 166 and 167 are the Slides, Sheets and PDF runs, each waiting on its walk. Two todos: taskbar activation leaves focus on the taskbar, and brief 163's refusal and same-ref reinstall rough edges.

## [2026-10-22] decision | The desktop moves to its own host; the shared-origin risk closes

The owner asked on 2026-10-21 for a subdomain for the desktop, revisiting the 2026-10-06 call that kept it at `/imbatranim-os` and accepted the shared origin as a risk. `vps-deploy` brief 14, built on 2026-10-22, serves it at the root of `imbatranim.<domain>`, where `imb_session` is host-only, and redirects `/imbatranim-os` there; the docs stay at `/imbatranim-os/docs`. Nothing in this repo changed: the image already defaults to `VITE_BASE=/` and `VITE_API_URL=/api`, the session cookie's path is `/`, and the origin check compares against the request's own host. The note is on both 2026-10-06 entries in [decisions-estate-era.md](wiki/decisions-estate-era.md); it applies once the owner deploys. Signing in again on the new host is expected, since the old cookie belonged to the apex.

## [2026-10-23] decision | Revisit: Linux apps show as OS windows, sent as pixels

Owner grilling, started as "run Spotify on the OS". The owner wants Linux GUI apps in general, with the desktop as their only screen and Spotify as the first one. That revisits the rule in [os-layering.md](wiki/os-layering.md) that the server streams data and never pixels. A Linux app's window now reaches the tab as its image; web apps are unchanged. The layer is our own Wayland host in Rust (smithay), relayed by the backend over the signed-in WebSocket. Greenfield, Xpra, a TypeScript Wayland server and an all-Rust server were rejected. New page: [decisions-linux-apps.md](wiki/decisions-linux-apps.md); glossary gains *Linux app* and *Wayland host*. The grilling continues.

## [2026-10-23] decision | Revisit: Linux apps install at runtime from Nix; Alpine stays

Same grilling. Spotify ships only for glibc and the OS is Alpine (musl). The owner first picked moving the OS to Debian, then chose Alpine with Nix once it was on the table: each Nix package carries its own glibc, `/nix` belongs to `imbatranim` on its own volume, and the user installs Linux apps without sudo. This reverses the pivot era's stance that the Linux side is fixed at image build time ([decisions-pivot-era.md](wiki/decisions-pivot-era.md)), for Linux apps only. Recorded in [decisions-linux-apps.md](wiki/decisions-linux-apps.md).

## [2026-10-23] todo | Briefs 168–173 filed: Linux apps in OS windows, Firefox first

The grilling that began with Spotify ended with a general layer: Linux GUI apps from Nix, shown as OS windows through our own Rust Wayland host, Firefox first (Spotify dropped). The settled calls are in [decisions-linux-apps.md](wiki/decisions-linux-apps.md). Brief-level calls: the feature is on on every machine, title bars follow the app (an exception to the Win7 chrome for Linux windows only), a Settings pane from the start, unfree packages allowed, US keyboard only, lossless changed-region frames near 30 fps. Six small briefs, riskiest first: 168 Nix and headless Firefox, 169 output, 170 input and title bars, 171 popups and the Firefox walk, 172 the pane, 173 lifecycle and sleep. Left out on purpose: linux-apps-after-the-first-wave.

## [2026-10-23] todo | Briefs 174–176 from two open todos

174: activating a
window from the taskbar, Alt+Tab or the launcher moves DOM focus into it (last focused
element, then first focusable, then the content area; the iframe for a URL app). It
stays out of `shared/store/*`, which 164–167 and 169 own.
175: a kit or protocol refusal
renders as an inline panel instead of a crash, a toast and a client-error log.
176: the backend reports the
catalog's kit beside the build's (today `marketplace.service.ts:322` hides it), and the
pane offers Rebuild when only the kit changed. The todos moved to `todos/promoted/`.
`linux-apps-after-the-first-wave` stays a todo until 168–173 are built.

## [2026-10-27] build | Brief 174 done: activation moves focus into the window

A window raised from the taskbar, an Alt+Tab commit, the Start menu or the palette now gets the keyboard (`683ecad`, 1.32.0). One frame after the store call, and only while that window is still the focused one (so never behind the cover screen), focus goes to the element that last had it in the window's content area, else the first focusable element (a URL app's iframe), else the content area, now `tabIndex={-1}`. Focus is remembered from the content area only, so a restore never lands on Minimize; a click inside a window is untouched, and minimising from the taskbar leaves focus on the button. The brief put the Start menu in `appsSource.ts`; it goes through `openApp`, so its path is in `Taskbar.tsx` and moves focus only for an app that was already open. Walked in Chrome in the dev container on remapped ports (5173 was taken): two Terminals by taskbar and Alt+Tab, a minimised one restored both ways, Calculator from Start and the palette, and a URL app from a local `file://` repository whose iframe took the keys. CAD was not walked; it is not in this catalog. The walk found three gaps, left in keyboard-focus-gaps-after-brief-174: xterm eats the Tab keydown so Alt+Tab does nothing inside a Terminal, a new window from Start keeps focus on the Start button, and desktop icons, toasts and `system.window.focus()` don't move focus. Brief 174 carries the outcome.

## [2026-10-27] build | Brief 175 done: a refused app says so in its window

A kit app built for another shared kit, or any marketplace app that needs a newer system protocol, now opens a window showing "Can't open <name>", the sentence from `refusals.ts` word for word, and Open Settings (`81de146`, 1.34.0). It used to throw during render, so the window said "stopped working", a "crashed" toast appeared and a client-error log was sent. The native and sandboxed hosts threw the same protocol refusal, so all three hosts now check in an outer component and render the real host only when the app can run; nothing is leased, fetched or minted for a refused app. Settings has no deep link, so the button opens it at the top. Walked in Chrome with brief 163's kit fixture at `sharedKit: 99` and then `minSystemVersion: 99`: the panel each time, no toast, no client-error request, no module fetched. The walk caught Open Settings bringing Settings up behind the refused window, because the click bubbled to the window root, which raises its window; the panel stops its click now. The pane's own Open buttons have the same bubbling: in-window-open-raises-the-clicked-window. Brief 175 carries the outcome.

## [2026-10-27] build | Brief 176 done: Rebuild a kit app at the same ref

The marketplace listing now reports `catalogSharedKit`, what the descriptor names now, beside `sharedKit`, what the live build was made against (`ff91201`, 1.36.0). When the build's kit differs from the desktop's and the catalog's equals it, the pane says "Built for shared kit N; a rebuild for kit M is available" and offers Rebuild, the same install as Update. When the catalog names another kit too, or an older backend sends no field, the row keeps "Needs an update" and offers nothing; a new ref still shows Update and a missing build Reinstall. Walked in Chrome with brief 163's kit fixture built against kit 99 on a kit-1 desktop: no button while the catalog said 99; Rebuild once it said 1 at the same ref, a new build, and the Kit Notes window that had shown brief 175's refusal ran the app. The build call is in [decisions-marketplace-suites.md](wiki/decisions-marketplace-suites.md). The service has no unit spec, so the backend checks went into the kit e2e suite. The full `npm test` run fails at the core task before and after these briefs, from load-dependent errors in files they don't own (a fire-and-forget import in `prefs.ts` above all): core-tests-flake-under-the-full-run. Brief 176 carries the outcome.

## [2026-10-27] todo | Brief 177 filed: research a warmer look

The owner likes the desktop's minimalism but wants it friendlier: pastel colours, a cute background, maybe Aero glass, "warm, calm and chill". Brief 177 is research for a revisit of the locked identity (B&W tokens, crimson accent, dark-first, zero radius). The Win7-classic layout stays. It asks for references, three directions in light and dark on the real token names, a mock page, and the frame cost of `backdrop-filter` measured, since lightweight is an invariant. Not grilled; brief-board is down, so nothing was filed there.

## [2026-10-28] todo | Briefs 178-182 filed from the owner's answers

The owner answered the four questions briefs 174-176 left, on 2026-10-27, and
imbatranim-office brief 09's on 2026-10-28. 178:
the Alt+Tab switcher listens in the capture phase, so it works over a Terminal.
179: a
window's root click doesn't raise it when the click brought another window to
the front, fixed once in `Window.tsx`. 180:
new windows, desktop icons, toast actions and `system.window.focus()` move the
keyboard in, as brief 174's paths do. 181:
`prefs.ts` imports the notification store statically, if there is no cycle, so
the full `npm test` stops flaking. 182:
a kit app's entry is fetched as its window opens, which closes most of the
suite PDF's 40 ms gap; that gap and Sheets' formula freeze no longer hold back
briefs 166 and 167. The three todos are marked promoted.

## [2026-10-28] build | Brief 178 done: Alt+Tab works over a Terminal

The Alt+Tab switcher's key listeners on `window` run in the capture phase (`770f616`, 1.40.0), so xterm stopping the Tab keydown no longer hides Alt+Tab from it. A key the switcher acts on (Alt+Tab, Alt+Shift+Tab, and the arrows, Enter, Escape and the Alt release while it is open) is stopped there, so the Terminal never also gets it; every other key reaches the focused element untouched. Walked in headless Chrome against the dev container with real key ups: two Terminals and a Calculator, focus in a Terminal, Alt+Tab opened the switcher, a second Tab stepped, releasing Alt brought the other Terminal up with the keyboard in it, and `ech` + Tab still completed in the shell. The global hotkeys share the old cause (Ctrl+K does nothing inside a Terminal): keyboard-gaps-left-after-the-focus-fixes. Brief 178 carries the outcome.

## [2026-10-28] build | Brief 179 done: a click that opens another window leaves it in front

A click anywhere in a window still raises it, unless the click itself brought another window to the front (`90cf397`, 1.41.0). The root notes the store's z counter in its click-capture handler, before any handler inside the window runs; if the counter moved and another window is on top when the click reaches the root, the root leaves it there. Closing or minimising mints no z, so a click that only did that still raises the clicked window. The store is unchanged, and brief 175's refusal panel no longer stops its own click. Walked in Chrome against the dev container with brief 163's kit fixture, whose Kit Hello opens one window: Settings → Marketplace → Open Kit Hello left Kit Hello in front whether it was already open or not, and a click on Settings' uncovered content raised Settings. Brief 179 carries the outcome.

## [2026-10-28] build | Brief 180 done: every new or raised window gets the keyboard

A new window takes the keyboard once its app has mounted (`e233299`, 1.42.0): a marker rendered after the app inside its `Suspense` boundary waits two frames, then calls brief 174's helper if the window is still the focused one, which keeps an app's own first focus such as CAD's command line. A desktop icon, a toast's action, an app's `system.intents.openApp` and `system.window.focus()` move the keyboard into a window they raise; the store and the protocol are unchanged. Walked in Chrome against the dev container: Terminal from Start took typing with no click, Calculator from the palette took `42`, CAD kept its command line, Calculator's desktop icon and a Clock alarm's Snooze each brought their window up with the keyboard in it. No app calls `system.window.focus()` today; unit tests cover it. A side effect: after a reload the restored top window has the keyboard. Left in keyboard-gaps-left-after-the-focus-fixes: Ctrl+K misses a Terminal, and other `openApp` callers this brief did not own raise a window without the keyboard. Brief 180 carries the outcome.

## [2026-10-28] build | Brief 181 built: prefs.ts imports the notification store statically; stays in todo

`notificationStore.ts` imports only zustand, so there is no cycle, and the store was already in the entry chunk: `prefs.ts` now imports it at the top (`0937bba`, 1.43.0), and the eager set shrank by 518 bytes rather than grew. `marketplace.test.tsx`'s axios mock has a `put`. A follow-up (`c5b1bd9`, 1.51.0) resets every prefs module a test loads, since an old module's 5 s retry fired inside a later test. Fifteen full runs (`turbo test test:e2e --force`; without `--force` turbo replays its cache) showed no `EnvironmentTeardownError` and no `api.put` error, and core passed every run it finished after the follow-up. The run is still not green three times in a row: markdown-editor, notepad, code-editor and sheets tests hit vitest's 5 s, and the backend's service-server e2e its 60 s, with the machine's load average between 18 and 55 from other builds. Those are in full-run-timeouts-under-load; the owner closes brief 181 or fixes them first.

## [2026-10-28] build | Brief 182 done: a kit app starts loading when its window opens

The registry's `lazy` factory for a kit app now preloads the entry and the build's stylesheets as the window opens (`99d6115`, 1.44.0) and, once the host's chunk is in, starts the import itself (`608ad1e`, 1.46.0); the host takes the same import. The preload alone measured no gain, 640 ms against 632: React holds a lazy component that resolves just after its fallback for up to 300 ms, the host's effect ran the import after that, and a modulepreload fetches the entry without its ten shared chunks. Starting the import in the factory moves those chunks from about 316 ms to 78. Measured as office brief 09 did, in the production image with the suite installed from a local repository, Open With → ink on NIST SP 800-218, fresh headless Chrome per run, two series of 7 alternating with the before image and PDF Viewer: the suite's median went from 671 to 540 ms and from 661 to 548, PDF Viewer measured 552 and 558. The literal bar, 30 ms under brief 09's 574, is met in one series and missed by 4 ms in the other; PDF Viewer itself was 18 to 24 ms slower here than in brief 09. Refused apps fetch nothing, and nothing is fetched before a window opens. Brief 182 carries the outcome.

## [2026-10-28] build | Brief 164 built (the Docs run); walk unfinished, stays in todo

The built-in Docs is gone and Office is in the catalog, pinned to the office commit `1ca83c0` (`c3baeef`, 1.45.0). At sign-in a one-time migration moves the owner's choices from `docs` to `office-docs` (association overrides, the disabled set, desktop icons, startup apps) and records it in a new dotfile; recents are read through the same table. New Document resolves its opener through the associations and hides when nothing opens `.docx`; the Open With chooser names Office in the Marketplace for an unclaimed `.docx`. The production image shrank by about 35 MB. Walked in Chrome against the dev container with the suite installed: seeded choices moved, `letter.docx` opened in the suite's Docs from Files and from the Start menu's recents. The New Document check and the suite-uninstalled half were not walked when the owner paused the run. Found: Marketplace startup apps never open at sign-in, since the catalog registers them after `runStartupApps()`. Brief 164 carries the note.

## [2026-10-28] decision | The owner's answers: 181 closed, AGPL stays, brief 183, the shell keeps Ctrl+K

The owner answered the questions the last run left, on 2026-10-28.
Brief 181
is closed as built: its own two errors are gone, and the full run's other
timeouts stay in full-run-timeouts-under-load.
**The licence stays AGPL-3.0-only.** Its recorded reason was SuperDoc, which
left the repo with the built-in Docs in brief 164; the licence now stands by
the owner's choice, noted beside it in
[decisions-pivot-era.md](wiki/decisions-pivot-era.md). Marketplace startup
apps that never open at sign-in get
brief 183: the
set waits for the first Marketplace listing when it names an app that is not
registered yet, so the list's order holds. Ctrl+K and the other global
shortcuts over a Terminal stay with the shell; only Alt+Tab is taken in the
capture phase. That item of
keyboard-gaps-left-after-the-focus-fixes is
settled and the rest stay open.

## [2026-10-28] build | Brief 164 done: the Docs run's walk finished

The rest of brief 164's walk, in Chrome against the dev container with Office `909c321` installed from a local `file://` repository; no code changed since `c3baeef`. With the suite installed, the background menu's New Document wrote `Untitled Document.docx` and opened it in the suite's Docs. With the suite uninstalled, `letter.docx` showed the chooser's sentence, "No installed app opens .docx files. Office in Settings → Marketplace does.", with no app picked; New Document was gone; the `.docx` override, the startup entry and the pinned icon's place stayed in the dotfiles, and all came back on reinstall with no prompt. The last walk's right-click opened no menu because the element that owns the background menu is only as tall as the listing: files-background-menu-misses-empty-space. Step 6: `decisions-pivot-era.md`'s office section says Docs left for imbatranim-office; the 2026-08-03 PDF decision gets its note in brief 167.

## [2026-10-28] build | Brief 165 done: the built-in Slides retired for Office's

The built-in Slides is gone and the Office catalog entry is pinned to `909c321` (`dbd0c04`, 1.57.0), which has every walk fix and the Sheets formula worker. `slides` → `office-slides` joined the sign-in migration; a desktop that had moved Docs runs only the new pair. `pptx-preview` and its `echarts` tree left the lockfile (46 packages). With Office not installed a `.pptx` gets brief 164's Marketplace sentence; a `.ppt` gets "No app here opens .ppt files (PowerPoint 97-2003). Office's Slides opens .pptx.", since Office refuses it by name, rather than the hint about the text editor. Walked in Chrome against the dev container with the old choices seeded: the override, the pinned icon's place, the startup entry and a recent all moved, `deck.pptx` opened in Office's Slides from Files and from Start, and the uninstalled chooser named the Marketplace. The production image shrank from 279,598,118 to 278,157,380 bytes. A first build came out 11.4 MB larger because `better-sqlite3` compiled from source under load and the Dockerfile keeps a source build's leftovers: native-build-leftovers-in-the-image. The pin moves again once Sheets computes formulas past row 1000: `office-pin-after-the-row-1000-fix` (closed 2026-11-03). Brief 165 carries the outcome.

## [2026-10-28] build | Brief 166 done: the built-in Sheets retired for Office's

The built-in Sheets is gone (`b81a87a`, 1.58.0); Office stays pinned to `909c321`. `sheets` → `office-sheets` joined the sign-in migration; Univer and ExcelJS left the lockfile (263 packages). Four core tests had been getting Node's types through Sheets' dependencies and now reference them themselves. Three types, three answers with Office not installed: `.xlsx` gets the Marketplace sentence; `.xls`, which Office refuses by name, gets "No app here opens .xls files (Excel 97-2003). Office's Sheets opens .xlsx."; `.csv` is text and now opens in the Code Editor while nothing claims it, as a `.tsv` does, a departure from the brief's literal "shows the chooser" recorded in its outcome. New Spreadsheet opens Office's Sheets and is gone without it. Walked in Chrome against the dev container: the seeded choices moved, `book.xlsx` and `data.csv` opened in Office's Sheets from Files and Start, and the uninstalled half behaved as above; one uninstalled run first showed a stale module, because the dev container's Vite missed a synced file, and was redone after a restart. The image shrank from 278,157,380 to 262,170,013 bytes. Office's descriptor still lists `xls` for Sheets although the app refuses it; that is the office repo's to change. Brief 166 carries the outcome.

## [2026-10-28] build | Brief 167 done: PDF Viewer and norPDF retired for Office's PDF

PDF Viewer, norPDF and `packages/pdfcore-engine` are gone (`51608b5`, 1.59.0), with pdf.js, `@napi-rs/canvas` and the root `pdfjs-dist` override; Office stays pinned to `909c321`. Both ids migrate to `office-pdf`, norPDF first so its icon's place wins; Office's PDF is disabled only when both built-ins were, since hiding the light viewer was not hiding PDF. `PREFERRED_DEFAULT` lost its only row and stays, empty. With Office not installed a `.pdf` gets the Marketplace sentence. Every reference the brief listed changed, including the file manager's and Markdown Editor's tests, which its Files you OWN left out. `norpdf.md` is a pointer to the suite's own `wiki/pdf.md`; merging anything from the old page there is an owner step, since this run may not write in imbatranim-office. The 2026-08-03 PDF decision and the pivot era's office section carry dated notes. Walked in Chrome against the dev container with `.pdf` → `pdf-viewer`, both icons pinned and norPDF disabled: the override, startup entry and norPDF's icon place moved to `office-pdf`, Office's PDF stayed enabled, the NIST file opened in it from Files and from a recent attributed to `pdf-viewer`, and the uninstalled chooser named the Marketplace. The machine restarted part way through; the uninstalled half and the reinstall ran after it. The image built on the third try (node-gyp timed out reaching nodejs.org twice) with a source-built `better-sqlite3`; net of those leftovers it shrank from 262,170,013 to 259,464,127 bytes. Brief 167 carries the outcome.

## [2026-10-28] build | Brief 183 done: Marketplace startup apps open at sign-in

A Marketplace app in Settings → Startup now opens when a new tab signs in (`78741ee`, 1.63.0). App hands its first `loadMarketplace()` promise to `runStartupApps`, which still decides first whether to run (the tab's marker, a restored layout) and, only when the list names an app that is not registered yet, waits for that listing, success or failure, before opening the whole set in order, so the last one stays in front; a list of registered apps opens at once, as before. The Startup pane reads the registry each render, so an app whose listing arrives after the pane mounted shows by name. Walked in Chrome against the dev container with the startup list `terminal, office-docs`: before the brief a new tab opened Terminal only; after it, Terminal then Office's Docs in front; a reload opened nothing new; with the listing failing, Terminal alone; with it held back 12 s, the pane went from Terminal alone to Terminal and Docs as it arrived. Brief 183 carries the outcome.

## [2026-10-31] maintenance | README images retaken after the office retirements

The hero GIF still showed the built-in Docs, Slides, Sheets, PDF Viewer and norPDF icons retired by briefs 164 to 167, and the Marketplace screenshot showed a catalog with Hollow only. Both were taken again (`docs/images/desktop.gif`, `docs/images/marketplace.webp`); `shots.md` records how. The README names CAD among Office's apps and describes the new images. [docs/getting-started.md](../docs/getting-started.md) now says `npm run dev:local` needs `VITE_API_URL=/api`, and `docs/architecture.md` links the docs site pages at their Docusaurus paths; without the variable the desktop stays black, filed as a todo. Checked: `npm ci` with Node 24.22.1, the backend built and started, the desktop answered on port 5173, every relative link in the README and `docs/` resolves.

## [2026-11-02] maintenance | Briefs reset

Part of an estate-wide reset. The 151 briefs in `briefs/done/` and the ten in `briefs/superseded/`
are folded into the wiki and deleted; brief numbering restarts at 01. The last commit that held
them is `621c4dd`: read one with `git show 621c4dd:corpus/briefs/done/158-sandboxed-apps-from-a-url.md`.
Brief numbers in the entries above refer to that set. The seven unbuilt briefs stay as specs,
renumbered in the same order: 168-173 (the Linux apps layer) are now 01-06 and 177 (a warmer look)
is 07.

status.md drops its tables for a dated line per area, the open briefs, what the owner owes and the
open todos. Its one-line table of the first forty-six pieces of work moves to
[build-record-2026-07.md](wiki/build-record-2026-07.md); that page and the two backlog pages keep
their old numbers in a labelled `Old #` column, with the commit to read each spec from. The other
pages name the work and its date. Thirty-one todos are deleted: the twenty-eight in `todos/promoted/`
and three promoted at the top level, all built. `keyboard-gaps-after-brief-180.md` is now
`keyboard-gaps-left-after-the-focus-fixes.md`.

Code comments, test titles, the docs and `infrastructure/README.md` no longer cite brief numbers.
Left as they were: the ESLint rule message every add-on prints ("forbidden (brief 48)"), the
warning about old `WARD_*` variables, a docs diagram label (string literals and rendered text),
and eight test files named after briefs (`archive.brief78.spec.ts` and the like), since renaming files
is outside a comment-only pass.

## [2026-11-02] decision | Themes: Apricot by default, Classic kept

Grilled brief 07 (a warmer look) with the owner over a canvas of three warm directions (Apricot,
Sage, Lavender) and today's look, each in light and dark. Settled: Apricot is the default theme and
Classic, today's look, stays selectable in Settings → Appearance; light is the default mode; Apricot
has rounded corners and Figtree as its UI font, and there is no glass; Sage and Lavender don't ship;
a machine with saved settings moves to Apricot light once. "Theme" now means Apricot or Classic, and
light or dark is the *mode*. This revisits the locked identity; the Win7-classic layout stays.
Record in [decisions-themes.md](wiki/decisions-themes.md) and
[glossary-themes.md](wiki/glossary-themes.md), with notes on the iso-era identity line, the
2026-07-19 crimson entry and the invariant in CLAUDE.md. The canvas source, holding every value, is
[wiki/assets/themes-2026-11/Desktop.dc.html](wiki/assets/themes-2026-11/Desktop.dc.html). Brief 07
stays in `briefs/todo/` until build briefs replace it.

## [2026-11-02] brief | Themes: briefs 08-15 written, 07 superseded

Brief 07 (research a warmer look) moved to `briefs/superseded/`: the grill above made its calls.
The build is split into eight small briefs, run one at a time and deployed together after 15:
08 themes and mode in the stores, with the one-time move to Apricot light; 09 Apricot's colours
and accents; 10 selection fills on the soft accent; 11 Figtree for Apricot; 12 rounded corners and
Apricot's chrome; 13 Apricot's wallpapers; 14 the theme picker in Settings; 15 a check of every app
in the four combinations. In Apricot, `primary` becomes a deep shade of the accent so every text,
ring and border use stays readable; the pastel moves to `primary-container`, which 10 uses for
selected states. They don't depend on 01-06 (Linux apps), which wait for a quiet machine, and run
before them.

## [2026-11-02] brief | 01 built; the in-container proof is owed

Nix is in the prod and dev images (`c5ef3b2`, branch `claude/linux-apps-layer`): Alpine's own
`nix` 2.31.5, single-user as `imbatranim`, sandbox off, `max-jobs = 0`, `/nix` on its own volume,
the nixpkgs pin in `infrastructure/nix/nixpkgs-pin.env` (`nixos-26.05` at `9bb5222`) written into
the system flake registry, and a base profile of DejaVu fonts and the UTF-8 locale archive that the
entrypoint installs in the background. One change from the spec: Nix's profile and caches live in
`/nix/var/imbatranim` (the `NIX_*_HOME` variables and `use-xdg-base-directories`), not in
`~/.nix-profile` and `~/.cache/nix`, because restore refuses a backup holding a link out of the
home. The build environment couldn't pull images or reach the Nix cache, so the container proof
and the Spec 7 numbers are the owner's to run; the brief stays in `todo/` with the commands.
Proven outside a container with Nix 2.34.6: the config, the registry, profile installs under
`max-jobs = 0`, fonts found through the generated `fonts.conf`, nothing written to the home.

## [2026-11-02] brief | 02 done: the Wayland host shows a window

`apps/wayland-host` (Rust, smithay 0.7, Wayland server side only) is the display Linux apps
connect to; the backend starts it on the first tab, talks to it over a control socket
(`apps/wayland-host/PROTOCOL.md`) and relays each tab's windows over `/api/wayland` behind the
Terminal's checks (`f43b42e`). Each tab has a desktop session id in `sessionStorage`, its own
Wayland display and socket, and Terminal shells carry it in `WAYLAND_DISPLAY`. A Linux window is a
canvas in a new kind of OS window. Frames are lossless WebP: 1.2 KB/s for a ticking clock against
2.0 KB/s deflated, equal when scrolling, about 10% more host CPU. foot needed
`wl_data_device_manager`, added. The Terminal add-on sends the session id and the kit list in
core's marketplace host names the new export, both outside the brief's file list. Walked outside the
container with foot and headless Chromium; the dev-container walk and the image build are the
owner's.

## [2026-11-02] brief | 03 done: Linux windows take input; title bars follow the app

The host's seat has a US keyboard and a pointer, with cursor-shape-v1 and xdg-decoration
(`3996293`). Keys go by `KeyboardEvent.code` to evdev codes; the desktop keeps its Global and
Window management shortcuts and the app gets the rest, Escape included. Focus follows the window
manager's focused window; resizing the OS window configures the app within its limits; the close
button asks the app. An app asking for server-side decoration gets the Win7 title bar; one drawing
its own gets a frame only (a `frameOnly` prop on `Window`), and its own bar's move and resize
requests drive the window manager's drag. Walked outside the container with foot and gtk3-demo, 14
checks passing; the browser's reserved keys are listed in the brief from Chrome's documentation,
untested. Popups and subsurfaces are 04's.

## [2026-11-02] brief | 04-06 not started: they wait on 01's proof

The build environment can't pull images or reach the Nix cache, so 01's container proof is owed, and
04 (Firefox in a window) must not be built on an unproven 01. 04, 05 and 06 stay in `todo/` untouched.

## [2026-11-03] decision | The image is self-contained; boot never downloads

Grilled with the owner on the open PR: as few dependencies as possible outside the image. Nix stays,
in the image. The base profile (fonts, locale archive) is installed into the image's `/nix` at build
and copied into a new volume; boot downloads nothing and logs a volume that lacks it. The pinned
snapshot's `packages.json.br` is baked in for 05, from a snapshot the pin now names on
`releases.nixos.org`. Apps and the nixpkgs source still download on first install; the dev test
clients stay. Rejected: a `file://` cache in the image, baking Firefox, dropping Nix, shipping the
nixpkgs source, a boot fallback, following the channel for the index. Record in
[decisions-linux-apps.md](wiki/decisions-linux-apps.md); brief 01's spec and 05's index step are
amended, and 01 is rebuilt to match (`383beba`). The pin's snapshot name is empty until the owner
looks it up; the build stops with instructions meanwhile.

## [2026-11-03] brief | 01 done: Nix and Firefox proven in both containers

The pin is filled: `nixos-26.05.13446.7dcdd87373d7`, and its commit moved to `7dcdd873` (the
2026-11-02 guess from GitHub was a later branch head). Built and run in a session whose Docker
could build through a registry mirror and the session's HTTPS proxy (`a1ddefe`, 1.78.0). From the
desktop's Terminal, in both the prod image and the dev container, `nix profile add nixpkgs#firefox`
installed in 1 m 29 s and 57 s (322 paths, 446 MiB download, 1.4 GiB unpacked), and the headless
screenshot was readable in the Image Viewer, again after `down`/`up` and after a rebuild. Peak RSS
of a screenshot run 208 to 235 MB. The prod image grows 393 to 488 MB (dev 4.72 to 4.93 GB). The
run found `nix store gc` keeping 1,828 derivations; `keep-derivations = false` took the image's
`/nix` from 24 to 15 MB. Seen and left: CJK text has no font (owner's call, in status), Firefox's
sandbox can't make user namespaces, and one screenshot run in fourteen exited 11 after writing the
picture. 04-06 proceed.

## [2026-11-03] walk | 02 and 03 walked again, in the dev container

The walk the owner owed, in headless Chromium against the dev container (dev image at 1.79.0), with
real pointer and keyboard events, 19 checks passing. 02: foot opens an OS window (`linux:foot`)
whose canvas follows its clock; a second tab gets its own socket and no Linux windows; closing the
first tab ends its apps and removes its socket while the second's stays. 03: foot gets the Win7
title bar; typing and Enter, Shift for capitals and symbols, Backspace, ArrowUp, Tab completion and
Ctrl-C each did their job, checked by the files the commands made; the wheel scrolls the scrollback
and a drag selects; resizing the OS window reflows foot (38×100 to 44×121); Ctrl+K opens the
palette while foot has the keyboard; gtk3-demo gets a frame only and its header bar drags the OS
window; the close button closes foot. Two things the walk showed about the machine rather than the
host: every app that exits after its shell is gone stays a zombie, since PID 1 (node, or turbo in
dev) never reaps orphans (06 adds tini); and the walk script had to hold Shift itself, since
Playwright's `type()` sends capitals without it and the desktop passes physical keys.

## [2026-11-03] brief | 04 done: popups, subsurfaces, Firefox in an OS window

The host composes each window from its surface tree, which Firefox needs to show at all (its
content is a subsurface), and places `xdg_popup`s from their positioner, kept on the output from
where the tab says the parent sits; the tab draws them in a layer above every window (`9a607b6`,
1.81.0). Firefox takes no grab for its menus and closes them when it loses the keyboard, so a press
outside every Linux window takes the keyboard from the apps; it draws `<select>` dropdowns and
tooltips in its own window. Stubs: xdg-activation, text-input, viewporter, fractional-scale. A
window is announced with its first geometry, so Firefox stopped growing 52 px per launch. Walked in
the dev container, every line passing. Measured: PSS 506 MB idle, 593 MB with five tabs; Firefox
CPU 3%, 22% scrolling, 17% on a video; 0, 160 and 239 kB/s on the WebSocket; 13 frames/s scrolling,
28 on the video. Chromium's renderer crashed when a window's zoom ran beside a drawing Linux window;
while one is open, windows open with the fade only (1 crash in 5 left, opening an app beside a
playing video). Owner: check Chrome with a GPU.

## [2026-11-03] brief | 05 done: the Linux apps pane, and Start entries

Settings → Linux apps searches the pinned release's package list, installs and removes with the
job's log in the pane, shows the store's size and frees space (`457db5d`, 1.83.0). The 381 MB list
is streamed into a 12 MB index on the `/nix` volume (7 s, 174 MB peak, once per pin; parsing it
whole would cost 1.6 GB). Changes and launches come only from a tab whose desktop session is live
(owner). Installed apps' `.desktop` files become `linux:<id>` Start entries, launched in their own
process group into the tab's session; Linux windows now find their icon through the same id.
Walked in the dev container, 12 checks passing, Free space taking the store from 2.1 to 1.6 GB.

## [2026-11-03] brief | 06 done: Linux apps live with their tab, and sleep under the cover

A session outlives its socket by 30 s; a reload takes it back and the host announces its windows
again (`ab44333`, 1.85.0). After that, or when the sign-in ends, its apps' groups (Start's, and the
socket's clients' through `SO_PEERCRED`) get SIGTERM, SIGKILL 5 s later. The cover screen freezes
them (SIGSTOP) and the host sends nothing meanwhile; a Linux window drawing at least 64×64 pixels
holds the idle cover off; a hidden tab or minimized window gets no frames. tini is PID 1. Walked in
the dev container, 9 checks passing: Firefox survived a reload with its tabs; the cover stopped its
10 processes; hidden, the socket went from 237 kB/s to 0 and Firefox from 17% to 7.5%; a video held
the 5-minute cover off and a still page let it engage; closing the tab left nothing at 38 s. Found:
BusyBox `sh` passes no SIGHUP to background jobs, so a Terminal's `app &` outlives its shell until
the session ends, against the decision's assumption; the owner's call, in status.

## [2026-11-03] decision | The Linux apps layer, grilled after the build

With the owner, on what briefs 01-06 left open. A Terminal's background jobs live with the tab's
session, as Start's apps do: BusyBox `sh` passes no SIGHUP to its jobs, so this revises the
2026-10-23 hang-up rule instead of changing the PTY or the shell. Installs, removals, Free space and
launches come only from the tab that holds the session; reading stays open to any signed-in tab
(confirming the build). While a Linux window is open, windows open and close without the zoom, until
Chrome with a GPU is checked. No CJK font in the image; one installs from the pane. Left for later
briefs: lossy frames for video, Linux windows' places across a reload. Record in
[decisions-linux-apps-built.md](wiki/decisions-linux-apps-built.md), split from
decisions-linux-apps.md, which had passed 200 lines. PR 1 is the owner's to review and merge.

## [2026-11-03] brief | 08 done: themes and mode in the stores

The appearance store holds a theme, a mode and an accent per theme. The wallpaper store holds a
wallpaper per theme. `<html>` carries `data-os-theme` beside `data-theme`, which now means the
mode. Both stores are at version 1: a machine saved before themes moves once to Apricot light,
keeping its accent and wallpaper as Classic's, whether the old blob comes from the mirror or the
server. Nothing looks different yet. `system.appearance.get().accent` now carries the accent's
hex, as its type always said, instead of its id. Classic light and dark screenshots of the File
Manager and Settings windows match the ones taken before, pixel for pixel. Built in `93604c2`
(1.70.0). The capture recipe that 09-15 reuse is in the brief's outcome. Run alongside briefs
01-06, which a cloud session is building on `claude/linux-apps-layer`.

## [2026-11-03] brief | 09 done: Apricot's colours and accents

`index.css` holds four token blocks, Apricot light and dark from the canvas and Classic's two
unchanged, with Apricot light as the bare default so the sign-in screen paints it. Each accent has
a strong pair (`primary`: in Apricot light a deep shade with white on it) and a soft pair
(`primary-container`: the pastel with dark text). A new contrast test holds every Apricot surface,
text colour and accent pair to 4.5:1. Three canvas values were moved just enough to pass: the deep
apricot `#a84f25` → `#a04b23`, light `onVar` `#7a5f4e` → `#735949`, dark error `#ff6b6b` →
`#ff7171`. Classic's windows are pixel-identical. Built in `b35e1b8` (1.72.0); the outcome lists
every preset's hexes.

## [2026-11-03] brief | 10 done: selected states use the soft accent

Every `bg-primary` use was sorted. Selected, current and chosen states (rows, highlighted menu items,
tabs, segmented controls, chips and toggles that are on, the checked Checkbox) moved to
`primary-container`, the pastel in Apricot. Actions, progress fills, badges and thin indicators
stay strong. The kit's `Button` gains a `selected` variant for toggles that used `primary` as
their "on" look. Classic renders as before; the rule is in
[ui-conventions.md](wiki/ui-conventions.md) rule 6. Built in `592b788` (1.74.0). Two calls left to
the owner: "today" in the calendars stays strong, and a selected chip keeps its deep border.

## [2026-11-03] brief | 11 done: Figtree for Apricot

Apricot's chrome renders in Figtree 2.002, vendored from Fontsource 5.3.0 (20,156 bytes); Classic
keeps Space Grotesk and both keep Inter for content. `--font-ui` follows the theme through
`--k-font-ui` in the token blocks, and the window frame, command palette and snipping tool no
longer name Space Grotesk. `assets/fonts/README.md` now records all three fonts' sources: the two
older files turned out to be byte-for-byte Fontsource 5.3.0's. Built in `5e2ae74` (1.76.0).

## [2026-11-03] brief | 12 done: rounded corners and Apricot's chrome

Five radius tokens (`rounded-window`, `-menu`, `-control`, `-item`, `-tile`) are soft in Apricot
and 0px in Classic, where the zero-radius rule now applies alone. Six shadow variables keep
Classic's old recipes and give Apricot the canvas's warm ones. A new `apricot:` variant carries
Apricot's chrome: a padded taskbar without separators, a centred current-task dot, a Start menu
floating 8px clear, no accent border on the focused window, and desktop icons on light tiles.
Classic's windows are pixel-identical. File Manager's table rows stay square, and Settings' own
buttons wait for 14. ui-conventions rules 8 and 9 and checklist item 3 are rewritten. Built in
`547b223` (1.78.0). Vite's watcher missed a kit edit once; restart it after touching
`packages/ui`.

## [2026-11-03] brief | 13 done: Apricot's wallpapers

Wallpapers live in one module per theme that the desktop and Settings both read; Classic's three
moved over unchanged. Apricot gets the canvas's sunset hills as an inline SVG behind the icons
(sky gradient, sun or moon, clouds, three hills, stars at dusk) that fills any desktop size and
recolours from `--k-wall-*` variables on a mode switch, plus Plain and Soft dots. Checked at
1280×800, 390×844 and 2560×1440; Classic is pixel-identical. Built in `e41d80c` (1.80.0).

## [2026-11-03] brief | 14 done: the theme picker in Settings

Settings → Appearance reads Theme, Mode, Accent, Wallpaper. Each theme card draws a small desktop
in its own theme's values: the token blocks now match `[data-os-theme][data-theme]` on any
element, and Classic's square rule skips an Apricot card. Every group is a labelled radio group
(Tab reaches the chosen option, arrows move, Space/Enter choose), and choosing a card brings back
that theme's own accent and wallpaper at once. Built in `1542261` (1.82.0), with a new test. Filed
`settings-apps-rows-overflow-on-a-phone` (closed by brief 21): the Apps
rows below the section make Settings scroll sideways at 390 px.

## [2026-11-03] brief | 15 done: every app checked in the themes; 08-15 complete

Every built-in app and add-on was opened in Apricot light, Apricot dark and Classic dark. All read
correctly; the apps' own chips, tabs and toggles were the one stray (square inside rounded
windows) and got the control radius (`26afbcb`, 0px in Classic). The Terminal's ANSI palettes
pass on Apricot's surfaces and the tests now check them there (`b91f1ce`). ui-conventions,
routing.md's identity lock and the token comment (`b45a1e9`) now describe the two themes and their
modes. The theme briefs 08-15 are all done, version 1.86.0. Nothing is deployed; the owner deploys
08-15 together, retakes the README images, and re-vendors the kit in imbatranim-office and Hollow
before moving their pins. Six design questions are in brief 15's outcome.

## [2026-11-03] decision | Theme follow-ups grilled; briefs 16-21

The owner answered brief 15's six design questions, one at a time:
- The Code Editor and Diff take a Monaco theme built from the tokens.
- Apricot rounds and insets list rows everywhere, File Manager's included,
  and rounds bordered boxes inside windows; edge-to-edge panels stay square.
- Toasts, tooltips, the tray's popovers and the sign-in card get warm shadows
  in Apricot.
- Today stays a strong marker, and selected chips keep their deep border.
- Every control gets the accent focus ring.

The two calls that change house rules are recorded in
[decisions-themes.md](wiki/decisions-themes.md). Briefs 16-21 hold the work,
21 being the Settings overflow todo. Found while checking: Diff picks its
Monaco theme from the device's `prefers-color-scheme`, not the OS mode; 16
fixes it.

## [2026-11-03] brief | 16 done: the Code Editor and Diff match the theme

Monaco now draws on the window's own surface in every theme and mode, from a theme built out of the
tokens (editor and gutter, text, current line, translucent soft-accent selection, accent cursor,
widgets); syntax colours stay Monaco's. It restyles live on a mode or theme switch. Diff also
stopped following the device's `prefers-color-scheme` and follows the OS mode.

## [2026-11-03] brief | 17 done: rounded, inset list rows in Apricot

The selectable lists pad their sides and round their rows in Apricot, without dividers. That
covers File Manager's list and search results, the playlist, the outline, the palette, Open with
and Git's lists. File Manager's list stayed a `<table>`: in Apricot it separates its borders and
puts the row fill on rounded cells, which keeps its virtualisation and keyboard handling as they
were. Classic is pixel-identical.

## [2026-11-03] brief | 18 done: warm shadows for toasts, tooltips, the tray and sign-in

Toasts, tooltips, the tray's popovers and the sign-in card take `--k-shadow-*` variables: Classic
keeps its exact old shadows, Apricot gets the canvas's warm ones. No literal shadow is left in the
desktop, the add-ons or the kit.

## [2026-11-03] brief | 19 done: rounded boxes inside windows in Apricot

A scripted list of every full-bordered element without a radius (119 strings) was sorted by hand:
boxes, cards, inputs, buttons and progress tracks take the control radius in Apricot; tiny ones
(checkboxes, swatches, key caps, tags) a new sixth token, `rounded-small` (4px, 0 in Classic);
frames already rounded, the rubber band, Paint's canvas and Minesweeper's cells were left. Classic
is pixel-identical.

## [2026-11-03] brief | 20 done: every control has the accent focus ring

A scan of every focusable element found 188 with no focus style. 144 class strings took the house
ring by script; the shared class constants, a bare checkbox and an inline field were done by hand;
native checkboxes, radios, the colour picker and range inputs take an accent outline. Hidden
inputs and Markdown content were left. ui-conventions rule 36 now says no control may fall back to
the browser outline.

## [2026-11-03] brief | 21 done: Settings fits a phone

The Apps grid's single column is `minmax(0, 1fr)`, so its rows shrink and truncate; Settings no
longer scrolls sideways at 390 px (measured: no section overflows). The todo
settings-apps-rows-overflow-on-a-phone is closed. This finishes the theme follow-ups 16-21.

## [2026-11-03] marketplace | Office pinned at aa626c2, static, with the themed kit

imbatranim-office's kit snapshot was synced to this repo's `5a31e37` (its `kit:sync`; `--check`
passes byte for byte), CAD's overlay tooltip now draws in `--font-ui`, and the owner chose to
keep the suite **static**: the OS starts a descriptor's server for every window, which slowed
the first Office window to 2.7-5.0 s and could break all of them, so DWG waits for an on-demand
server (recorded in the office repo's decisions). The Office catalog entry moves from `909c321`
to `aa626c2` (`e074268`), which also brings Sheets' fix for formulas past row 1000 (verified in
the office repo's brief 15 inside this OS's production image with openpyxl); the descriptor
matches the office's template apart from the pin. Installed through the Marketplace from a local
`file://` catalog copy: done in under a minute, Sheets opened in Apricot light with Figtree and
the rounded kit button. The todo office-pin-after-the-row-1000-fix is closed. Correction to
brief 15's outcome: Hollow does not build against the kit (a schema-1, kit-less descriptor and
no `@imbatranim/ui` import in game-engine), so it needs no re-vendor and its pin stays. Nothing is
pushed or deployed; the owner pushes imbatranim-office first.

## [2026-11-03] brief | 22 written: the dev image survives a version bump

The owner asked for it while the dev image rebuilt for the README images. Every commit's version
bump changes `package.json` and `package-lock.json`, which the Dockerfile's `deps` stage copies
before `npm ci`, so each image build reinstalls every dependency and the `dev` stage re-owns all
of `node_modules`; Compose watch also rebuilds the container on every commit. The brief keys the
`npm ci` layer on the dependencies alone, drops the `chown -R` over `node_modules`, and stops
watch from rebuilding for a version-only change.

## [2026-11-03] docs | README images retaken in Apricot light; window corners fixed

The dev image was rebuilt (the version bump busts its `npm ci` layer on every commit; brief 22)
and all five README images retaken from the dev container in Apricot light, following
`docs/images/shots.md`; every frame was checked for personal data. Retaking them found a brief-12
bug: Apricot's rounded, overflow-hidden frame clips hit-testing too, so the 8 px corner resize
handles were reachable only 5-7 px inside the corner. In Apricot the corner handles are now 12 px;
Classic's are unchanged.

## [2026-11-03] merge | The Linux apps layer joins main

The owner merged `claude/linux-apps-layer` into origin's `main` (PR 1, `0cba6ab`: briefs 01-06,
Nix in the image, the Wayland host, Linux windows, the Linux apps pane, lifecycle and sleep), and
local `main`, which carried the theme briefs 08-22, merged it. Conflicts were only the expected
ones: the version (kept 1.106.0, the merge commit bumps it), the two runs of entries in this log
(both kept, the Linux apps run first), `status.md` (both areas kept; 01-06 now read as merged) and
`index.md` (regenerated). Core (635), the kit (39) and the backend (854) tests pass on the merged tree. The layer's UI predates the themes; what it lacks is filed as linux-apps-ui-in-the-themes. Nothing is deployed: the themes and the Linux apps deploy together after
the owner pushes imbatranim-office and this repo.


## [2026-11-03] todo | Briefs 23-36 from the open todos, five todos split out

An estate-wide grill with the owner turned every open todo into a brief or closed it. Here:

- Promoted as written, each todo's acceptance as the spec: 23 the Linux apps pane in the themes
  (the owner: no accent ring on a Linux window's surface, which is the app's own), 24 a wrong stats
  answer leaves the desktop standing, 25 Files' background menu reaches the empty space, 26
  `openApp` moves the keyboard into a raised window (the owner: once inside `openApp`, not per
  caller), 27 the image is the same size after a source build.
- From imbatranim-office's todos: 28 `startIn` on the file dialogs, and 29 a kit app asks for its
  server, decided as on-demand leasing
  ([decisions-marketplace-suites.md](wiki/decisions-marketplace-suites.md)); the office's own briefs
  then use them.
- 30: the full test run caps turbo at half the cores (the owner chose that over per-test timeouts
  and polling); the full run under load is the owner's check.
- The first wave's leftovers split: 31 XWayland, 32 a keyboard layout, 33 HiDPI, 34 window places
  after a reload, 35 localized desktop entries with their actions, 36 lossy video regions. Sound,
  clipboard, the VPS and moving the Nix pin each became a todo that needs a grill first, and the
  window zoom beside Linux windows a todo that waits on the owner's check in Chrome with a GPU.

The seven todos promoted are deleted; links to them in this log are now plain text.

## [2026-11-03] brief | 23 done: the Linux apps pane rounds in Apricot

Settings → Linux apps' two error notices, search results list, log box and installed list take the
control radius, the Unfree badge the small one, and both lists inset and round their rows with
dividers gone in Apricot (`3fb02f4`, 1.109.0). Classic is pixel-identical inside the window. A Linux
window's surface needed no opt-out (brief 20's rings are per class); a comment there, and rule 36,
say why it has none. Walked in the dev container: radii 8/4 px in Apricot and 0 in Classic; foot's
surface focused with no ring while its title bar's Minimize shows one. Run on branch
`claude/tender-franklin-h8lc35`, which carries 23-36 in one PR.

## [2026-11-03] brief | 24 done: a wrong stats answer leaves the desktop standing

The tray reads `/system/stats` through `readTrayStats`, which draws CPU and memory only from finite
numbers and reads the disk percent apart; an HTML body, an empty object or a failed request draws the
tray without them (`7f4c520`, 1.111.0). A host run with `VITE_API_URL` unset then blanked in Sticky
Notes' desktop layer on the same HTML; it now takes only an array, and the desktop drew (icons,
taskbar, a "Couldn't save your settings" toast). Desktop layers have no error boundary; filed as a
todo.

## [2026-11-03] brief | 25 done: Files' background menu reaches the empty space

File Manager's scroll area became a size container and its listing `min-h-[100cqh]`, so in a short
folder the listing, which carries the background menu and click-to-clear, is the pane's height
(`8323063`, 1.113.0). Walked in the dev container: a two-file folder's listing is 384 px, the pane's
height, and a right-click near the pane's bottom opens New Folder, New File and Paste; a click there
clears the selection. A first component test of File Manager covers the menus.

## [2026-11-03] brief | 26 done: `openApp` moves the keyboard into a window it raises

`openApp` calls `focusIntoWindowSoon` when it brings up an already open window, so the palette,
the Notification panel, Start's recent files, the desktop's Change wallpaper and the marketplace's
Open buttons all give it the keyboard (`2162640`, 1.115.0). `openWithKeyboard`, its three wrappers and the
taskbar's hand-made copy are gone; a new window still gets the keyboard once, from its mount. A test
drives the palette, Start's recent files and the Notification panel against an open window; the
desktop menu was walked in the dev container.

## [2026-11-03] brief | 22 done: the dev image survives a version bump

A `manifests` stage blanks the root version in the manifests (`scripts/normalise-manifests.mjs`)
and `deps` runs `npm ci` on its output; the dev stage copies sources with `--chown` and gives the
user only `.turbo`, `apps/backend` and Vite's two caches; `npm run dev` runs `scripts/dev.mjs`, which
keeps version-free copies of the manifests and the Dockerfile for Compose watch (`6f36e2b`, 1.117.0).
A version-only rebuild of the dev image: 4 min 31 s before, 4.3 s after. The dev image starts and
hot-reloads; the prod image builds and reports its version. The watch rules were proved on a
miniature (Compose's bake refused the sandbox's host networking): a bump left the container alone, a
dependency change rebuilt it. Found: `watch` also starts the prod service; a todo.

## [2026-11-03] brief | 27 done: the image is the same size after a source build

The proddeps strip and the ISO payload's now empty each native module's `build/` but for the binary
it loads (`f44b968`, 1.119.0). With better-sqlite3 forced to compile, the production image measured
525.74 MB with the old strip and 508.81 MB with the new one, the same as a prebuilt build, and both
builds leave the same files. node-pty, which always compiles on Linux, loses its makefiles too. Both
images start, create their database and run a Terminal.

## [2026-11-03] brief | 28 done: the file dialogs can start in a folder

`pickOpen` and `pickSave` take `startIn: { root, path }`; the portal carries it and `FilePicker`
resolves it through the same `/files` listing it browses with: the folder, a file's folder, or the
home root for anything the user couldn't walk to (`6fa7771`, 1.121.0; kit 1.1.0, `SHARED_KIT_VERSION`
unchanged). Eleven tests drive the real handle and portal; a Save as in the dev container started
beside a file and saved there. imbatranim-office's "Save as opens where the file is" can now sync the
kit and use it.

## [2026-11-03] brief | 30 done: the full test run uses fewer workers

`npm test` is `turbo test test:e2e --concurrency=50%` (`7dee332`, 1.123.0); getting-started says why and that
the one-run override is calling turbo directly, since turbo refuses the flag twice. On 4 cores, six
packages' tests through `npm test` peaked at 2 tasks at once against 6 without the flag. The full run
under load is the owner's. Built ahead of 29, the larger brief.

## [2026-11-03] brief | 29 done: a kit app asks for its server when it needs one

The kit has `system.server.request()` (optional on the handle, kit 1.2.0): it starts the descriptor's
server and resolves its URLs, or rejects with a sentence the app can show (`98f93cc`, 1.125.0). `KitAppHost`
no longer leases before rendering or throws on a failed lease; each window's claim leases on the first
ask, reuses it, retries after a failure, and releases on close. `NativeAppHost` keeps leasing at open
through the same claim. Six new host tests; every package typechecks and lints. The backend's
marketplace e2e is the owner's run. imbatranim-office's "CAD asks for its server on its first DWG"
can now use it.

## [2026-11-03] brief | 34 done: Linux windows keep their places after a reload

The layout saves a Linux window's place under its session and toplevel id, and the connection opens
the window the session announces again there; restoring still opens no Linux window (`1258820`, 1.127.0). The
gateway now tells the tab whether its socket resumed a session, so a new session under the same id,
whose toplevel ids start over, gets no old place; a resumed one drops what its resync didn't claim.
Six connection tests; walked with foot in the dev container (moved, resized, reloaded, back in
place). Built ahead of 31-33, which need the host's Rust.

## [2026-11-03] brief | 35 done: desktop entries in the user's language, with their actions

The backend parses localized keys and desktop actions and names each Start entry and action in the
first of the browser's languages the file has, matched as the spec matches locales; the desktop sends
`navigator.languages` (`70cd3fa`, 1.130.0). Actions launch through a new route behind the same session check,
from Start's new entry menu and a Linux window's task button. Walked with Firefox and LXTerminal: the
Romanian and Esperanto names show; Firefox's actions are offered and New Window starts it. A second
window from a running Firefox needs a D-Bus session bus the layer doesn't have: a new todo.

## [2026-11-03] brief | 32 done: a keyboard layout for Linux apps

Settings → Linux apps chooses US or Romanian (standard), a new dotfile; the tab sends it on connect
and on change, the backend passes known ids, and the host switches the session's xkb keymap with
smithay, which sends it to every client (`1aa34ea`, 1.132.0). `cargo test` checks both keymaps and the Romanian
letters on their physical keys. Walked with foot: Romanian typed șțăîâȘȚĂÎÂ, then US typed ;'[]\ into
the same running app.

## [2026-11-04] brief | 36 done: video regions go lossy, and text stays sharp

The host's canvas sends a region of at least 240×135 that was redrawn in six of the last eight frames
as JPEG (encoding 3, the pure-Rust `jpeg-encoder`), splits it out of merged damage so text beside it
stays lossless, and sends it lossless once a quarter of a second after it stops (`6b00b3d`, 1.134.0). A window
not playing anything is lossless byte for byte as before. Nineteen host tests; the tab decodes JPEG
like WebP. The Firefox kB/s run was not taken.

## [2026-11-04] resume | The run on claude/tender-franklin-h8lc35 stops at thirteen briefs

Done on the branch (PR 2): 22-30, 32, 34, 35, 36. Not started: 31 (XWayland) and 33 (HiDPI), both
in the Wayland host. Owed to the owner: the full `npm test` (turbo, the backend e2e), the real
`npm run dev` watch check (proved here on a miniature), the Firefox kB/s run for 36, and the three
new todos. Image builds here used a scratchpad copy of the Dockerfile with the sandbox proxy's CA.

## [2026-11-04] todo | Briefs 37-44 from the open todos

A grill with the owner settled all eight open todos. Briefs: 37 production gets its own Compose
profile (the owner's pick over naming the dev service in `scripts/dev.mjs`), 38 a desktop layer that
crashes hides and one notice names the add-on, 39 Linux apps' sound as one mixed stream, 40 a tray
volume and mute over the media player and Linux sound, 41 plain-text copy and paste both ways on the
keys, 42 a D-Bus session bus per session with notifications into the OS (no file-chooser portal), 43
an Updates page styled after Windows Update and macOS (fixes on 26.05, "Upgrade to 26.11" shown
separately, everything moves together, Go back keeps one previous pin), 44 Linux apps on the VPS with
the whole container capped in vps-deploy. The window-zoom check with a GPU Chrome was dropped: the
fade-only rule is final. Three decisions in
[decisions-linux-apps-built.md](wiki/decisions-linux-apps-built.md); the global-mixer rejection in
[real-os-gaps.md](wiki/real-os-gaps.md) is marked reversed. The eight todos are deleted.

## [2026-11-05] brief | 37 done: production gets its own Compose profile

`imbatranimos` is in the `prod` profile, so `npm run dev` (`--profile dev`) starts only the dev
container (`79cb518`, 1.137.0). The start commands stay as written: Compose turns on a named
service's profile, and vps-deploy's stack names `imbatranimos` in every call (build, up, ps, logs),
so it needs no change. `config --services` lists nothing, `dev` or `imbatranimos` per profile; the
README's command started production healthy from the existing image.

## [2026-11-05] brief | 38 done: a desktop layer that crashes leaves the desktop standing

Each add-on's desktop layer mounts in its own error boundary, keyed by app id, with its own Suspense
(`dde5e62`, 1.139.0). A layer that throws draws nothing, one notification says "<name> stopped
working on the desktop.", the crash goes to the system log, and the layer stays hidden until the
desktop mounts again. A jsdom test mounts the desktop with a throwing layer beside a working one; it
fails without the boundary. [os-layering.md](wiki/os-layering.md) has the rule.

## [2026-11-05] marketplace | The Office pin moves to imbatranim-office `1b4394f`

`marketplace/imbatranim-office.json` is that repo's descriptor template at `1b4394f`: a `service`
again, with the DWG server, which only CAD asks for on a window's first DWG (`system.server`, brief
29); CAD opens `.dwg` again. The pinned commit also has Save as opening in the file's folder
(`startIn`, brief 28) and Sheets' save waiting for the first calculation. Walked in the dev container
from a local descriptor before the move. imbatranim-office must be pushed before this repo.

## [2026-11-05] brief | 41 done: copy and paste between Linux apps and the desktop

Plain text both ways, on the keys (`afafa4a`, `31cc78e`, protocol version 4). An app's copy is read
through a pipe on the host's event loop and written to the tab's clipboard; Ctrl+V, Ctrl+Shift+V or
Shift+Insert in a Linux window reads the clipboard first and hands the text over before the key.
The tab skips a paste whose text both sides already agree on, so an app keeps its own richer copy.
The host never called `set_data_device_focus`, so no app was ever offered the selection; it now
follows the keyboard. Walked in the rebuilt dev container with Firefox and a stand-in clipboard
(headless Chrome refuses the real one); the real-clipboard check is the owner's.

## [2026-11-05] dev | The dev container is kept and reused

The owner asked to keep one dev container and reuse it. It was rebuilt on 2026-11-05 with the
Linux apps layer and Firefox is installed in its Nix volume (2.2 GB). Code changes are copied into
it, and a new Wayland host binary is built in the Rust image and copied in, rather than rebuilding
the dev image per brief.

## [2026-11-05] brief | 42 done: a session bus per session, and notifications

Each tab's Linux session starts its own `dbus-daemon` (Alpine's, 0.7 MB, the owner's pick over Nix's
80 MiB closure), recorded with the session's apps so it sleeps and stops with them; apps get its
address (`9a46223`, 1.147.0). The backend answers `org.freedesktop.Notifications` with a D-Bus client
of its own (the owner's pick over an npm library), checked against a real bus with GLib's `gdbus`.
Walked: Firefox's New Window and a link from another process go to the running Firefox, and a web
notification shows in the OS; clearing it tells Firefox. Firefox needs `actions` advertised to use the
server at all; clicks run no action yet (todo `linux-notification-click-runs-its-action`).

## [2026-11-05] brief | 44 done: Linux apps on the VPS, inside a capped container

Measured in a local production image: at rest 67 MiB anon, one Firefox idle 590 MiB, playing a video
619 MiB and about 42% of a laptop core. Proposed for vps-deploy: `mem_limit: 1g`,
`memswap_limit: 1g`, `cpus: 1.0` (in `infrastructure/README.md`). Linux apps and Terminal shells get
`oom_score_adj` 1000 (`2c41b55`); Firefox lowers its own main process back to 0 while it starts, so
the backend raises it again at 5 s and 30 s (`2ecb1cb`). Under the cap a page allocating past it got
Firefox killed, its windows closed and one "Firefox was stopped" notice shown; the backend never
restarted. Setting the cap in vps-deploy is the owner's step.

## [2026-11-05] brief | 31 done: X11 apps open through Xwayland

Each session reserves an X display (lock file and socket, nothing running) and its apps get
`DISPLAY`; the first X client starts Xwayland, which the host manages through smithay on a
per-session event loop, and which stays for the session (16 MB idle) (`e365ca8`, 1.154.0). smithay
binds its own sockets, so the host starts Xwayland through a launcher that adds the reserved one.
Xwayland measured 421 MiB unpacked on its own and 5 MiB beside Firefox, so it isn't in the image:
the Linux apps pane installs it with the first app that speaks X11 and removes it with the last
(decisions-linux-apps-built.md). Walked with xterm: typing, a menu popup, move, maximize, close,
Xwayland restarting after a kill, Firefox still on Wayland. Todo `x11-apps-clipboard-and-cursors`.

## [2026-11-06] research | The OS's own apps as Linux apps? Recommended no

The owner asked whether the OS's apps should become native ones served like Firefox through the
Wayland host. Researched without building anything, in `wiki/research-native-apps-via-wayland.md`.
Server cost per app comes from the repo's measurements: Firefox is 0.5-0.6 GB and up to 41% of a
core while scrolling (host encoding included), and the 1 GiB cap holds one. On the phone, a Linux
window takes physical key codes on a canvas, so Android's on-screen keyboard can't type into it. The suite's 2026-10-21
calls and the 2026-10-23 "a web app's pixels are off-soul" stand against the move. Nix closures at
the pin were summed from `cache.nixos.org` narinfo, a method that reproduces brief 01's Firefox
exactly. LibreOffice is 858-1,023 MiB to download and 2.6-3.3 GiB unpacked (1.9-2.5 GiB more beside
Firefox). QCAD is 169/663 MiB, LibreCAD 333/1,138 and zathura 183/526. Recommendation: no. Native
programs stay optional installs from Settings → Linux apps. The owner is asked to confirm in
`wiki/open-questions.md`, which also asks whether Open with for a Linux app is wanted. No brief was
written.

## [2026-11-06] research | Native apps via Wayland, measured: the no stands, narrowed

The owner asked to test the claims behind the "no" instead of inferring them. Measured on the dev
container with headless Chrome over CDP, a Node proxy that delays each direction 50 or 100 ms as a
phone link, and Chrome's Android emulation. Results are in `wiki/research-native-apps-via-wayland-measured.md`.
Keystroke to frame, median: xterm 20 ms, Writer 20 ms and Firefox's address bar 42 ms locally;
122-141 ms with 50 ms each way; 223-242 ms with 100 ms. Notepad's textarea stays at 9-12 ms
throughout. PSS per app: xterm with Xwayland 20 MiB, LibreOffice Writer 306 MiB (installed from the
pane; `nixpkgs#libreoffice` is the GTK 3 build), Firefox 547 MiB. Scrolling a long page in Firefox
cost Firefox 25%, the host 28% and the backend 10% of a core, at 2.8 MB/s. The tab costs under
45 MiB for either kind. A tap on a Linux window focuses nothing editable, and soft-keyboard text
(insertText, composition, keyCode 229 with no `code`) sends no key. That is a bug in Linux apps
whatever the owner decides, so it is filed as todo `linux-apps-take-the-phones-keyboard`. The
recommendation stands, narrowed: typing and the phone decide it for every Linux app, and the cap
only for big programs. Another session's uncommitted research-remote-ui-rendering page and draft
brief 45 were left out of this commit.

Resume:
- The owner's two-minute check on a real Android phone (the measured page, §3), recorded in the todo.
- Firefox and Writer together under the 1 GiB cap (production image, `compose.cap.yml`), not measured yet.
- A real 4G link: jitter, loss, and whether 2.8 MB/s of scrolling fits or flow control drops frames.
- LibreOffice is still installed in the dev Nix volume (store 3.8 GB). Remove it from Settings →
  Linux apps, then Free space, if it isn't wanted. Writer's first window showed a black band on two
  edges once, not looked into.

## [2026-11-06] research | Remote UI rendering: none worth building; brief 45

The owner's idea: the React desktop renders a description of a Linux app's
UI, sent from the server (maybe through WASM), instead of streamed pixels.
[research-remote-ui-rendering.md](wiki/research-remote-ui-rendering.md):
Wayland only carries finished buffers (the host takes `wl_shm` only), so a
description would have to come from the toolkit (GTK 4 Broadway, still PNG
for text and icons and deprecated in 4.18; Qt WebGL streaming, gone after
Qt 5.15), the accessibility tree (can't draw documents) or the app running
as WASM in the tab (every app ported; ZetaOffice in beta at 53 MB). No
prototype. The owner's goals are cheaper in today's pipeline: the phone
keyboard through text-input-v3 (brief 45, a prototype, which takes in the
todo `linux-apps-take-the-phones-keyboard`), HiDPI through brief 33, and
light/dark plus accent through the Settings portal (not briefed). Written by
a research agent that didn't commit; committed with the index after the
native-apps measurements landed.


## [2026-11-06] decision | Native apps for heavy work only; briefs 45 and 46

The owner answered the open question from the native-apps research: the
OS's own apps and the office suite stay kit apps. "We should have as native
apps only the heavy lifting workloads and keep the simple work on client
side." Recorded in
[decisions-linux-apps.md](wiki/decisions-linux-apps.md#native-only-for-heavy-work-the-oss-own-apps-stay-in-the-tab);
the open question moved to resolved. Asked whether installed Linux apps
should become Open with handlers: yes, brief 46 (imbatranimOS-46), after
the kit apps and never the default unless picked. Brief 45 (the phone's
keyboard into a Linux app): build it, with the recommendation for each of
its other decisions.

## [2026-11-06] decision | Remote UI research closed; brief 47; brief 46 decided

The owner closed the remote-UI research (no prototype) and asked for its
one unbriefed path: brief 47, Linux apps follow the desktop's light or dark
mode and accent through the freedesktop Settings portal, served by the
backend on each session bus beside the notifications server. Brief 46's
five decisions were taken as written.

## [2026-11-06] build | Brief 33 done: Linux windows sharp on HiDPI screens

`26dc24e` (1.161.0), ready for deploy. The tab sends its `devicePixelRatio`
with its viewport; the host makes its ceiling (1 to 4) the output's scale
and tells every surface (`wl_surface.enter`, which nothing sent before, the
preferred buffer scale and the fractional scale). Surfaces are sized in
surface coordinates from their buffer scale or viewport, a window's canvas
is its size times its root's scale, and the protocol (6) keeps every
coordinate in CSS pixels; only frames are in image pixels, and the tab lays
each canvas out at the window's CSS size. X11 apps stay at scale 1. One
short run: scale 2 sent about 1.8 times the bytes of scale 1 (2.4 times per
frame). Asked the owner on the board whether to cap the scale at 2 for
phones. Walked in the dev container at deviceScaleFactor 2.

## [2026-11-06] decision | Linux windows' scale capped at 2

The owner answered brief 33's board question: the output scale stops at 2,
not 4. A phone at a `devicePixelRatio` of about 3 asked for scale 3, nine
times scale 1's pixels in frames and in the apps' buffers; at 2 it is a
little soft, for under half of that, which matters under the VPS's 1 GiB
cap. `031b56b` (1.163.0), `MAX_SCALE` in `pixels.rs`; it ships with brief
33's deploy.

## [2026-11-06] build | Brief 39 done: Linux apps' sound reaches the tab

`4acbf07` (1.165.0), ready for deploy. The Wayland host is each session's
sound server: it speaks PulseAudio's native protocol on
`$XDG_RUNTIME_DIR/imbatranim-sound/<session>` (the `pulseaudio` crate), the
backend gives apps `PULSE_SERVER`, and the host mixes their streams to 48 kHz
stereo and sends 20 ms Opus packets (libopus linked in), message kind 3,
protocol 7. PulseAudio and PipeWire were measured at about 256 MiB each in
the image and not taken; the host binary grew 0.64 MB, the runtime image
nothing, the build stage needs cmake. Silence sends nothing, the cover
screen stops the clock. The tab decodes with WebCodecs behind a gain and an
adaptive jitter buffer, after the first press or key; Linux sound holds the
idle cover off. Walked headless with a Web Audio beep page and a 360p video
in Firefox: 50 packets a second without breaks beside 10 Mbit/s of frames,
sound about 40 ms ahead of the picture before device latency.


## [2026-11-06] todo | Briefs 48 and 49 from the Linux apps todos

The owner promoted both open Linux apps todos: brief 48, X11 apps share the
clipboard (plain text, through brief 41's path) and show their own cursors
(the cursor surface sent as a small image with its hotspot, only when it
changes; GTK 3 apps that draw their own cursors gain it too); brief 49, a
click on a Linux app's notification runs its `default` action
(`ActionInvoked`, then `NotificationClosed` reason 2), with no extra action
buttons.

## [2026-11-06] build | Brief 40 done: a tray volume for every sound

`d3da0e7` (1.168.0), ready for deploy. A speaker in the tray opens a 0-100
slider and a mute over all of the OS's sound, saved as a dotfile
(`imbatranimos:sound`). The kit grows a read-only `system.sound` with a
`sound-changed` event, optional on the handle, so it goes to 1.3.0. The
media player plays at its own volume times the tray's and no longer reads
the element back; Linux apps' sound follows it in the tab's gain. Sandboxed
URL apps and the Files preview pane are not covered.

## [2026-11-06] build | Brief 43 built: an Updates page for Linux apps

`da8ae12` (1.170.0), ready for test. Settings → Updates, its own section
after Linux apps, asks `channels.nixos.org` for the newest snapshot of the
release and for the next release, downloads each find's package list
(raw: releases.nixos.org sends it brotli-encoded, which `fetch` would
inflate to 380 MB) and lists the installed apps whose versions change.
Update or Upgrade writes the user flake registry on the /nix volume and
rebuilds every app and Xwayland; Go back rolls the profiles back to the
previous pin's generation. Two pins are kept; an image whose pin is at least
as new wins at boot. Check was walked against the real channel (13627,
firefox 159.0 → 159.0.1); the agent's auto mode refused the live Update on
the dev volume, so Update, Go back and a second move are the owner's walk.
The decision is in
[decisions-linux-apps-built.md](wiki/decisions-linux-apps-built.md).

## [2026-11-06] research | Which apps leave the image for imbatranim-apps

The owner asked to rename imbatranim-office to imbatranim-apps, make it the
repo for every installable app, list the apps that should move there so the
image starts smaller and cleaner, allow three kinds of app (client only, a
WASM module, suites like Office), and check whether older apps such as the
PDF viewer should go. New pages:
[research-imbatranim-apps.md](wiki/research-imbatranim-apps.md) and
[research-imbatranim-apps-layout.md](wiki/research-imbatranim-apps-layout.md).
Measured: `imbatranimos:1.0` is 324 MB, and the desktop build with all 25
built-in apps is 16.8 MB of it, 13.9 MB of that Monaco; what could leave is
about 14.5 MB. The gains that hold are a Start menu of seven apps instead of
25, about 29,000 source and 8,000 test lines out of this repo, and apps
released on their own. Proposed:
- a base of Settings, Files, Terminal, Notepad, System Monitor, Logs and the
  Browser;
- nine client-only apps in a first wave;
- eight apps blocked on the kit contract (`background`, `widgets`,
  `commandSources`), their own data in the OS's database, or OS-side modules
  that do system work (git, the outbound proxy, archives);
- Markdown Editor folded into Notepad.

PDF Viewer and norPDF already became Office's PDF (2026-10-21, removed
2026-10-28). WASM engines would come from npm packages, behind a
`'wasm-unsafe-eval'` CSP change and a revisit of the office repo's
no-WebAssembly rule. Office's build is anchored at its repo root, so how a
group installs is unproven. Briefs 50 (the rename) and 51 (Games as the
first group, measuring the layout) were written; the owner's ten calls are
the open question. Found on the way: `apps/backend/src/modules/notes/` holds
only a DTO nothing imports.

## [2026-11-06] done | Wave 1: the phone's keyboard, Open with for Linux apps, mode and accent

Briefs 45, 46 and 47 are built on `main`, one commit each, and moved to
`briefs/done/` with outcome notes. 45 (`30a16e7`, 1.175.0, ready for test):
the Wayland host speaks text-input-v3 itself and the tab keeps a hidden input,
so Android's keyboard can type into a Linux app (touch only, focus "on-tap"
by default, protocol 8); the real-phone checks are the owner's. 47
(`6113d57`, 1.176.0, ready for deploy): the backend serves the Settings portal
on each session bus, so libadwaita apps and Firefox follow the mode and
accent, live. 46 (`209747d`, 1.177.0, ready for deploy): launchers carry the
file types they open and launch takes a home-jailed file, so Files' Open with
offers LibreOffice for an `.odt`; it also adds Alpine's `shared-mime-info` to
the image (owner's choice on 2026-11-06, over installing it into the profile
or a manual step), as LibreOffice's Nix install has no `share/mime/globs2`.
The verify gate found that brief 40 had exported `useSystemSound` from the kit
without adding it to the marketplace kit map, so core's `tsc` failed; fixed in
`8b371ae` (1.174.0), committed before the wave.

Review of 46's path jail and 45's text-input validation: one important
finding, fixed: a lone UTF-16 surrogate in a commit or preedit passed the
backend and made the host's JSON parser refuse it, stopping the whole
session; the backend now rejects it. Also fixed: `argv[0]` from a field code
gives null, and the host's text-input arithmetic saturates. Accepted: root
`notes` is jailed to the home (fails closed); `FILES_ROOT=/` refuses
everything (fails closed); a text edit's delete lengths are not snapped to
UTF-8 boundaries (the client warns; the host is safe). Walk (headless
Chrome, dev container) passed for all three; Firefox's address bar reports
purpose `normal` and GNOME Text Editor sends no `multiline` hint, app
behaviour. Wiki: status.md (the Linux layer's first paragraph moved to
[status-linux-apps-layer.md](wiki/status-linux-apps-layer.md) to stay under
the cap), the research pages' rows and
[decisions-linux-apps-input-files-look.md](wiki/decisions-linux-apps-input-files-look.md).

## [2026-11-06] briefs | The apps leave the image: briefs 52-62

The owner approved the research's defaults ("looks good, write the
briefs"): "It's fine if we don't see a high decrease in size, at least some
of them are uninstallable and the desktop feels more clean." They also asked
for briefs, or a grill, on the blocked apps. Filed:
- **52-55, which need nothing from the apps repo:** Notepad takes over
  Markdown Editor (and the leftover notes DTO goes); the desktop CSP allows
  WASM; catalog apps can bring background services, widgets, desktop layers
  and command sources (kit 1.4.0); Start shows a folder per group.
- **56-62, the moves:** Calculator, Paint and Snipping Tool, then Image
  Viewer and Media Player into Accessories; Code Editor and Diff into
  Developer, starting with Monaco's build under the 1 GiB cap; Clock and
  Calendar, then Todo, Sticky Notes and Bookmarks, into Accessories; Git GUI
  and REST API Client into Developer; Archive Manager into Accessories.
- **In imbatranim-office:** briefs 04 (CAD reads DWG in the tab, and the
  suite may lose its server) and 05 (PDF's JPEG2000 and JBIG2 decoders).

The steps every move shares are a checklist in
[research-imbatranim-apps-layout.md](wiki/research-imbatranim-apps-layout.md#4-moving-one-app-the-checklist).
Facts found while writing:
- `openApp` on a missing id only warns, so Files' Compare, Extract and
  Compress need hiding when their apps aren't installed;
- text falls back to the Code Editor (`TEXT_FALLBACK_APP`), which becomes
  Notepad;
- Sticky Notes uses `desktopLayer`, a fourth hook the catalog lacks;
- the office server converts DWG and nothing else.

The two calls with no default (wave 2's data, wave 3's modules) got Claude's
default, that the backend modules stay in the OS and only the apps move. It
is the open question, and briefs 59-62 ask for it first. "Group" joins
glossary-marketplace. Briefs 50 and 51 now say approved.

## [2026-11-06] backlog | The imbatranim-apps briefs become todos

The owner, on briefs 50-62: "write the open questions, we'll grill about
them when starting to work on them. Keep them in backlog". brief-board puts
only todos in Backlog, and a brief in `todo/` is To Do, where a brief run
would build it on the drafted defaults without the grill. So each brief
became a todo in `todos/` (status open, tag `imbatranim-apps`):
- its open questions come first, each with a proposed answer;
- the draft brief follows, its links pointing at the other todos instead of
  numbers.

New questions came out of the rewrite:
- the sign-in cost per hook app;
- a Start folder for the base apps;
- an Install button in the chooser;
- what happens if Monaco can't build under the cap;
- alarms while Accessories is uninstalled;
- Archive Manager staying in the base.

The briefs moved to `briefs/superseded/` with a note naming their todo, so
numbers 50-62 stay unused. The open questions are listed by todo in
[open-questions.md](wiki/open-questions.md); the research's §7 is now the
backlog table. Board tickets were never created for 50-62. The todos become
Backlog tickets at the next sync the owner asks for. imbatranim-office did
the same with its 04 and 05.

## [2026-11-06] grill | The imbatranim-apps backlog, grilled

The owner asked to be grilled on the backlog the same day. One question at
a time:
- **Data:** installable apps keep their data as real files in a folder of
  their own, `~/.local/share/imbatranim/<app-id>/`, like AppData. It is kept
  on uninstall unless "Also remove its data" is ticked, and alarms stop with
  their app.
- **The OS keeps the minimum; apps add on top** (owner's words): `archive`,
  `git` and `http-proxy` stay as OS services. Files opens archives like
  folders, so Archive Manager is dropped.
- **The base serves a normal user** ("browsing, media, etc, small coding"):
  the Code Editor, Image Viewer, Media Player, Calculator, Clock, Calendar,
  Paint, Snipping Tool and Sticky Notes stay built in. Installable: Games,
  Git GUI and REST API Client (Developer), Todo and Bookmarks (Accessories),
  Office.
- **Start** ("we are not stuck with win7 style"): search, pinned apps and an
  A-Z list, with no folders. This is recorded in decisions-themes.md as a
  revisit of the Windows 7 way of finding things, for Start only.
- **Smaller calls:** Notepad takes all five of Markdown Editor's pieces; hook
  apps load after the desktop is interactive; the chooser links to the
  Marketplace instead of an Install button; if Monaco can't build under the
  cap it stays built in, which is now moot.
- **WASM** is still worth allowing, for PDF's decoders. CAD's DWG stays on
  the server, so imbatranim-office dropped its DWG todo.

Todos:
- dropped: the moves of Calculator, Paint and Snipping Tool; Image Viewer
  and Media Player; Code Editor and Diff; Clock and Calendar;
- replaced: the Archive Manager move became
  `files-handles-archives-and-archive-manager-goes`, and the Start todo became
  `start-gets-search-pins-and-an-a-to-z-list`;
- narrowed: the hooks todo to background services and command sources;
- new: `apps-get-a-data-folder-of-their-own`,
  `todo-and-bookmarks-install-as-accessories` and
  `the-chooser-links-to-the-marketplace`.

Decisions went into decisions-marketplace-suites.md (a data folder per app;
the OS keeps the minimum; the base for a normal user) and decisions-themes.md
(Start). What is left in each todo is engineering calls with proposed
answers.

## [2026-11-06] grill | The imbatranim-apps todos' last questions, and Unix and Windows practice

The owner asked to finish the grill so the todos can become briefs. The
engineering calls took their proposals, with these changes:
- Extract asks where;
- WASM threads go on now (COOP/COEP);
- no Linux tag in Start.

Three larger calls came out of it:
- **Apps run as their own identity, with Unix modes** (rwx, owner, group,
  others), enforced by the OS, since the container has one Linux user.
- **URL apps run natively once trusted.** This revisits 2026-10-07. Verified
  apps come from a `verified.json` in imbatranim-apps pinned per OS release;
  the rest need trust each commit, and the sandbox is retired later.
- **Installable apps see other files only by grant** (an OS-made open or a
  pick), after the research.

The owner then asked for Unix and Windows practice:
[research-unix-and-windows-conventions.md](wiki/research-unix-and-windows-conventions.md)
(XDG, AppData, Unix modes and private groups, Android's user per app,
scoped storage, SmartScreen, Gatekeeper, Flathub, apt, TERM then KILL).
From it:
- data folders split by kind under `imbatranim/<app-id>/`, with caches
  disposable;
- a private group per app plus its install group, umask-077 defaults and a
  setgid shared folder;
- a warning that names the publisher, with trust behind More info, and
  Verified or Trusted-by-you badges;
- End that asks first, then forces.

The calls are in the new
[decisions-app-identity-and-trust.md](wiki/decisions-app-identity-and-trust.md),
with a pointer from decisions-marketplace.md's 2026-10-07 section.
glossary-marketplace gains verified app, trusted app, app identity and
instance, and the URL app definition is revised. New todos:
`apps-run-as-their-own-identity`, `url-apps-install-natively-once-trusted`
and `installable-apps-get-files-by-grant`. Every question in the fourteen
todos is answered.

## [2026-11-06] briefs | Briefs 63-76: the imbatranim-apps plan, promoted

The owner confirmed the last three proposals, on file grants, and asked
for every todo to be promoted. Fourteen briefs, in run order:
- **63-64:** the rename, then Games, which settles the group layout;
- **65-67:** Notepad takes over Markdown Editor; Files handles archives;
  WASM with threads;
- **68-70:** app identity and Unix modes; data folders by kind; file grants;
- **71-73:** background and command hooks; Start's search, pins and A-Z
  list; the chooser's Marketplace link;
- **74:** URL apps run natively, verified or trusted;
- **75-76:** Todo and Bookmarks as Accessories; Git GUI and the REST API
  Client as Developer.

imbatranim-office's PDF todo became its brief 06. Each todo is marked
promoted, and the brief carries the full spec with the answers. Two follow-up
todos are written by the briefs that need them: 68 adds the System Monitor
processes view, and 74 retires the sandboxed frame path. Board tickets
imbatranimOS-63 to 76 and imbatranim-office-06 were created in To Do.


## [2026-11-06] done | Brief 48 done: X11 apps share the clipboard and show their cursors

Built on `main` in `7378699` (1.185.0), moved to `briefs/done/` with an outcome
note, ready for deploy. X11 CLIPBOARD text copies both ways with the session's
selection (PRIMARY stays in X), and the `cursor` message carries a PNG with its
hotspot (protocol 9), so xterm's I-beam and GTK 3's own cursors show in the tab.
Review fixed a paste writer that could block forever (a 5 s deadline) and
added a Latin-1 transcode for `STRING`. A walk found stale and empty pastes
whose root cause was the host not waiting for X to confirm it owned CLIPBOARD
(smithay only queues the request); a round trip fixed it. A paste over 64 KiB
into xterm still stalls, because smithay's INCR watches top-level windows only;
the owner accepted it and the fix is the todo
`x11-pastes-over-64-kib-reach-child-windows`.


## [2026-11-06] done | Brief 49 done: a click on a Linux app's notification runs its action; main-session run closed

Built on `main` in `f8ec1e5` (1.188.0), moved to `briefs/done/` with an
outcome note, ready for deploy. A notification carries a `source` and a small
activation registry; a click on one with a `default` action sends
`ActionInvoked(default)` then `NotificationClosed(2)` and raises the app's
window when exactly one matches. Kit notifications are unchanged, with no
action buttons. The build agent blocked on the shared notification store; the
controller ruled for the `source` field plus registry and resumed it. The
review found nothing above minor and a walk in Firefox passed. The toast's ×
still doesn't signal the app (closing is removal from the panel, as since
brief 42). This closes the main-session run: briefs 45-49 built from the main
session with subagents on 2026-11-06.

## [2026-11-06] rename | Brief 63: imbatranim-office becomes imbatranim-apps

The Apps repo's words, folder and corpus were renamed; this repo's glossary
entry, decisions-office-suite page and two code comments follow. The descriptor
keeps its id and file name, and its `source.repo` still names the old URL: `git
ls-remote` on the new name did not answer, so the GitHub rename is the owner's
first step. brief-board gets the project at the next sync.

## [2026-11-06] done | Briefs 67, 68, 72, 73 done: WebAssembly, app identity, Start, the chooser link

Built from the main session with subagents and committed on 2026-11-06: 67 as
`932d92e` (WASM on, COOP/COEP on the desktop, `require-corp` on every frame),
68 as `2522407` (a token per app, owner and mode per file), 72 as `d6ae13d`
plus `baf3f5e` (Start with search, pins and an A-Z list; the fix came from
walk 1), 73 as `2f5a039` (Open With links to the Marketplace row). Walk 1
passed 11 of 11. The owner chose a stricter default for built-in apps' files
while 68 was in review; brief 70 flips it with the grant flows. A todo notes
that the Marketplace's header filter does not drop COOP, COEP or CORP.
Deploy and 67's phone checks are the owner's.

## [2026-11-06] done | Briefs 64, 65, 66 done: Games group, Notepad takes Markdown, Files opens archives

Built from the main session and committed on 2026-11-06: 64 as imbatranim-apps
`647580f` plus OS `6a6a8d9`, 65 as `e8016ed` plus the fix `f743f0c` (a retired
app's Start pin moves to its replacement), 66 as `712538b`. Games settled the
group layout as one root workspace; the recipe is in
[imbatranim-apps-group-recipe.md](wiki/imbatranim-apps-group-recipe.md). Walk
2a (Games install in 8.5 s and 125 MB, Office PDFs from imbatranim-apps
`8a42180`, the WASM fixture) and walk 2b (65, 66) passed. Office's pin moved to
`8a42180` in `a80c295`. Accepted gaps in 66: a lone `.gz`, `.xz` or `.bz2`
fails, and a refused zip-slip archive leaves an empty folder; both are todos
or noted in the outcome. Owner: push imbatranim-apps first, then this repo,
then deploy.

## [2026-11-06] resume | imbatranim-apps run paused at the owner's wrap-up

Built from the main session with subagents and committed (not pushed): 63,
64 (with imbatranim-apps `647580f`), 65, 66, 67, 68, 69 (`f31da1c`), 71
(`93bf282`, kit 1.5.0), 72, 73, and Office pinned to imbatranim-apps
`8a42180`. In Ready for deploy: 63-68, 72, 73. In progress:
- **69** (data folders): committed and tested; its walk was stopped before
  it finished. A review left a fix round: uninstall must revoke every
  token of the row's apps (`AppTokens.revokeApp`, never called on uninstall)
  and refuse registering a token for a catalog app that isn't installed,
  with one lock per app folder, so an open window can't recreate removed
  data; refuse data names over about 200 bytes with 400; fsync the staged
  file and folder before the rename and clean stale `.part` files.
- **70** (files by grant, built-ins scoped too: the owner's stricter
  default): half built and **stashed**, not committed —
  `git stash list` shows "brief 70 WIP (file grants, …)". It had done the
  grant store, the mode default flip in `modes.ts`, file-access checks in
  the files, archive, backup and git modules, and was on the trash and
  recent controllers. Resume with `git stash pop`, then the core side
  (intents, pickers, each built-in's grant path), the REST client's 403
  notice and "migrated" marker (a review finding handed to 70), tests and a
  walk.
- **71** (background services and command sources): committed and tested;
  its walk (the hooks fixture) didn't run.
Next after 70: 74, then 75 and 76 (the group recipe is in
`wiki/imbatranim-apps-group-recipe.md`). Owner steps: rename the GitHub
repo imbatranim-office to imbatranim-apps; push imbatranim-apps first,
then this repo, then deploy.

## [2026-11-06] maintenance | Two of brief 69's review fixes landed after the pause

`f1abb2c`: a data file name over 200 bytes is a 400, not a 500 (the staged
sibling is 54 bytes longer). `3e357e8`: a data file is
synced before the rename and its folder after it. Still open from that
review: uninstall revoking every token of the row's apps, refusing a token
for a catalog app that isn't installed, and one lock per app folder; and
cleaning stale `.part` files.


## [2026-11-06] maintenance | Stale `.part` files are cleaned

`9069d08`: listing a data folder removes a staged `.part` copy older than an
hour (a write that died between staging and the rename) and still hides
the fresh ones. Still open from brief 69's review: uninstall revoking every
token of the row's apps, refusing a token for a catalog app that isn't
installed, and one lock per app folder. They touch the app-identity files
held in brief 70's stash, so they wait for it.

## [2026-11-06] maintenance | An app's server can't override the desktop's headers

`94306ee`: the proxy to a native app's server (`GET
/api/marketplace/apps/:id/server/*`) answers on the desktop's origin, and it
now drops every header the desktop's own policy sets (isolation, framing,
nosniff, referrer), plus `Clear-Site-Data` (it would wipe the session and
storage), `Service-Worker-Allowed` and HSTS. Raised by brief 71's walk agent.

## [2026-11-06] build | Brief 70, first half: installed apps get files by grant

`98958a2`, popped from the stash on `760ef6c`. The backend keeps a grant
table (`file_grants`, ledger 14) per running copy (window id + app id), and
the files, git, recents and grants routes check the caller: the user
reaches everything, an app what its modes allow and what its copy was
given. Trash, archives and backups are the user's alone; an app records and
sees only its own recent files. Core gives as the user: `openApp` grants the
file it opens to the window it opens it in, and the three pickers grant the
pick before the app hears it. A copy's calls wait on its pending grants
(`apps/core/src/system/fileGrants.ts`), so an app that reads its file with
`intents.consume()` as it mounts finds the grant made.

**Held back:** the stricter default for built-ins (`rwx--x--x`,
`rw-------` in `modes.ts`). The stash had flipped it, but core grants
nothing to a built-in for its own flows yet, so it waits for the second
half. Left for that half: each built-in's grant path (the Code Editor's
folder, Git GUI's repo, Media Player's playlist, Paint, Notepad, the
DiffTool's two files, drag and drop from Files), the REST API Client's
attach through `pickOpen`, the flip, and the Office walk. Tests: backend
1090 unit, 93 e2e (files, grants, identity, marketplace); core 864.

`708c042` (same brief): the REST API Client's body file and a form field's
file come from `pickOpen` (a "Choose…" button beside the chosen path),
which gives the window the file. A pick outside home is refused with a
notice, since the send reads from home. A saved request keeps its path; a
new window holds no grant for it, so after the flip a send of an old saved
request asks for the file again (the 403 names the path). The brief 69
review's "migrated marker" for the old `~/.config/rest-client` doc is moot
after the flip: the app can't read that place at all, so nothing stale
comes back. What it needs then is a notice that the old doc is there.

## [2026-11-08] maintenance | Brief 69's last review fixes: an uninstall ends its apps' identities

`ee04778` (1.220.0). Uninstall now revokes every app of the row's identity
token and file grants, not only the URL sandbox's tokens. The token route
refuses a catalog app that no installed descriptor holds, which would
otherwise read as a built-in and get `system`. Data writes and removals take
their turn per app folder, the key an uninstall's removal uses, and refuse
an app that is gone; `InstalledApps` marks a row's apps as leaving for the
whole uninstall. `recordedBuild` moved to `marketplace/recorded-build.ts`,
since the data service asking app identity had closed a module cycle through
the marketplace service. Three e2e specs had been starting tokens for
catalog apps they never installed (`hollow`, `solo`); they install them, or
use a built-in, now. Backend 1092 unit and the 88 identity, data, grants and
marketplace e2e tests pass; the PTY e2e fails here with or without the change
(no PTY in this container). Brief 69 still owes its walk. New todo:
`uninstalled-url-apps-read-as-built-ins`.

## [2026-11-09] build | Brief 70: the self-grant gap is closed

`26a4f85` (1.222.0). An app's `system.intents.openApp` used to have core
grant the payload's file as the user, so an app could give itself any path
by opening itself with it. Now the open carries the requesting copy's
client: core grants, and records the recent, with the app's token. The
backend hands on what the app holds, plus one of the app's own recent files
to a window of its own (a file, never a folder), so an app reopens its
recents in a new window and another app can't use them. Recording one of
its own recents again needs no hold on the file; one app opening another
records no recent for it. Core's launchers, Start, Files and the pickers
grant as the user, as before. Found on the way: an app opening its own
single-instance window would have had its grant call wait on itself (a
copy's calls wait on the grants pending for it), so a grant's call is now
sent before it joins the pending set.

Left for the second half: a notification action's payload is the app's
own, yet `ToastHost` opens it as the user, so a `{ root, openPath }` action
the owner clicks gives the app that file. Recents recorded under a retired
built-in's id (`docs`, `sheets`, ...) aren't the suite app's own on the
backend, so the suite app can't reopen those in a new window. Tests: core
`tsc -b` and 261 vitest (system, intents, marketplace); backend typecheck,
150 unit (files, app-identity) and the 42 file-grants, app-identity and
files e2e tests. The brief's second half (built-ins' grant paths, the
`modes.ts` flip, the Diff and Git GUI payloads, the REST client notice)
still waits on the owner.

## [2026-11-09] build | Brief 70, second half: built-ins reach only what they are given

Owner call (decision 6, `5290f24`): an OS-made open or a pick also gives
read on the opened file's folder to apps that declare `readsOpenedFolder`
(Media Player, Image Viewer, Notepad). Taken literally: the folder's listing
and the files directly in it, not subfolders.

- `b9bd180` (1.225.0): the `listing` grant (ledger 15), `withFolder` on
  `POST /files/grants` (the user's alone), core asks for it on launcher opens
  and picks for declaring apps. Notepad's image attach confirms its place in
  the Save dialog, since a new file isn't covered by read.
- `60c8b81` (1.226.0): `system.fs.reopenRecent`; git recent repos carry the
  app that remembered them (ledger 16), and `GET /git/recents` no longer
  shows every app the whole list; Git GUI is Browse only; `openApp` gives
  each file of a comparison; find in files asks for a folder; Notepad's new
  file and the Snipping Tool's save use the Save dialog; the REST client
  re-asks for a saved request's file on a 403 and offers to bring in
  `~/.config/rest-client/collections.json`.
- `aab1698` (1.227.0): a notification action's file is opened as the app's,
  so it gives nothing; the protocol's `openApp` and action docs say so.
- `8b10be0` (1.228.0): the flip, `rwx--x--x` and `rw-------` with no mode row.
  A `read` grant kind: an app hands on a file it may only read as read only
  (a link from a Notepad document to the file beside it). Ledger 15 was
  widened for it after `b9bd180`; no live database had run it.
- `27a52fa` (1.230.0): the new Save dialogs (Snipping Tool, Notepad's attach
  and new note) open in the folder; a `startIn` naming a file not there yet
  opened at home.

Checks: backend typecheck, 1098 unit before the read kind and 171 after it
(db, app-identity, files), and the file-grants, app-identity, files,
app-data and marketplace e2e specs (105); core `tsc -b` and 452 vitest
(system, shared); Notepad 152, REST client 140, Code Editor 26, Git GUI 31,
Snipping Tool 20 vitest, with each add-on's typecheck. Skipped: the PTY e2e,
full cross-workspace suites, the browser and Office walk (a walk agent does
it in the dev container). Open items are in the brief's Progress.

## [2026-11-09] build | Brief 74: apps from a URL build from source once verified or trusted

imbatranim-apps `e3b01e0` (`verified.json`, empty, with a shape test).
imbatranimOS `6ccf623` (1.232.0): `marketplace/verified.json`, the copy at
that commit, `npm run verified:sync` (`--check` fails on drift) and the
backend's reader, which `loadCatalog` skips. `5b9c005` (1.233.0):
`imbatranim.json` version 2 is a catalog descriptor without `id`, `source`
and `runtime`, parsed by the catalog's schema; the check clones and measures
as before, and the install builds the checked clone with the catalog's
installer under the derived `x-` id (several apps: `<derived>-<id>`). A
commit the verified list names installs with no warning and updates as the
list moves; any other needs `trust` on the install (403 without), kept in the
row's `source` JSON with who trusted it and when. Settings shows the
SmartScreen-style warning and a Verified or Trusted by you badge. Version 1
still installs sandboxed. `029fa13` (1.234.0): the server WebSocket asks
about the app only after the session check.

Native URL apps widen the todo `uninstalled-url-apps-read-as-built-ins`
(an `x-` id no row holds gets `system`); its fix is in `installed-apps.ts`,
outside the brief, and is named in the outcome. New todo:
`retire-the-sandboxed-url-app-path`. Checks: backend typecheck, 427 units
(marketplace, app-identity, db) and 97 e2e (marketplace*, app-identity,
file-grants); core `tsc -b` and 364 vitest; the sync script's 6 and the Apps
repo's 4. Skipped: full suites, the PTY e2e and the walk, whose steps are in
the outcome. Ready for deploy; which apps `verified.json` lists is the
owner's question on the board.

## [2026-11-09] fix | Brief 70's walk: a read-only hold no longer reopens read-write

The walk of brief 70 at `89cb66a` found two failures, fixed here.
- `ff8f4fa` (1.236.0), security: a Notepad link to the file beside its
  document opened it read-write. Core records an app-made open as the app's
  recent, which needs only read; the hand-on's own-recent path then skipped
  the checks and gave a `file` grant. A recent now carries `writable`
  (ledger 17; the user's and older rows are writable), and a hand-on gives
  read and write only if the app holds both, else its own recent as it was
  recorded, else read only.
- `e6aac95` (1.238.0): the Snipping Tool's capture stage (z-index 100000)
  hid the Save dialog; it steps aside while the dialog is up. A restored
  Code Editor tab that can't be opened no longer leaves the error banner.
  Notepad stops probing the `notes` root and reading a new file not yet on
  disk.
- `760e671` (1.237.0): an app from a URL that isn't installed gets no
  identity (`InstalledApps.isGone`), since its `x-` id would read as a
  built-in's. The todo `uninstalled-url-apps-read-as-built-ins` is closed
  and removed.

Checks: backend typecheck and 284 unit (db, files, app-identity, git), the
file-grants, app-identity, files, app-data and marketplace e2e specs (119);
Snipping Tool 22, Code Editor 26 and Notepad 152 vitest with typechecks.
Skipped: the PTY e2e, full suites, the browser walk (a re-walk is next).

## [2026-11-09] fix | Brief 74's review: a lost install race, and the Verified badge

The read-only review of brief 74 found no high or medium issues; its two low
ones are fixed in `8ee203f` (1.240.0), with the README in `321f17d`.

- A native install from a URL is queued before its check is taken. When
  another install of the same app started first, the 409 used to leave the
  check taken and its clone (up to 512 MB) on disk with nothing to remove
  it; now the check still holds it, and Cancel or expiry deletes it. A
  prebuilt install also refuses while a native one of the app builds.
- The badge follows the verified list the OS carries, not the stored record:
  the listing's `trust.verified` says whether the list names the installed
  commit now. Settings says Verified, Trusted by you, or No longer verified
  (installed as verified, dropped by a later release; it gets Check for
  update). A reinstall of such an app still rebuilds its installed commit.
- An e2e checks that a server's upgrade without a session gets 401 before
  the app is looked at.

Not done: `measureBeforeCheckout` on a verified app's update through the
install route (a reviewed commit; the catalog's builds don't measure
either). Checks: backend typecheck, 356 marketplace units, 69 marketplace
e2e; core `tsc -b`, eslint, 163 vitest (settings, registry).

## [2026-11-09] build | Brief 75: Todo and Bookmarks install as Accessories

Todo and Bookmarks left the image as the Accessories group of
imbatranim-apps (`a8c87f7`, `1a04603`, `ebc2be6`); the OS pins `ebc2be6`
(`98e41ff` 1.243.0, `30a97f6` 1.244.0). Ready for deploy; the walk is owed.

- Their data moves once, at the first start after the release, from the
  `todos` and `bookmarks` tables into JSON files in each app's data folder,
  written as the app (`AppDataService.place`) whether or not it is
  installed: Todo one file per list plus `unfiled.json`, Bookmarks one
  `bookmarks.json`. Then the tables are dropped; a failed write keeps them
  and says so in Logs. Both backend modules are deleted.
- In the apps, the modules' rules became pure functions under a small store
  the window and the hooks share, writing each file with the version it
  read and reapplying a change to another tab's save. react-query isn't lent
  to kit apps, so the store replaces it.
- Todo exports `Background` (due toasts, still claimed through the
  schedule), Bookmarks `commandSources`; a command source now gets the app's
  own folders as `ctx.data` (kit 1.6.0), since it has no window.
- Capabilities from the calls: Todo `notify`, `schedule` (no `http` left);
  Bookmarks `fs`, `http`, `intents`, `notify`.
- Board question: should a restore of an older backup run the move at once
  rather than at the next start?

## [2026-11-09] done | Briefs 70 and 69 done: apps reach only the files they are given

The re-walk of brief 70 at `f01a886` passed its five steps; two more
fixes followed.
- `3e43553` (1.247.0): migration 17 now starts every older recent as read
  only (the table doesn't say who recorded a row; reopening one from Files
  or Start makes it writable again). Running the step again fixes a
  database that ran the old backfill: a dev database at 17 needs
  `PRAGMA user_version = 16` and a restart.
- `5315e23` (1.248.0): the Code Editor records each window's tabs under its
  own id and hands one set to each window after a reload; every file it
  opens is one of its recents, so a handed-off file comes back too.
- `e73e355` (1.249.0): a not-given refusal shows the backend's sentence,
  which names the path (`describeFileFailure`); Notepad's window closes
  after handing a too-large file to the Code Editor.

Brief 70 moved to done/ (board: Ready for deploy). Brief 69 moved too, on
the coverage of brief 70's walk (its own walk never finished; uninstall
with and without the box, two tabs, backups and the bridge weren't
walked). Brief 71 stays in todo/: its hooks fixture was never walked, and
brief 75 uses its hooks but its tests don't walk them. Checks: backend
typecheck, db and files unit (118), file-grants and files e2e (30); core
`tsc -b`; Code Editor 28, Notepad 152 and `fileFailureText` 9 vitest with
typechecks.

## [2026-11-09] fix | Brief 75's review: a move the app took over, and the store's races

The read-only review of brief 75 found nothing high. Fixed in
`232c0eb` (a failing drop never stops the backend), `1b744e4` (1.251.0) and
`95c5238` (1.252.0, the catalog pins imbatranim-apps `a5f3d0e`, after
`59761f1`, the kit snapshot at `1b744e4`).

- **The stuck move.** Tables that outlive a move (a crash before the drop,
  a restored database) next to a file the app has written since used to
  fail every start, and recreate files the owner had deleted. The move now
  compares every planned file first; if one differs, the app has taken over:
  it writes nothing, renames the tables to `<table>_premove_<yyyymmdd>`
  (kept, never read) and logs `app-data.move.set-aside` once. Other failures
  (over 5 MB, a full disk, a refusal) still keep the rows for the next start.
- **A lost mode row.** `place` adopts a file of its own earlier write that a
  crash left without its `file_modes` row, when the bytes match, instead of
  a 403 at every start.
- **The versioned remove** (kit 1.7.0): `system.data.remove(path, { expected })`
  and `DELETE …/file?expected=` refuse with a 409 when the file changed, so
  the Accessories store's removal can't take another tab's save with it.
- In the apps: a task renumbered on read is written back at once; a file
  that isn't JSON is named; Bookmarks' palette source reads its file once
  per five seconds.

Tests added: `place` (an uninstalled app, the same bytes, other bytes, the
lost row), the set-aside, the 5 MB limit keeping the rows, the versioned
remove (unit, e2e, core). Checks: backend typecheck, app-data jest (54), the
app-data e2e (8), catalog jest, core appData and registry vitest; apps
`tsc -b`, eslint, vitest across apps, packages and the groups (one PDF test
timed out under load and passed alone), `kit:sync --check`. Still open: an
uninstall that removes the data while the tables remain (only after a crash
between the move's writes and its drop) would see the move write them again.

## [2026-11-09] build | Brief 76: Git GUI and the REST API Client install as Developer

Git GUI and the REST API Client left the image as the Developer group of
imbatranim-apps (`8a1e811`, the data store moved to `packages/shared`;
`4ef5f5a`, the group); the OS pins `4ef5f5a` (`8231ee8`, 1.254.0). Ready
for deploy; the walk is owed. Brief moved to done/.

- **Decision 2 revisited (owner, 2026-11-09).** Moving Git GUI's recent
  repositories into an app-writable file would have broken reopening them:
  since brief 70 the grants hand-on gives a new window a folder back only
  if it is in the `git` module's table. The owner chose the OS recents as
  that record: `recent_files` gained a `kind` (ledger 18), an app records a
  folder only while it may list and write in it, and the hand-on gives
  back a folder among the app's own recents. Git GUI's list is
  `recents.json` in its state folder. Accepted cost: the repositories show
  in Start's Recent and the palette as Git's and share the 50 recents.
  Written as decision 4 in the brief and on
  [decisions-marketplace-suites.md](wiki/decisions-marketplace-suites.md).
- **The move:** at the first start, Git GUI's rows are written as the app
  into `recents.json` (kind `state`) and become its OS recents (folders,
  with their times) in the transaction that drops `git_recent_repos`. The
  `git` module's `recents` routes and its database use are gone; git itself
  and `http-proxy` stay as OS services.
- Start and the palette open a folder recent in its app, which opens the
  repository from its open intent; the picker's Recent tab leaves folders
  out; the palette leaves out any recent whose app is gone or off, as Start
  does. Forget, and a click on a recent the OS refuses or that is gone,
  take it off Git GUI's list and the OS recents.
- Capabilities from the calls: both `fs`, `http`, `intents`, `notify` (Git
  GUI gained `fs`).

Checks: backend typecheck, 638 jest, 123 e2e; core `tsc -b` and 385 vitest;
apps `tsc -b`, eslint, prettier, 303 vitest, the groups build test,
`kit:sync --check`, `build:os` (Git 60 kB, REST Client 80 kB). Skipped:
full suites, the PTY e2e, the browser walk (steps in the outcome note).

## [2026-11-09] done | Brief 71 done: installed apps bring background services and palette sources

Built on 2026-11-06 (`93bf282`, 1.206.0, kit 1.5.0), it waited on its walk.
walk-71 ran today in the dev container at `64283c7` with the kit-hooks
fixture at `cdc057e`: install, a background service with no window open,
its palette entries, one run per tab, the fail command contained (one
toast, the desktop fine), a declared but missing export refused by name,
disable and re-enable, uninstall and reinstall all passed. Not walked: the
sign-in measurement with and without a hook app; Office was seen unchanged
only in passing. Observed: the refusal toast for the fixture's missing
export shows once per desktop load and again on reinstall.

Board: Ready for deploy. Brief moved to done/. The owner's decisions 1-5
now have a page of their own,
[decisions-kit-app-hooks.md](wiki/decisions-kit-app-hooks.md), since the
marketplace decisions page is at its size limit.

## [2026-11-09] fix | Brief 76's review: folder recents keep their own cap, the move takes only folders

A read-only review of brief 76 found no way for an app to give itself more
than it held. Fixed in `d55e129` (1.257.0):
- **Folder recents aren't pushed out by files.** Each app keeps ten folder
  recents (Git GUI's `recents.json` keeps ten too), apart from the fifty
  recent files: they neither count toward that cap nor are pruned by it.
  This replaces the outcome note's known limit about the shared 50-entry
  prune. Clear recent files still clears them, as the owner accepted.
- **The move** skips a repository that is gone or is no folder now, and
  moves the newest ten.
- Tests: the separate cap, the move's skip and cap, a folder an app may
  list but not write refused on record, and the hand-on refusing a file
  recent where a folder is now and a folder recent where a file is now.

Already as asked: Git GUI drops a list entry only when its repository's
calls answer 403 or 404, never on a network failure or a 5xx
(`reopenRecent` itself never rejects). Not done, waiting on the owner:
deleting an app's OS recents on uninstall. Brief 76's walk and the moving
checklist's step 2 say recents come back after a reinstall, so a plain
uninstall can't drop them; dropping them only with "Also remove its data"
would fit decision 3.

Checks: backend typecheck, eslint on changed files, jest (app-data, files,
app-identity, marketplace, db, git: 696), e2e (file-grants, app-data,
files, marketplace*, app-identity, app: 124).

## [2026-11-09] decision | Brief 76: an app's recents go only with its data

Owner, 2026-11-09, answering the review's last item: uninstalling with
"Also remove its data" also deletes the app's OS recents, files and
folders; a plain uninstall keeps them, as it keeps the data. Built in
`ef8f0e9` (1.259.0): `RecentService.removeApps`, called by the marketplace's
uninstall after the app's folders go. Recorded beside decision 3 on
[decisions-app-identity-and-trust.md](wiki/decisions-app-identity-and-trust.md).
Tests: the marketplace e2e's uninstall keeps one app's recents and drops
the other's, a hand-on after the removal is refused (file-grants e2e), and
a unit for `removeApps`. Checks: backend typecheck, eslint on changed
files, 572 jest (files, marketplace, app-data, app-identity), 124 e2e
(file-grants, marketplace*, app-data, app-identity, files).

## [2026-11-09] grill | The run's open questions, four new briefs

The owner settled the questions left by briefs 74 and 75 and the calls made
without them. `verified.json` ships empty until a version 2 URL app exists;
a commit dropped from it leaves installed apps as built ("No longer
verified", no trust prompt). Code Editor's find in files keeps asking for a
folder. Four briefs: [77](briefs/done/77-a-restore-runs-the-data-moves.md), a
restore runs the data moves at once;
[78](briefs/done/78-a-snip-goes-to-the-clipboard.md), a snip goes to the
clipboard like the Windows 10 tool, Save picks the place;
[79](briefs/done/79-notepad-adds-attachments-beside-a-note.md), Notepad adds
attachments under `assets/` without a dialog, create only (decision in
[decisions-app-identity-and-trust.md](wiki/decisions-app-identity-and-trust.md),
`d9a22db`); [80](briefs/done/80-set-aside-data-asks-the-owner.md), set-aside
tables get a sign-in notice to download them as a zip of the apps' JSON or
clean them out.

## [2026-11-09] maintenance | Closed todo: the Marketplace proxy drops cross-origin headers

`marketplace-drops-cross-origin-headers` was already done by `94306ee`
(2026-11-06): the app-server proxy's `DROPPED_RESPONSE_HEADERS` lists
`Cross-Origin-Opener-Policy`, `-Embedder-Policy` and `-Resource-Policy`, so a
service app's server can't weaken the desktop's isolation. Found in the
backlog grill; the todo is removed.

## [2026-11-09] grill | Backlog promoted: briefs 81-83

In the backlog grill the owner promoted every open todo that doesn't wait on
hardware. [81](briefs/done/81-files-extracts-better.md) joins two Files
todos: a lone `.gz`/`.xz`/`.bz2` unpacks next to itself without the suffix,
and "Extract to…" opens in the archive's folder (`pickDirectory` gets a start
folder). [82](briefs/done/82-the-sandboxed-url-app-path-goes.md) retires the
version 1 sandboxed URL path now; a leftover install shows as no longer
supported, and Hollow's unused version 1 file in game-engine goes.
[83](briefs/done/83-x11-pastes-over-64-kib-reach-child-windows.md) patches
smithay so pastes over 64 KiB reach xterm's child window; it runs last and
gets a dev-container walk. The four todos are marked promoted.

## [2026-11-09] build | Brief 77: a restore runs the data moves

[77](briefs/done/77-a-restore-runs-the-data-moves.md) built in `6968428`. A
backup restore runs the Todo, Bookmarks and Git recents moves right after the
swap and the database install, so a pre-move backup shows its lists at once
and a later edit can't make the next start set the restored tables aside. A
rollback runs none. Ready for deploy.

## [2026-11-09] build | Brief 78: a snip goes to the clipboard

[78](briefs/done/78-a-snip-goes-to-the-clipboard.md) built in `73fc08d`. A
finished capture is written to the clipboard as a PNG at once and a toast says
so; a refused write toasts the reason and the editor stays. Delayed and
full-screen captures have no user action, so Firefox and Safari refuse them,
which is expected. Ready for deploy; the owner walks it on HTTPS.

## [2026-11-09] fix | Brief 77's review: queued runs, required service, guarded call

A read-only review of [77](briefs/done/77-a-restore-runs-the-data-moves.md)
led to `e6469f7`. `BackupService` takes `DataMovesService` as a required
parameter (the `@Optional()` went, the specs pass a stub), so a broken module
import fails at startup. The call in `apply()` is wrapped: a failure logs a
warning and never turns a swapped restore into an error. `DataMovesService.run()`
queues calls on a promise chain, so two restores, or one during the start's
run, can't interleave. New tests: overlapping runs, a restore that sets the
tables aside because the app already holds a file, and a throwing move. The
brief stays in done/, the ticket at Ready for deploy.

## [2026-11-09] fix | Brief 78's review: clipboard copy hardened

Review fixes to [78](briefs/done/78-a-snip-goes-to-the-clipboard.md) in `25c6704`:
`copyPng` always attaches a catch to the PNG promise, so a failed raster is
never an unhandled rejection; the refusal text covers focus as well as a
missing click, and an encode failure says so; the region overlay calls
`onSelect` from the pointerup handler, not inside a state updater, so the
write rides the click. New tests: the write is issued before the raster
resolves, and a rejected raster gives a result. The ticket stays Ready for
deploy.

## [2026-11-09] build | Brief 79: Notepad adds attachments beside a note

[79](briefs/done/79-notepad-adds-attachments-beside-a-note.md) built in
`a8cad71`. An OS-made open (or pick) gives an app declaring
`attachesUnderAssets` (Notepad only) an `assets` grant on `assets/` beside the
file: make it, list it, read and add files there, never write over, rename or
remove one (owner decision 4 added list and read the same day). Ledger step
19 widens `file_grants.kind`. A taken name answers 409 and a new file is
placed with a hard link, so one that appeared meanwhile is never replaced.
A pasted image goes into `assets/` as `shot.png`, `shot-2.png` with no
dialog; without the grant, the Save dialog as before. The preview's images
were never grant-checked (a bare URL is the user's). Ready for deploy.

## [2026-11-09] build | Brief 80: set-aside data asks the owner

[80](briefs/done/80-set-aside-data-asks-the-owner.md) built in `7e79924`.
Three calls settled before the build replace the `.zip`: a `.tar.gz` named
`imbatranim-old-data-<yyyy-mm-dd>.tar.gz`, one ISO-dated folder per set
(`2026-11-09/`, `2026-11-09.1/`), and a download counts as the pick, with
Settings → Storage keeping "Clean out older data" while any is left.
User-only `/api/system/old-data` lists, downloads (packed with `tar`,
written as the user through `FilesService.uploadFile`) and drops the
`_premove_` tables; the moves' readers take table names, so the archive
reuses them, and the moves spec passes unchanged. The pick is a file in the
home's `.imbatranim/`, not a ledger step. The desktop asks at sign-in.
Ready for deploy.


## [2026-11-09] fix | Brief 79's review: add only, never move in

A read-only review of [79](briefs/done/79-notepad-adds-attachments-beside-a-note.md)
led to `a8b2dcd`. The medium: a move into `assets/` asked only delete on the
source and create on the destination and carried the source's owner, so
Notepad could move a folder from its own data area in and own it. Now
nothing moves into a folder an app may only add to; a copy brings one file,
placed exclusively and left the user's, never a folder; no plain file named
`assets`, no folder inside it, no missing folders above it. After the hard
link the landing folder must still be the one checked, or the file is taken
back out; a file system without hard links gets an exclusive copy. The grant
isn't given on another app's folder or `assets/`, and an unknown grant kind
gives nothing. There is no chmod route over HTTP; the unit tests cover it.
The brief stays in done/, the ticket at Ready for deploy.

## [2026-11-09] build | Brief 81: Files extracts better

[81](briefs/done/81-files-extracts-better.md) built in `95b331d`; the kit
sync in imbatranim-apps is `6538699` (kit 1.8.0). A plain `.gz`, `.xz` or
`.bz2` is read by its first bytes; with a tar inside it is a tarball, else
one file unpacks beside it without the suffix, numbered `notes (2).txt` on a
clash, the original kept. zlib for gzip, busybox `xzcat`/`bzcat` on stdin
for the others (both applets checked in the dev image), bytes counted against
the size cap and the child killed and reaped past it; the output is
hard-linked in, never over anything. `pickDirectory` takes `startIn`, and
Files' Extract to… starts in the archive's folder. Ready for deploy; push
imbatranim-apps first.

## [2026-11-09] done | Brief 82: the sandboxed URL app path is gone

[Brief 82](briefs/done/82-the-sandboxed-url-app-path-goes.md) is built, ready for deploy
(`a857f57`, 1.281.0; game-engine `2de99ac6`). A version 1 `imbatranim.json` is refused at the
check ("This app uses the old format, which this OS no longer installs."). The prebuilt check and
install, the sandbox tokens and their five routes, the sandbox's headers, the frame runtime, the
sandboxed host, its bridge and the keyboard guard are deleted. A leftover sandboxed row lists as
"No longer supported" in Settings → Marketplace with Uninstall only; it never opens. game-engine
drops Hollow's prebuilt `os-app/` copy, the only version 1 manifest in the owner's repos. Pages:
[decisions-app-identity-and-trust.md](wiki/decisions-app-identity-and-trust.md),
[decisions-marketplace.md](wiki/decisions-marketplace.md),
[glossary-marketplace.md](wiki/glossary-marketplace.md), [os-layering.md](wiki/os-layering.md),
[status.md](wiki/status.md); the todo `retire-the-sandboxed-url-app-path` points at the brief.

## [2026-11-09] build | Brief 83: X11 pastes over 64 KiB reach child windows

[83](briefs/done/83-x11-pastes-over-64-kib-reach-child-windows.md) built in
`eb95780` (1.283.0); it stays in todo/ until the dev-container walk. smithay
master still never watches the requestor window for the property deletes that
pace an INCR transfer, so the fix is vendored: smithay 0.7.0 under
`apps/wayland-host/vendor/smithay`, carried by `[patch.crates-io]`, with one
function that adds `PropertyChange` to the window manager's own mask on the
requestor before the `INCR` property goes out. The Dockerfile copies
`vendor/`. `cargo test` passes; the upstream report is in the brief's
Progress note for the owner to file. A test against a real X server waits
for the walk.

## [2026-11-09] fix | Review leftovers for briefs 80, 81 and 82

The low findings queued by the reviews, fixed in three code commits.

**80** (`8040587`): a move's tables set aside under different numbers on one
day now pair into one set when each table appears once that day; when a table
appears twice the sets stay apart (nothing to guess between) and the archive
carries a `README.txt` saying a folder may hold only some of that move's
tables. The set-aside archive keeps Git GUI repositories whose folder is gone
(the move's folder filter is skipped on that path). Tests: split set paired,
partial note, missing-folder repo kept, staging removed when the upload fails,
download and clean-out queued. Skipped: a tar-failure staging test (the tool
can't be made to fail from the test without a seam; the same `finally` covers
it).

**81** (`f12ece2`): lone-file decompression runs at most two at a time; a
day-old `.extract-*.part` in the target folder is swept at the start of an
unpack there; a long-name clash answers 400; the post-link re-check stats by a
descriptor held open; a failed unpack removes the folder it made; `statFile`
requires a regular file; a tar inside `.gz`/`..gz` with no name left is
refused ("rename it first"); the size cap check is `>`. Each has a test.

**82** (`fce8989`): the review's mechanism was inverted. `installGroupOf` did
not skip retired sandboxed rows, so a token for a retired id was issued (201),
not refused; it now skips them and the token route answers 403 (test added).
The v2-over-leftover test found a real bug: the install answer listed nothing
while a leftover sandboxed row existed (500, though the build went on); the
queued job is now listed over such a row. That a v2 install replaces the row
is noted in the app identity decisions page. Skipped: the audit-filter spec,
which already covers the query string being stripped.

## [2026-11-09] done | Brief 83: X11 pastes over 64 KiB reach child windows

[Brief 83](briefs/done/83-x11-pastes-over-64-kib-reach-child-windows.md) closed
after its dev-container walk: 160-byte, 70,000-byte and 200,000-byte pastes
reached xterm whole with the vendored smithay patch (`eb95780`), and Firefox
still pastes. The 64 KiB limit lines in [status.md](wiki/status.md) and
[decisions-linux-apps-input-files-look.md](wiki/decisions-linux-apps-input-files-look.md)
now say it's fixed. The walk found that stock xterm's Shift+Insert pastes
PRIMARY, which the host doesn't bridge: new todo
[xterm-shift-insert-pastes-the-clipboard](todos/xterm-shift-insert-pastes-the-clipboard.md).
Owner step: file the upstream report in the brief's Progress section.

## [2026-11-09] grill | Brief 84 promoted: Linux apps share the PRIMARY selection

The grill on the last open todo, `xterm-shift-insert-pastes-the-clipboard`,
wrote [84](briefs/done/84-linux-apps-share-the-primary-selection.md). The owner
settled the one question of feel: a highlight in a Linux app stays among the
session's Linux apps and never replaces the desktop clipboard (as on GNOME and
KDE, and like the built-in Terminal). The rest are controller calls by
convention: bridge PRIMARY rather than give xterm a resource; one PRIMARY per
session for X11 and Wayland apps; text the tab hands over for a paste fills
PRIMARY too (TigerVNC's `SetPrimary`); middle click reads no clipboard. This
revisits brief 48's "PRIMARY stays in X"; the revisit is on
[decisions-linux-apps-input-files-look.md](wiki/decisions-linux-apps-input-files-look.md).
The todo is marked promoted; imbatranimOS has no open todos.

## [2026-11-09] done | Brief 84: Linux apps share the PRIMARY selection

[Brief 84](briefs/done/84-linux-apps-share-the-primary-selection.md) built in
`5a9211c` (1.291.0) and walked in the dev container. The Wayland host offers
the primary selection protocol and its window manager bridges X11's `PRIMARY`,
so the session's X11 and Wayland apps share one: a highlight in xterm pastes
with a middle click in Firefox (on Wayland) and the other way. Text the tab
hands over for a paste fills `PRIMARY` as well as `CLIPBOARD`, so stock
xterm's Shift+Insert pastes a desktop copy, 70 KB included. `PRIMARY` is
never read for the tab: highlights in xterm wrote nothing to the desktop
clipboard, and middle clicks read none. The tab's code didn't change.
[decisions-linux-apps-input-files-look.md](wiki/decisions-linux-apps-input-files-look.md)
and [status.md](wiki/status.md) carry the built line. Owner steps: push, then
deploy.

## [2026-11-10] grill | Briefs 85-88 promoted: the estate's Base UI, harness and redesign calls

Four briefs for the owner's calls of 2026-11-09 and 2026-11-10, written from a
read of the code and measurements on a scratch copy of the TypeScript
workspaces. [85](briefs/done/85-base-ui-to-1-9-0.md) bumps Base UI to 1.9.0,
exact (the lockfile resolves 1.6.0 today);
[86](briefs/done/86-the-house-style-harness.md) adds the house-style harness
(Prettier at 120 touches every web file, a NestJS carve-out, the typed rules,
`check` and `check:fast`, `.claude/rules/`, a root `CLAUDE.md`);
[87](briefs/done/87-base-ui-by-the-conventions.md) audits the UI against the
skill's rules and reconciles them with [wiki/ui-conventions.md](wiki/ui-conventions.md)
(rule 42 is stale, rule 7 beats a `dark:` variant, rule 40 yields for form
dialogs), moves the 13 px root onto `body` with `--spacing` set so nothing
moves, and adds the System mode to the light and dark choice;
[88](briefs/done/88-a-redesign-with-hallmark-on-the-estate-board.md) is the
redesign, on the estate board, inside the locked skeleton and "best UX, not
Win7". No Tailwind brief (core is on Tailwind v4 already) and no server brief
(the backend is NestJS, not Fastify).

## [2026-11-10] done | Brief 85: Base UI to 1.9.0, pinned exactly

[Brief 85](briefs/done/85-base-ui-to-1-9-0.md) built in `dcdb648` (1.293.0).
`@base-ui/react` is pinned at 1.9.0 in `packages/ui` and `apps/core`, one copy
in the lockfile (utils 0.5.0), no source change; typecheck, lint and the ui
and core tests pass. Not run: the build, `docker build`, the screenshots and
the hand walk of the seven screens. Owner steps: push, then deploy.

## [2026-11-11] done | Brief 86: the house style and the quality harness

[Brief 86](briefs/done/86-the-house-style-harness.md) built in local commits (1.294.0 to 1.304.0): the vendored
`house-style` 1.1.0 and its pins (`5699a9a`), the Prettier config (`6e90f1f`), the reformat (`645d06d`, 866 files) and its
blame-ignore entry, one web tsconfig base with `noImplicitOverride`, the root ESLint config and its fixes, the gate
(`check`, `check:fast`, knip, dependency-cruiser, `check-base-ui` warn-only), no-console, the root `CLAUDE.md` and the
area rules. The NestJS backend is a carve-out. Measured on adoption: 93 `!` in source fixed, 34 promise findings, 37 type
imports, one enum; knip accepts 6 dead core files and 160 unused exports; 57 import cycles warn. Owner steps:
`git config blame.ignoreRevsFile .git-blame-ignore-revs`, push, then the deploy.

## [2026-11-12] done | Brief 87: Base UI by the conventions

[Brief 87](briefs/done/87-base-ui-by-the-conventions.md) built in eight local commits (1.307.0 to 1.314.0): the z scale and a conforming `Dialog`, `ConfirmDialog` on `AlertDialog`, the kit `Popover` (core imports no Base UI), choice sets on `RadioGroup`, `ToggleGroup`, `Toggle` and `Tabs`, `Slider` and the kit `Select`, the 13 px on `body` with `--spacing` and a named type scale, the Light / Dark / System choice, and `check-base-ui` strict with its exceptions on record. Before and after screenshots show no change beyond the System radio, the confirm's focus and 1 to 2 px in Open with. The decisions-themes page has a revisit note (System offered, light still the default). Owner steps: push, deploy the server phase, then `kit:sync` in imbatranim-apps.


## [2026-11-13] todo | Brief 89: video in a Linux window goes as a video stream

Filed from the owner's grill on the self-hosted tools research in vps-deploy
(the RustDesk idea): measure H.264 and VP8 against today's JPEG path under
the production cap, and ship a WebCodecs-decoded stream for video regions
only if it halves the bytes at no more CPU. Board ticket imbatranimOS-89,
To Do. Not committed.

## [2026-11-13] approved | Brief 88: the redesign direction "Start, opened wide"

The owner approved the redesign direction "Start, opened wide" on the estate
redesign board, with every question on the board standing as proposed: Start
becomes a two-pane menu at desktop widths and a full-screen sheet on a phone
(the locked Start reopened for its size and arrangement only), the kit apps
inherit the new values now and the kit's source changes at their next
`kit:sync`, and direction B is built rather than the runner-up, "Apricot,
settled". Brief 88's build starts from this approval.

## [2026-11-13] done | Brief 88: the redesign, "Start, opened wide"

[Brief 88](briefs/done/88-a-redesign-with-hallmark-on-the-estate-board.md)
built in local commits 1.317.0 to 1.332.0: the approved token set and Solway
as Apricot's display face, then sign-in, the desktop icons, Start (two panes
at 704 px, a sheet on a phone) and the phone taskbar, the window frame
(phone windows maximized, the catalog's kit apps filled below 1280), the
undrawn shell layers, Settings, and the kit (a bottom sheet, sentence-case
labels, low floating bodies). Playwright 1.63.0 runs the Floor checks against
the dev container; `npm run check` passes. decisions-themes.md carries three
revisit notes; ui-conventions.md and ui-desktop-layer.md follow what shipped.
The todo `the-kit-checkbox-border-is-faint-in-classic-dark` is closed by the
kit commit (the Checkbox draws its box in outline, 3:1 in all four looks) and
removed. Owner steps: the server phase of the `imbatranim-os` deploy, then
`kit:sync` in imbatranim-apps.

## [2026-11-19] done | Brief 89: video in a Linux window goes as VP8

[Brief 89](briefs/done/89-video-in-a-linux-window-goes-as-a-video-stream.md)
built 2026-11-17 (`8cfc82d`, `dc44f38`, pushed by the owner): a playing
video's region goes as VP8 for a tab that decodes it, 46% of JPEG's bytes a
second for 75% of its host CPU under one CPU, measured in
[research-video-in-linux-windows.md](wiki/research-video-in-linux-windows.md).
A fix round after review, 2026-11-19, 1.340.0 to 1.343.0 (local): the tab's
decoder config names the host's colour space (BT.601 matrix, limited range;
Chrome had guessed BT.709, and VP8's bars now land within 3 of lossless), a
tab whose decoder fails three times in ten seconds reconnects without codecs
and gets JPEG, and the connect URL has tests. Deviations: no 1 GiB memory cap
in the measurement, H.264 measured offline only, the backend's wayland module
and the Dockerfile changed for the codec list and libvpx. New todo
`archive-extract-reports-zero-bytes-under-load` (closed by brief 93).
Owner steps: `node cli.ts imbatranim-os server`, then Android Chrome on the
box.

## [2026-11-19] incident | Brief 93: an archive extract counted 0 bytes on a busy server

[Brief 93](briefs/done/93-an-archive-extract-counts-its-bytes-every-time.md),
ready for deploy. Symptom: under parallel test load, a lone `.xz` or `.bz2`
extract answered `totalBytes: 0` (seen 2026-11-17 and 2026-11-19); the file
it placed was empty too, so it was the service, not the test. Cause: the
service awaited closing the archive's descriptor between starting `xzcat` or
`bzcat` and reading its stdout, and Node drains an unread child stdout to
nowhere once the child exits; a small file's decompressor finished first.
The format peek shared it (a `.xz` holding a tar could read as a lone file).
Fix `2e3b4bf` (1.348.0, local): the output has a reader before anything is
awaited. The loop, kept as `archive.busy-server.spec.ts`: it holds libuv's
thread pool from each spawn until that child closes, red 20 of 20 on the old
service and green 20 of 20 after, reading the file's bytes; slow-decompressor
wrappers had given 900 of 900. The todo
`archive-extract-reports-zero-bytes-under-load` is deleted. Owner step:
`node cli.ts imbatranim-os server`.

## [2026-11-19] done | Brief 90: Image Viewer groups a folder's photos by date

Built in three parts: the logic (`9740ad8`, 1.346.0), the view (`4f46428`, 1.347.0) and the walk with two fixes (`abd3549`, 1.350.0). A By date toggle in the toolbar shows the folder's photos as a grid in local-day groups, newest first, with counts; dates come from Exif (Range reads on the existing file route, 64 KB at most a photo, six at a time) or the modified time. Opened from the grid, next and previous follow date order; from Files, name order. The dev-container walk (40 generated images) gave groups of 13, 2, 10, 8 and 7, 38 one-request reads, six at once at most. The walk found a toolbar that overflowed at 390 wide (it wraps now) and lost keyboard focus after a grid open (restored). Thumbnails are the full files; a thumbnail endpoint is a later todo. The todo `image-viewer-groups-photos-by-date` is deleted. Ready for deploy; owner step: `node cli.ts imbatranim-os server`.

## [2026-11-19] done | Brief 92: the shell's apricot styles win over a kit app's stylesheet

`52cfed5` (1.353.0, local). The `apricot:` variant takes `:root` in front of its `:where()`, so a kit utility for the same property, loaded later, no longer undoes an Apricot style (about 38 places in `apps/core/src`). A test compiles the variant and checks the rank; the walk in the dev container (Docs open, light and dark, 1280 and 390) showed no shell part change. The todo `a-kit-apps-stylesheet-can-undo-the-shells-apricot-styles` is deleted. Owner step: `node cli.ts imbatranim-os server`.

## [2026-11-19] done | Brief 91: kit controls show their focus, hold still under reduced motion, and read in Classic dark

`ee97a50` (1.355.0): the ghost Button, a bare Input (no Field) and ScrollArea's viewport ring on keyboard focus, the viewport through a ring layer drawn after it; Select, Checkbox and Input transition colours under `motion-safe:` only, and `packages/ui/src/motion.test.ts` holds the kit to it; a file failure or refusal names the file with a colon, not an em dash. `8ed881a` (1.356.0): the File Manager's refresh and search spinners hold still under reduced motion, in the accent and named. `4ad9a33` (1.357.0): the owner's call, Classic's four accents lifted in dark only, hue kept (crimson `#e06474`, cobalt `#588ae7`, emerald `#14a154`, signal `#e96036`), Classic's ink `#16161a` on them; `contrast.test.ts` has no Classic dark carve-out, and the backend's portal mirror follows. `c9f2735` (1.358.0): kit menu rows are 44 px under 600 px, 22.5 px at 1280. `ba86f86` (1.359.0): the Snipping Tool's size badge takes `--accent-on`. Walked in the dev container: Settings, the File Manager and the REST Client at 1280 in Classic dark and Apricot light, every Tab stop ringed; menus at 390 in both looks with 44 px rows. The todo `kit-controls-miss-a-ring-or-move-under-reduced-motion` is deleted. Ready for deploy; owner step: `node cli.ts imbatranim-os server`.

## [2026-11-19] done | Brief 95: the Image Viewer says when a folder can't be read

`18c3168` (1.363.0): a failed folder listing is its own state; the By date grid says "Couldn't read this folder" with Retry instead of "No images in this folder". The todo `image-viewer-grid-says-no-images-when-the-folder-cannot-be-read` is deleted.


## [2026-11-19] done | Brief 94: an invalid kit field shows an error mark

`57781e5` (1.366.0): the kit `Input` shows a circle-alert mark while `aria-invalid`, so an error no longer differs from focus by colour alone. The ui-conventions rule 10 says it. imbatranim-apps syncs the kit to `57781e5`.

## [2026-11-19] done | Brief 96: the rest of the shell holds still and fits a phone

Part 1 `61eaf7e` (1.368.0): every spinner in core and the add-ons is motion-safe, `motion.test.ts` holds them to it. Part 2 `09d9a72` and `2622989` (1.370.0, 1.371.0): kit menu popups scroll inside the space left and stay open while they scroll, menu rows take `closeOnClick`, the taskbar's workspace buttons are 44 by 44 px under 600 px, the `Input` error cue follows `aria-invalid` and a Field's `data-invalid`. `SHARED_KIT_VERSION` stays 1 (the build bumped it to 2; the controller reverted that in `215c91b`, an added optional prop is compatible); imbatranim-apps syncs the kit to `215c91b`. Walked at 390 by 640 in both looks.

## [2026-11-19] fix | Brief 96 follow-up: the shared kit stays at version 1

Brief 96 bumped `SHARED_KIT_VERSION` to 2 because the controller's brief said a new public prop bumps it. `sharedKit.ts` says otherwise: only an incompatible change bumps it, and the desktop refuses every kit app built against another version, so the bump would have stopped every installed kit app until imbatranim-apps rebuilt. `closeOnClick` is optional and defaults to the old behaviour, so the kit stays at 1. `.claude/rules/web.md` now says the same as `sharedKit.ts`. Brief 96's outcome note still says 2; this entry corrects it.

## [2026-11-19] done | Brief 97: a vertical scroll area never grows wider than its column

`a2e7636` (1.376.0): the kit `ScrollArea` gives its content `min-w-0!` when `orientation` is vertical (the default), so Base UI's inline `min-width: fit-content` no longer lets a list grow to its widest row; `horizontal` and `both` keep it. No public prop changed, the shared kit stays at 1. imbatranim-apps brief 19 syncs to `a2e7636`.

## [2026-11-20] research | What Ghostty can teach the OS

[research-ghostty.md](wiki/research-ghostty.md), read only (Ghostty 1.4.0 and its source at `d69f9ed`, ghostty-web at `835eb27`); nothing installed or measured, Docker was down. Adopt: safe pastes (right-click and middle-click paste skip xterm's bracketing, nothing strips ESC), title and finished-command toasts from OSC 133/7 emitted by an ash `$ENV` script, an OSC 8 link handler. A pty that outlives a reload for 30 s with a headless xterm replaying the screen would revisit the 2026-08-06 reattach deferral, so it is the owner's call. Measure first: the WebGL renderer, batching PTY output only when it floods, encoding off the Wayland host's event loop. Borrow: a host debug overlay. Fuzzing the host is low value (its inbound side is serde JSON from our backend). Logs' follow mode polls while minimized. Taskbar progress (OSC 9;4) waits on the owner's taste. ghostty-web is watched, not adopted. No briefs or todos filed; the owner picks.

## [2026-11-20] decision | The Terminal survives a reload, and its shell becomes bash

[decisions-terminal.md](wiki/decisions-terminal.md), on the owner's word ("pick the best way, you can revert old decisions"). Revisits 2026-08-06's "tmux reattach = future": a Terminal's shell outlives a close the tab didn't mean for 30 s and comes back with its screen, in the backend that already owns the ptys (VS Code's persistent terminals are the precedent). Revisits 2026-11-03's background-jobs call, which rejected bash: bash becomes the Terminal's shell, so closing a window hangs up its jobs the usual Unix way while `nohup`, `disown` and `setsid` survive; a reload no longer hangs anything up. Pointers added in decisions.md, decisions-linux-apps-built.md and real-os-gaps.md.

## [2026-11-20] filed | Briefs 98-116 from the Ghostty research

From [research-ghostty.md](wiki/research-ghostty.md): 98 safe pastes, 99 Terminal links open http and https only, 100 hidden windows stop polling, 101 benchmark workloads and the measuring recipe, 102 a Terminal's shell outlives a close it didn't mean, 103 an exact screen on reattach (measured), 104 bash, 105 shell marks and titles, 106 finished-command toasts and a close guard, 107 prompt jumps and click to move, 108 a Terminal opens in a folder, 109 taskbar progress and attention (kit), 110 Linux apps ask for attention, 111 light and dark reports to terminal programs, 112 the Wayland host's agent rules, 113 xterm's WebGL renderer (measured), 114 PTY batching (measured), 115 encoding off the host's event loop (measured), 116 a debug overlay for Linux windows. Run order and dependencies in decisions-terminal.md. Two blocked todos: ghostty-web once libghostty tags 1.0, grapheme clusters once xterm's addon is stable. Not filed: fuzzing the host (its inbound side is serde JSON from our backend).

## [2026-11-20] maintenance | The redesign's board page copied into the repo

The estate redesign board is a private canvas, so `design/estate-redesign/` now holds a copy of this app's page on it and the build behind it: the directions, the judges' and the controller's rulings, the critique, the token hand-off, the board's notes, the owner's decisions, the proposed screens (as HTML with renders, or as the board's own artboard sources), and today's shots from before the redesign. It is the design record of brief 88, which built it; its README says what each file is. Prettier and the Docker build skip the folder.

## [2026-11-22] done | Brief 98: pastes into the Terminal are made safe

`6e66eac` (1.385.0): every paste into the Terminal (keyboard, right-click, middle-click, a text drop) goes through `lib/paste.ts`. Text with a bracket's end marker, or a line break while the shell hasn't asked for bracketed paste, asks first in the kit's confirm dialog; then xterm's control bytes become spaces and xterm's own `paste()` brackets it. BusyBox sh (Alpine 1.37) never asks for bracketed paste, so every multi-line paste asks until bash (104). Walked on the host, not in Docker (the daemon was down): the four cases and the keyboard paste hold.


## [2026-11-22] done | Brief 99: Terminal links open http and https only

`dde199e` (1.387.0): OSC 8 links get a `linkHandler` and plain URLs go through the same rule in `lib/links.ts`: http and https open in a new tab, anything else shows a toast. A hovered OSC 8 link shows its target at the pointer (in the kit tooltip's tokens, not its component, which can't anchor at a pointer). The native `confirm()` is gone. The phone's tap question is tested but not walked: headless touch emulation never activates an xterm OSC 8 link.


## [2026-11-22] done | Brief 100: hidden windows stop polling

`7954a15` (1.389.0): Logs' follow and Settings' job polls (Updates, Marketplace, Linux apps' index and job) pause while their window is hidden and read once at once when it shows, through `useWindowVisible` and `useRefetchOnShow`. The rule is ui-conventions item 32, with the background services that keep running named. Walked: no `/api/logs` request in 30 s minimized, one on show.


## [2026-11-22] done | Brief 101: benchmark workloads and the measuring recipe

`0ec623e` (1.391.0): `scripts/bench/` generates the Terminal's inputs from fixed seeds (byte for byte, sums on the page), records sessions as asciicast v2 and replays them, and runs any workload two warmups and ten runs with a lock. [how-we-measure.md](wiki/how-we-measure.md) has the rules ("write the bar first", "measured, not built" is a valid end), the sums and the first baseline: a 50 MB `cat` through the Terminal, median 2,733 ms uncapped and 2,434 ms with the backend on one CPU, on the host (Docker was down).

## [2026-11-22] done | Brief 102: a Terminal's shell outlives a close it didn't mean

`ecc59ea` (1.393.0): a socket that ends without the window's `close` frame leaves its pty detached for 30 s, still read into a ring of its last 256 KiB; the window comes back with `resume=<token>`, the token kept across a reload through the kit's new optional `system.window.saveState` / `savedState` (kit commit for imbatranim-apps' next sync: `ecc59ea`). A shell another live socket holds refuses with 4409 after a ping, and the duplicated tab starts its own. The ring is kept all along so a reload shows its screen, and the tab mutes xterm's answers to the replayed queries. Walked on the host: reload, a real drop, a duplicated tab and a close.

## [2026-11-22] done | Brief 103: an exact screen on reattach, measured, not built

[research-reattach-screen.md](wiki/research-reattach-screen.md): a headless xterm beside each pty (a throwaway patch, `@xterm/headless` 6.0.0 with `@xterm/addon-serialize` 0.14.0) restores the one screen the 256 KiB ring gets wrong (`less` quit after its alternate-screen switch fell out of the ring), but costs 265% more backend CPU per `cat` (bar 10%) and 9.7 MB more RSS per Terminal (bar 8 MB); drain time grew only 6-8%. The ring stays. Measured on the host with the backend pinned to one CPU (Docker was down).

## [2026-11-22] done | Brief 104: bash is the Terminal's shell

`826c2f1` (1.396.0): an app started from a Terminal with a bare `&` now ends when that window closes. Both image stages add bash (2.1 MB installed with readline and ncurses, from Alpine 3.24's index; bash-completion's 1.06 MB stays out of its 1 MB budget) and make it `imbatranim`'s login shell; `/etc/bash/imbatranim-prompt.sh` gives a plain prompt to a home with no `~/.bashrc`. Verified with Alpine's own bash through musl's loader under node-pty (Docker was down, a chroot refused): `/etc/bash/bashrc` is the system rc, bracketed paste is on, a bare `&` job dies with the window and survives a reload, `nohup` survives both.

## [2026-11-22] done | Brief 105: the shell marks its prompts and the window takes titles

`debff7d` (1.398.0): `/etc/bash/imbatranim-shell-integration.sh` runs where the gateway sets `TERM_PROGRAM=imbatranim` and prints OSC 133 marks (A, B, C, D with the exit code), an OSC 7 cwd percent-encoded byte by byte (a directory named with ESC and BEL arrives as text) and an OSC 2 title; it adds to `PROMPT_COMMAND` and PS0 without replacing a user's. The Terminal keeps a shell state per window (`lib/shellState.ts`, tested on a recorded bash session), a marker at each prompt, and gives titles to the window and the taskbar. Walked with Alpine's bash on the host: exits, cwd, running, and vim's title on the taskbar.

## [2026-11-22] done | Brief 106: a long command's end is a toast; closing asks only while one runs

`f5fecb8` (1.400.0): a command of 10 s or more that ends while its Terminal isn't focused gives one toast ("Command finished", or "Command failed, exit N", with the duration and where it ran) with a Show that brings that window back; `openApp` now brings back an app's own open window when the payload names it (`{ showWindow }`), so a multi-instance app's toast reaches its window. The switch is a command-palette result (the Terminal's first command source), on by default. Closing asks while a command runs and goes straight through at a prompt. The threshold and wording are the owner's question on the end move.

## [2026-11-22] done | Brief 107: jump between prompts; a click moves the cursor in the prompt

`068942d` (1.402.0): Ctrl+Shift+Up and Down scroll to the previous and next prompt (bound in xterm's key handler so only the focused Terminal takes them, listed through `system.shortcuts.document`). A click or tap on the command being typed sends one arrow per character to it, in the program's cursor-key mode (`lib/promptCursor.ts`), only while the shell waits for typing, with no mouse tracking and no drag. Walked at 1280 and 390 (touch), vim keeping its own clicks.

## [2026-11-22] done | Brief 108: a Terminal opens in a folder

`e2297e2` (1.404.0): the PTY URL takes a checked start folder (an absolute `cwd`, or a Files `root` and `path` resolved through the Files jail; anything else starts in home). Files offers Open in Terminal on folders and the background menu; Ctrl+Shift+N, and Alt+Shift+N since browsers keep Ctrl+Shift+N for a private window, open a new Terminal in the shell's folder. Walked on the host: Files' item and `pwd`, and a new window after `cd /tmp`.

## [2026-11-23] done | Brief 109: taskbar buttons show progress and ask for attention

`196a6f1` (1.406.0): the kit gains optional `system.window.setProgress` and `requestAttention` (kit commit for imbatranim-apps' next sync: `196a6f1`). The taskbar draws a 3 px bar per state (accent, error, paused, a sweep for indeterminate, still under reduced motion) and fills and pulses a button that asks for attention until its window is focused. The Terminal reads OSC 9;4 itself (no addon), clears it after 15 s or at the next prompt, and a bell in an unfocused window asks for attention. Walked in Apricot light and Classic dark at 1280 and 390; the look is the owner's question.

## [2026-11-23] done | Brief 110: a Linux app asks for attention

`ca0564e` (1.408.0): the Wayland host turns an xdg-activation request for a mapped toplevel, and an X11 urgency hint turning on, into `request` with `attention`; the tab marks the window's taskbar button (brief 109's state) and nothing is raised. `hello` stays at 10, since an older tab ignores the action. An end-to-end test drives the built host with a hand-written client; walked on the host with foot's `bell.urgent`.

## [2026-11-23] done | Brief 111: terminal programs learn the light or dark mode

`5db01db` (1.410.0): the Terminal answers the dark and light mode detection sequences xterm.js lacks (`CSI ? 2031 h/l`, `CSI ? 996 n`, DECRQM 2031, off on RIS) and reports a change of the desktop's mode once while a program has reports on, through xterm's CSI hooks so every other mode in a sequence stays xterm's. Walked with `cat -v` across a flip in Settings.

## [2026-11-23] done | Brief 112: the Wayland host gets its own agent rules

`3af582f` (1.412.0): `.claude/rules/wayland-host.md` (scoped to `apps/wayland-host/**`): read-first pages, build and test in the builder image, the one dev container, the trade-off priorities in order with a source for each, the protocol's four places, measuring first, and the traps already paid for. Whether a fresh session lists it is the owner's check.

## [2026-11-23] done | Brief 113: xterm's WebGL renderer, measured, not built

[research-webgl-renderer.md](wiki/research-webgl-renderer.md): in headless Chromium, where WebGL runs on SwiftShader, the WebGL renderer drained a 50 MB `cat` in 16.6 s against the DOM renderer's 1.9 s, made 0.8 to 7.7 s of long tasks where DOM made none, and four Terminals took about 100 MB more; only keystroke echo improved. Three of the bar's four conditions fail. A GPU-backed browser (the owner's Android Chrome question) is what would reopen it.

## [2026-11-23] done | Brief 114: PTY output batched only when it floods, measured, not built

[research-pty-batching.md](wiki/research-pty-batching.md): gathering the PTY's output into frames of up to 64 KiB or 4 ms cut frames about 15 times, but drain time rose 7% and 12% and backend CPU 32% and 22% (joining strings costs more than the frames saved; Linux's node-pty already reads 4 KiB at a time). The bar wanted a 15% drop; the rule and its specs were reverted.

## [2026-11-23] done | Brief 115: the Wayland host encodes off its event loop, measured, not built

[research-host-encoder-thread.md](wiki/research-host-encoder-thread.md): with a 720p clip playing in mpv beside it, foot's keystroke-to-frame p95 rose 17 to 19 ms (VP8) and 24 to 33 ms (JPEG), past the 16 ms that called for an encoder thread. A control with the clip decoded and not shown moved nothing, and the tab made no long tasks. The thread wasn't built: one in-order encoder on one CPU would queue foot's frame behind the clip's and can take at most one 8 to 10 ms encode off the wait, under the half the keep-bar asks. A judgment call left for the owner.

## [2026-11-23] done | Brief 116: a debug overlay for Linux windows

`4d58ba2` (1.417.0): Settings → Linux apps → "Show stream stats" (off by default, per machine) draws, over each visible Linux window, the last half second's rectangles outlined by encoding and a panel with the last second's fps, kB/s, encoding shares and decode time, all from frames the tab already parses; off, the frame path only reads the switch. Walked with foot and mpv in Apricot light and Classic dark. Briefs 98-116 are all closed.

## [2026-11-23] done | Performance sweep, round 1: the first page load and how it is sent

[research-performance-sweep.md](wiki/research-performance-sweep.md): `6c3d972` (1.419.0) gives the kit `sideEffects`, `155afd0` (1.420.0) loads framer-motion's features after the first paint, and `a8c5985` (1.421.0) sends precompressed brotli and gzip copies with a year's cache for hashed assets. The first page load fell from 1,077 to 913 KiB of scripts and stylesheet, a cold load's assets from 1,184 to 372 KiB on the wire, and a warm reload's from 34 revalidations to none. Four more rounds are scheduled on the same branch.

## [2026-11-23] done | Performance sweep, round 2: what the tab does at rest

[research-performance-sweep.md](wiki/research-performance-sweep.md): `d4aea56` (1.423.0) scales progress bars instead of resizing them (System Monitor at rest 1.94% to 0.89% of a core), `81fdbef` (1.424.0) stops a Terminal's cursor blinking 10 s after the last keystroke, GTK's rule (2.29% to 0.24%). Statement caching and `os.cpus()` were measured and left. The owner raised the sweep to fifteen rounds, with the Wayland host, the builds and the OS's own flows in scope.

## [2026-11-23] done | Performance sweep, round 3: the Wayland host's frames

[research-performance-sweep.md](wiki/research-performance-sweep.md): `8c9e15c` (1.426.0) has the host compare each damaged row with its copy and send only bands that changed (foot's slow output 640 to 330 ms of host CPU, weston-terminal's 37 to 7 KiB). The encoder was benchmarked on real frames against PNG and libwebp and stays. Built and walked on this machine's glibc toolchain with foot and weston-terminal; the Alpine builder image's `cargo test` is the owner's to run.

## [2026-11-23] done | Performance sweep, round 4: a scroll moves the tab's pixels

[research-performance-sweep.md](wiki/research-performance-sweep.md): `4fd7f71` (1.428.0) adds encoding 5, a copy of pixels the tab already has, which the host sends for a scroll found by row hashes and checked byte for byte, to tabs that name `copy` in `codecs`. Wheeling through foot's scrollback went from 1,166 KiB of VP8 to 131 KiB lossless and from 380 to 230 ms of host CPU; slow scrolling output from 863 to 139 KiB.

## [2026-11-23] done | Performance sweep, round 5: building the OS

[research-performance-sweep.md](wiki/research-performance-sweep.md): `0ec4571` (1.432.0) gives `proddeps` the normalised manifests, keeps the host's sources out of the builder and adds BuildKit cache mounts for npm, turbo and cargo; built for real in Docker here, a version-only commit rebuilds in 2 s instead of 24 s and a host change in 67 s instead of 147 s. `d71533f` (1.431.0) keeps brotli 11 for the first page load and uses 9 for the rest, halving the desktop's `vite build`. Marketplace installs were already lean.

## [2026-11-23] done | Performance sweep, round 6: the backend's memory

[research-performance-sweep-2.md](wiki/research-performance-sweep-2.md): `6de2482` (1.434.0) starts the backend with `--max-semi-space-size=2`; it settles at 118 MiB instead of 159 after 18,000 requests, with the same CPU per request, per Terminal flood and per Linux window frame. The sweep's page is split into a hub and one page per five rounds.

## [2026-11-23] done | Performance sweep, round 7: dragging a window

[research-performance-sweep-2.md](wiki/research-performance-sweep-2.md): `af0e9cf` (1.436.0) moves a dragged window with CSS `translate` and writes its position once, on release; 60 moves of a File Manager window went from 351 to 114 ms of main thread, with no layouts or React commits. The title bar and resize handles use plain pointer events and @use-gesture is gone from the first page load. `npm run check` passed whole this round, the marketplace e2e test included.

## [2026-11-23] done | Performance sweep, round 8: the Wayland host at rest

[research-performance-sweep-2.md](wiki/research-performance-sweep-2.md): `67fd511` (1.438.0) runs the host's frame clock only while a session has a frame to send, a callback to answer, a region settling or a client to drop, and ticks at once after a rest. Idle host CPU went from 40-50 ms every 20 s to none, and foot's keystroke-to-frame median from 20.4 to 5.0 ms (p95 37 to 6-8 ms), with the same frames and bytes under load.

## [2026-11-23] done | Performance sweep, round 9: what an app downloads when it opens

[research-performance-sweep-2.md](wiki/research-performance-sweep-2.md): `120e519` (1.440.0) makes Notepad's highlighter import really dynamic (a value import from its module had pulled it into Notepad's chunk) and lazy-loads the Markdown preview; Notepad's chunk went from 366 KB to 42 KB, the rest fetched only for Markdown. Sign-in's API calls and the shell's lazy-able surfaces were measured and left.

## [2026-11-23] done | Performance sweep, round 10: the image's node_modules

[research-performance-sweep-2.md](wiki/research-performance-sweep-2.md): `e579c7f` (1.442.0) has `proddeps` delete type declarations, TypeScript sources, source maps, Markdown and `.github` from the production tree: 10,045 files and 49.1 MB to 5,237 and 25.6 MB, the layer 57.5 to 30.2 MB. The backend started on the pruned tree in a container and answered every route asked.

## [2026-11-23] done | Performance sweep, round 11: Files on a large folder

[research-performance-sweep-3.md](wiki/research-performance-sweep-3.md): `b47df42` (1.444.0) lists a folder with synchronous stats in batches of 256 instead of one `fs/promises.lstat` each (20,000 entries: 630 to 165 ms, backend CPU 870 to 170 ms, the same bytes), and `bbed211` (1.445.0) does the same for a folder's size (820 to 70 ms). The Linux window frame path was profiled end to end and found lean.

## [2026-11-23] done | Performance sweep, round 12: a Terminal's output

[research-performance-sweep-3.md](wiki/research-performance-sweep-3.md): `9132f9b` (1.447.0) joins a Terminal's output that follows a send within 5 ms into the next WebSocket frame, the first chunk after a quiet spell still going at once. A 25 MB `cat` went from 19,854 frames to 249 and 2.7 to 2.1 s, the tab's main thread 2.1 to 1.7 s, and Caddy's CPU through TLS 100 to 30 ms; keystroke echo is unchanged. Firefox's process settings were looked at and left unmeasured.

## [2026-11-24] todo | Brief 117 from the infra review of 2026-11-24

Filed from the estate's infra review. The `wayland-host` stage's `cargo build` gets cache mounts for the registry
and the target folder, so a change under `apps/wayland-host` no longer rebuilds the crate graph from nothing on the
box's 2 vCPUs or in the dev container; it stays only if a rebuild is at least 3 times faster, measured on the
laptop. The floating `# syntax=docker/dockerfile:1-labs` line is pinned to an exact version. The node base was
already pinned. Ships with `node cli.ts imbatranim-os server`.

## [2026-11-24] done | Performance sweep, round 13: focus between windows

[research-performance-sweep-3.md](wiki/research-performance-sweep-3.md): `fa845fb` (1.449.0) schedules the layout write from a store subscription instead of selecting `windows` in `App`, and keeps a window's app as the same element while its frame changes. With six windows a taskbar click rendered 194 components and now 88; script 10.0 to 5.6 ms, main thread 38.4 to 31.2 ms (164.6 to 136.2 at 4× CPU). Leaks, the Wayland host's memory (6-10 MiB), SQLite's syncs and the backend's synchronous calls were looked at and found lean.

## [2026-11-24] done | Performance sweep, round 14: a large folder in the File Manager

[research-performance-sweep-3.md](wiki/research-performance-sweep-3.md): `52cd18d` (1.451.0) memoises the File Manager's filter, sort and selected entries (`useOrderedEntries`) and makes each row a memoised `FileRow`, since the virtualizer re-renders the window on every scroll frame. Scrolling a 20,000-file folder went from 108 to 51 ms of main thread a wheel step (2,981 to 830 components), and opening it from about 290 to 210 ms. The Start menu was measured and left.

## [2026-11-24] done | Performance sweep, round 15: what an installed app keeps, and the sweep closed

[research-performance-sweep-3.md](wiki/research-performance-sweep-3.md): `bb946c2` (1.453.0) has a static Marketplace app's build delete its `node_modules` once its output passes the checks; an app with a server keeps them. Accessories installed through the backend: its build directory 140 MB to 8.0 MB, Todo runs. The sweep's fifteen rounds and what they leave for later are on [research-performance-sweep.md](wiki/research-performance-sweep.md).

## [2026-11-24] done | Performance sweep, round 16: deploys and infrastructure researched; round 12 reverted

[research-deploy-infrastructure.md](wiki/research-deploy-infrastructure.md) ranks what deploys and infrastructure could do better for ImbatranimOS and imbatranim-apps, after the owner's answers (the VPS builds from git, local tags only, source builds for Marketplace apps, build the winners). Brief 118 (verified prebuilt app output) is filed. Round 12's PTY join, measured again with the backend pinned to one CPU as brief 114 did, cost the backend 31% more on a 50 MB `cat` and was reverted (`992b178`); [research-pty-batching.md](wiki/research-pty-batching.md) has both rules' numbers. Pages: [research-performance-sweep-4.md](wiki/research-performance-sweep-4.md).

## [2026-11-24] done | Performance sweep, round 17: a deploy builds the slow parts once

[research-performance-sweep-4.md](wiki/research-performance-sweep-4.md): `4217d0b` (1.457.0) splits the Dockerfile's slow parts into stages named by build arguments and adds `infrastructure/image.sh`, which keeps them as local images tagged by a content hash. A code-only deploy after the build cache was pruned went from 181 to 28 s with no Rust image needed, a cold one from 207 to 187 s; the image holds the same files and boots.

## [2026-11-24] done | Performance sweep, round 18: Marketplace builds at a lower priority, measured and left

[research-performance-sweep-4.md](wiki/research-performance-sweep-4.md): nice 10 for Marketplace steps lowered the desktop's API p95 during an install by a third but not the Terminal echo's, and made installs 8% longer; the bar wanted both down 30%. Reverted, no commit.

## [2026-11-24] done | Performance sweep, round 19: a service app keeps only what its server runs on

[research-performance-sweep-4.md](wiki/research-performance-sweep-4.md): `e72f3e1` (1.459.0) adds `server.install` to descriptors, run after the build to replace its dependencies; imbatranim-office's names `npm ci --omit=dev --workspace=server`, and its build directory went from 964 to 86 MB with the server answering. Found on the way: Office's build peaks at 1.96 GB and is OOM-killed under the production cap of 1 GiB, whatever the OS sets; ranked in [research-deploy-infrastructure.md](wiki/research-deploy-infrastructure.md) and added to brief 118.

## [2026-11-24] done | Performance sweep, round 20: the dev image after a dependency change

[research-performance-sweep-4.md](wiki/research-performance-sweep-4.md): `5317467` (1.460.0) builds the dev image on `runtime-base` and copies `deps`' tree in last, so a dependency change no longer redoes Alpine's packages and Nix in it: a rebuild 85 to 48 s, the same `node_modules`, the container answering.


## [2026-11-24] done | Performance sweep, round 21: a lazy kit tooltip, measured and filed

[research-performance-sweep-5.md](wiki/research-performance-sweep-5.md): a `Tooltip` that mounts Base UI only on a pointer or a focus made a wheel step in a 20,000-file folder 45.6 to 32.6 ms of main thread and the heap's growth opening it 32% smaller, but opening the folder only 7% faster against a bar of 15%. Not built; brief 119 holds it.

## [2026-11-24] done | Performance sweep, round 22: Settings mounts a section when it scrolls near

[research-performance-sweep-5.md](wiki/research-performance-sweep-5.md): `24262d9` (1.462.0) adds `DeferredSection`, so Settings' sections below the fold mount their content within 600 px of the view. Opening Settings 288 to 61 ms of main thread, script 105 to 22 ms, the backend's CPU about 560 ms to under 10; every section shows the same content when scrolled to.

## [2026-11-24] done | Performance sweep, round 23: the boot's icon drag and the package index, measured and left

[research-performance-sweep-5.md](wiki/research-performance-sweep-5.md): removing the icons' framer-motion drag changed the boot at 4× CPU by nothing beyond noise, and building the Nix package index in a worker left the API's p95 where it was (2-4 ms) while slowing later searches. Neither built.

## [2026-11-24] done | Performance sweep, round 24: Firefox's spare processes, measured and filed

[research-performance-sweep-5.md](wiki/research-performance-sweep-5.md): turning off Firefox's prelaunched content process and preloaded new-tab page through `/etc/firefox/policies/policies.json` took one window from 13 processes and 519 MiB PSS to 9 and 439 MiB. A policy makes Firefox say it is managed, so brief 120 leaves the call to the owner.

## [2026-11-24] done | Performance sweep, round 25: npm's cache for Marketplace builds has a cap

[research-performance-sweep-5.md](wiki/research-performance-sweep-5.md): `b8b7a5c` (1.464.0) empties `~/.imbatranim/apps/.cache/npm` before a build once it holds more than 256 MB. Between two imbatranim-apps pins the catalog's installs needed about 180 MB and an update with dependency changes added 16 MB that `npm cache verify` keeps; an install with the cache emptied took no longer here (22.1 and 20.8 s against 23.1 and 21.5 s warm).

## [2026-11-24] done | Performance sweep, round 26: the gate side by side; a WebSocket proxy that dropped greetings

[research-performance-sweep-6.md](wiki/research-performance-sweep-6.md): `140b560` (1.466.0) runs typecheck, lint, the format check and the conventions side by side and ESLint with `--concurrency=auto`, then the tests: the whole gate with turbo forced 179 and 174 s to 134 and 116 s. `7c8479e` (1.465.0) fixes why the marketplace e2e test hung in about half the gates: the proxy to a service app's WebSocket listened for the upstream's messages only after upgrading the client, and a first frame that came in the same read as the 101 was lost. The upstream is now paused until the pipe listens, and a fixture route sends a frame that way.

## [2026-11-24] done | Performance sweep, round 27: the Image Viewer's date grid shows the photos' own previews

[research-performance-sweep-6.md](wiki/research-performance-sweep-6.md): `b525680` (1.467.0) takes each JPEG's Exif preview from the bytes the date read already has and shows it, turned like the photo, instead of the whole file. 32 photos: 93.6 to 4.1 MiB transferred, every tile on screen drawn 703 to 281 ms, the renderer about 830 to 380 MiB.

## [2026-11-24] done | Performance sweep, rounds 28-29: validators and Vitest's pools, measured and left

[research-performance-sweep-6.md](wiki/research-performance-sweep-6.md): an ETag on file downloads would save nothing in a session, since the tab reuses a photo it holds (stepping back and a second window fetch nothing). Vitest's `vmThreads` pool halves the desktop's test run (25 to 12 s) but trips on realm differences and peaks at 1.8 GB. Neither built.

## [2026-11-24] done | Performance sweep, round 30: the closing check, and the sweep closed

[research-performance-sweep-6.md](wiki/research-performance-sweep-6.md): today's desktop on a fresh home against round 1's numbers: the first page load 912.9 to 894.9 KiB raw, the cold wire 369.6 KiB (372 after round 1), the walk clean, the empty desktop at rest 0.11% of a core. The full gate passed in 101 s. The thirty rounds and what they leave for later are on [research-performance-sweep.md](wiki/research-performance-sweep.md); briefs 118-120 hold the owner's calls.

## [2026-11-24] done | Performance sweep: main merged, the sweep's briefs renumbered 118-120

`main` filed brief 117 (the Wayland host's Rust build keeps its cache) while the sweep's branch held a brief 117 of its own, never on `main`. The branch's three are renumbered before the merge: 118 (Marketplace apps from verified prebuilt output), 119 (a kit tooltip that mounts when first asked for), 120 (Firefox starts fewer processes ahead of need), with every reference on the sweep's pages and in its log entries. For brief 117: since round 5 the branch's `wayland-host` stage already builds with a cache mount on cargo's registry and one on the target folder (`id=imbatranim-wayland-host-target`), and copies the binary to `/out`; round 17 makes the host's binary a local base that a deploy rebuilds only when its sources change. Round 5 measured a host change at 147 to 67 s for the whole image. Still open in the brief: an `id` for the registry mount, the pinned syntax line, and its own 3x measurement.

## [2026-11-24] done | Brief 117: the Dockerfile's syntax line pinned; the host's cache mounts stay

`f6014de` (1.471.0): `# syntax=docker/dockerfile:1.28.0` (1.20.0 is the first stable frontend with `COPY --parents` and `--exclude`). The `wayland-host` stage already had its cache mounts (performance sweep, round 5); measured, a one-line change rebuilds it in 59 s against 124.5 s cold, 2.1 times and under the brief's 3 times, so the stage stays as it is. Without the mounts each change takes as long as a cold build and adds about 500 MB to the build cache.

## [2026-11-24] done | Brief 120: Firefox starts fewer processes ahead of need

`c045b8f` (1.472.0): the runtime base installs `/etc/firefox/policies/policies.json` with `dom.ipc.processPrelaunch.enabled` and `browser.newtab.preload` off at "default" status. Under the 1 GiB cap one window went from 13 processes and 492 / 503 MiB PSS to 9 and 434 / 416 MiB; new tabs and windows still open. The owner accepted Firefox's "managed" notice.

## [2026-11-24] done | Brief 119: the kit's Tooltip mounts Base UI only while it is open

`b8ece90` (1.473.0): the Tooltip keeps its child as it is and adds handlers, mounting Base UI's root and popup only while open, anchored to the child. Mounting Base UI's trigger on first use (round 21's design) would remount the child and drop a radio group from the Tab order (imbatranim-apps' pdf toolbar). A wheel step in a 20,000-file folder 42.0 to 31.7 ms, the heap growing 8.1 to 5.7 MiB opening it; the behaviour is unchanged in Apricot light, Classic dark and a phone layout.

## [2026-11-24] done | Brief 118: Marketplace apps from their published build, checked by digest

`6301804` (1.474.0): a version 2 descriptor's `build.prebuilt` (url, SHA-256, commit equal to `source.ref`) installs the output from an archive instead of building, and anything that doesn't match builds from source. imbatranim-apps' `npm run prebuilt -- <group>` writes the archive deterministically. Under the 1 GiB cap Accessories took 1.0 s and about 6 MB from its archive against 6.6 s and 385 MB from source, and imbatranim-office, killed by the cap when built, installed in 4.6 s. Publishing the archives and adding the blocks to the catalog are the owner's steps.

## [2026-11-25] research | The performance sweep, rounds 31-45

Fifteen more rounds on the same branch, each with its bar written before measuring ([research-performance-sweep.md](wiki/research-performance-sweep.md), rounds on [-7](wiki/research-performance-sweep-7.md), [-8](wiki/research-performance-sweep-8.md) and [-9](wiki/research-performance-sweep-9.md)). Built: Paint's undo as region patches (`6676760`, 30 strokes on a 4000×3000 photo 1,460 to 88 MiB), the content search's batched reads and quick miss (`92bdf0f`, 1,331 to 192 ms), zip compress and extract streaming (`4571d85`, `773fc53` and three lint follow-ups; peak growth over 800 MiB to under 80, /health stalls of seconds to about 10 ms), System Monitor's `/proc` reads (`a1f199a` carries only its version bump, `916f73f` the change; 15.9 to 1.6 ms a poll), a batch in Files as one mutation, six requests at a time (`20e64a6`; a 200-file drop into a 20,000-file folder 25 to 1 s, and Select All and Delete on 2,000 files, which Chromium refused 275-417 of, refused none), and the Trash's listing (`12352ab`, 345 to 25 ms). Measured and left: the first load's attribution, deleting a folder, a large listing (at the system-call floor), emptying the Trash, expired sessions. Filed: brief 121 (a folder copy at `cp -a`'s pace, -56% against a bar the kernel's file creation put out of reach) and brief 122 (an idle backend keeps 70-140 MiB of an archive job's dead Buffers until a GC that never comes). The closing check found no regression.

## [2026-11-25] done | Brief 121: copying a folder runs at the file system's pace (measured, not built)

Against a bar anchored to `cp -a`, on Node 24: `copyTree` 2.4 s of CPU, `cp -a` 2.17 s (within 11%, 15% allowed), `fs.cp` 4.6 s (48% under, 50% asked). The first set ran in a fast phase of the disk; the change stays out rather than the bar bent.

## [2026-11-25] done | Brief 122: an idle backend hands back what an archive job left (measured, not built)

A major GC through `--expose-gc` after a zip job: the backend rested at 113-116 MiB instead of 240-254 after a compress, but the next compress took 16% longer (5% allowed), because a job that starts with no garbage runs more GCs of its own; collecting after 30 s quiet was worse on both counts. Allocating less when compressing is the next thing to measure.

## [2026-11-25] todo | Brief 123: The core build prints no warnings

Filed from the owner's ask to fix the build warnings in the most active repos (more than 10 commits outside the corpus
in two days). The core package's build warns about two chunks over 500 kB: the shell's 621 kB entry chunk and Monaco's 2.7 MB editor chunk. The entry is split with lazy imports; Monaco is split by size, or kept whole with a named limit if splitting breaks it. Checked in the running OS. Ships with `node cli.ts imbatranim-os server`.

## [2026-11-25] done | Brief 123: the core build prints no warnings

`a028972` (1.491.0): the desktop's entry chunk 620.6 to 410.9 kB (202.9 to 132.6 kB gzip). Start's menu, the command palette, the notification list, the file dialog's picker, a Linux window's inside and the Linux windows socket's code each load as their own chunk when first needed, through `lazyPart`, which keeps a chunk that fails from taking the desktop down and asks for it again next time. Monaco split by size (a `codeSplitting` group, `maxSize: 500_000`) built clean but crashed the Code Editor on opening ("c is not a constructor", its pieces importing each other in circles), so it stays whole (2,735.5 and 1,312.1 kB, loaded only by the Code Editor and Diff) with `chunkSizeWarningLimit: 2_800`. The first load went from 22 script files (814.8 kB, 271.9 gzip) to 57 (745.8 kB, 258.4 gzip); a group over the first load measured 6 files and 240 kB gzip and is left for its own brief. Walked as a production build served by the backend in Chromium, in Apricot light and Classic dark, not in the dev container (Docker Hub answered 429): no failed request, no console error; a Linux window was not walked (no Wayland host here). brief-board was not updated: it was not available in this session. Owner step: `node cli.ts imbatranim-os server`.

## [2026-11-26] research | Effect, read and measured: not adopted

[research-effect.md](wiki/research-effect.md): the owner asked whether Effect (`effect` 4.1.6, released the same day; 4.0.0, an LTS line, on 2026-10-01) could make the OS faster or its code better. Measured in a scratch project, nothing added to the repo. A realistic subset (typed error, Schema, retry, timeout, a bounded batch, acquire/release, a Stream) bundles to 135.6 kB, 37.7 kB gzip with the desktop's Vite (the entry is 410.9 kB, 132.6 gzip), against 0.9 kB gzip for the helpers it would replace. Every operation costs 1-3 µs more than async/await on Node 24 and 22 (100,000 small handlers 26.7 to 291 ms; 20,000 stats six at a time 124.7 to 158.2 ms; 200,000 PTY frames handled as Effects 82.6 to 370.5 ms). A program that imports it type-checks about 1 s slower with about 135 MB more. It runs under NestJS with TypeScript 5.9's decorators and type-checks with TypeScript 6, but v4 ships ES modules only and the backend's Jest can't load it, even transformed (`import.meta` in `ConfigProvider.js`). Verdict, don't adopt, not even narrowly, so no todo is filed; the page lists cheaper routes (TanStack Query's `signal` into `system.http`, zod, `settleEach`) and what would change the call. brief-board was not updated: it was not available in this session.

## [2026-11-26] research | mise instead of Nix, and Omarchy as a base: neither

[research-mise-vs-nix.md](wiki/research-mise-vs-nix.md): the owner asked whether the OS should use mise instead of NixOS. It runs Alpine with the Nix package manager for Linux apps, not NixOS, so the question read was whether mise could do Nix's job. No. mise installs developer runtimes and command-line tools against the host's libc. Its registry has no Firefox, Chromium, LibreOffice or GIMP, and its conda backend's Firefox is Mozilla's glibc tarball with no libraries beside it, so nothing it installs would start on musl Alpine. It has no generations or rollback for Settings → Updates' Go back, and on Alpine it compiles Node and Python from source by default until mise 2027.8.0. The repo's toolchains are pinned by the Docker images, and a user can install mise from nixpkgs (2026.5.12 at the pin) already. [research-omarchy-base.md](wiki/research-omarchy-base.md): can the OS be based on Omarchy (Arch + Hyprland, 4.0.0.alpha), and should it? Only in pieces, since it installs from an ISO onto a disk and its desktop needs a seat, a GPU or a headless output, and sudo. It shouldn't: it reverses "Alpine stays", weighs about 12 GB and 2 GB of RAM idle against a ~150 MB image and a 1 GiB cap, replaces the locked desktop, streams the whole screen as pixels and follows a rolling mirror. Docs read, nothing installed or run (the session's permission checks blocked a chroot and running mise). No todo filed. brief-board was not updated: this was no brief.

## [2026-12-01] todo | Brief 124: Find the AI tells in imbatranimOS's UI text

Filed from the owner's ask of 2026-12-01 to unslop the UIs, one research brief per project with an interface. It reads the UI text against the unslop skill's patterns, presents the findings in `wiki/ui-text.md`, and puts the proposed changes in a todo for the owner's go. No code changes. See [briefs/done/124-find-the-ai-tells-in-the-ui-text.md](briefs/done/124-find-the-ai-tells-in-the-ui-text.md).

## [2026-12-01] todo | Brief 124 widened to the look

The owner asked for the look as well as the words. The brief now also runs impeccable's detector over the UI source and reads the main screens against its product slop test; a change to an approved look is an Owner call. Its output moves to `wiki/ai-tells.md` and `todos/unslop-the-ui.md`. See [briefs/done/124-find-the-ai-tells-in-the-ui-text.md](briefs/done/124-find-the-ai-tells-in-the-ui-text.md).

## [2026-12-01] research | AI tells in the UI text and look (brief 124)

Read every UI string and ran impeccable's detector over the source. The words are plain: dashes, one thing named two ways and five "The request failed" fallbacks are the tells. The look is clean in the shell and the kit; the add-ons keep tracked-capital labels the board removed from the shell. Result in [ai-tells.md](wiki/ai-tells.md); Change rows wait in [the todo](todos/unslop-the-ui.md). See [brief 124](briefs/done/124-find-the-ai-tells-in-the-ui-text.md).

## [2026-12-02] todo | Briefs 125-131: phones, desktop folders, New file, keys and an icon pack

Filed from the owner's asks of 2026-12-02. On phones, the phone layout of briefs 21, 88, 91 and 96 is live, so
[125](briefs/done/125-a-tap-opens-a-long-press-asks-and-the-desktop-installs.md) takes the touch gaps the code shows:
- a tap only selects an icon;
- iPhone has no long press for menus;
- `100vh` runs under Android's address bar;
- the desktop has no web app manifest.

[129](briefs/done/129-what-still-breaks-on-a-phone-and-a-small-screen.md) walks every shell part and the 17 built-in
apps at phone, tablet and small-laptop sizes and files build briefs.

Desktop folders go the Unix way:
- [126](briefs/done/126-the-desktop-shows-the-desktop-folder.md): the desktop shows `~/Desktop`, and app icons become
  launcher files seeded once from today's icons;
- [127](briefs/done/127-new-folder-and-new-file-of-a-type.md): a New submenu on the desktop and in Files, its types
  from the installed apps plus `~/Templates`, and rename and Trash on desktop items;
- [128](briefs/done/128-desktop-icons-drag-into-a-folder.md): icons drag into a folder, and "Move to" does the same.

[130](briefs/done/130-ctrl-digit-switches-workspaces-and-a-power-menu.md) covers the keys, read from Chromium's and
Firefox's sources:
- Ctrl+1 to 4 reach a page in a normal tab, so they switch workspaces (Ctrl+Alt+1 to 4 already did);
- full screen with Chromium's keyboard lock passes Ctrl+W and Alt+Tab through;
- the power button never reaches a page on any of the owner's devices, so a power dialog opens on Ctrl+Alt+End instead.

[131](briefs/done/131-an-icon-pack-for-the-built-in-apps.md) uses sprite-gen's `pixel-draw` as a design study (owner
runs, an approval stop after four icons) and ships SVG icons in per-theme tokens. Pixel art can't stay crisp at the
seven sizes the OS draws icons at, from 12 to 22 px. It overrides the 2026-11-13 ruling that kept today's icons. Also
repointed one stale link in `backlog-2026-07-31.md` (`useElementSize` moved to the kit).

## [2026-12-04] build | Brief 125: a tap opens, a long press asks, the desktop installs

On a touch-only device a tap opens a desktop icon, icons do not drag and a swipe from one scrolls the phone grid; a long
press opens the desktop, icon, task, workspace and Start-row menus through the kit's `useLongPress` (additive, kit stays
1). A just-opened menu closed on the finger's lift, so the hook eats the lift's events on the window. Both roots use
`h-dvh`; a web app manifest and three icons let Android install the desktop. Walked at 390x844 touch and 1280x800 mouse.
Ready for deploy (`427cd576`, 1.495.0); the Android and iPhone checks are the owner's. See
[briefs/done/125-a-tap-opens-a-long-press-asks-and-the-desktop-installs.md](briefs/done/125-a-tap-opens-a-long-press-asks-and-the-desktop-installs.md).

## [2026-12-04] build | Brief 126: the desktop shows the Desktop folder, and app icons are launchers in it

The desktop draws `~/Desktop`: folders and files in it are real, and an app icon is a launcher, a freedesktop desktop
entry naming the app in `X-Imbatranim-App` that the desktop and Files open through `openApp`, never through `Exec=`.
The desktop store went to version 2 (positions keyed by file name, pins kept) and writes its dotfile only after
sign-in read the server's copy. The first sign-in seeded a launcher per shown app in place (38 on the dev account,
none moved); a new app gets one once and a deleted one stays deleted; Start has Add to desktop. The folder is listed
every 15 s, since 5 s missed the at-rest bar (0.16-0.17% of a core and 16 requests against 0.15% and 15; 15 s measured
0.13-0.14% and 9); the owner is asked on the board whether to go back to 5 s. Ready for deploy (`cb48c394` to
`0f168347`, 1.503.0). See [briefs/done/126-the-desktop-shows-the-desktop-folder.md](briefs/done/126-the-desktop-shows-the-desktop-folder.md)
and [wiki/decisions-desktop.md](wiki/decisions-desktop.md).

## [2026-12-04] build | Brief 127: New folder and New file of a type, and desktop items rename and go to the Trash

The desktop's and Files' background menus share one New submenu from the kit (`newFileTypes.ts`): Folder…, a row for
each type an installed app opens (Text document, Markdown document, Document, Spreadsheet, Presentation, CAD drawing),
one per file in `~/Templates`, and Empty file…. A row asks for the name with the stem selected, creates, and opens the
file in its app; the new `.pptx` opened in Slides and the `.dxf` in CAD. The desktop's item menu has Rename… (F2; a
launcher's `Name=` changes and its file name and place stay) and Move to Trash (Delete). The kit's menu rows take a
`submenu` and its prompt a `select`, both additive (kit stays 1). The walk found two traps, fixed here: the content
route refuses empty content, so empty files are uploaded, and a prompt opened in the menu row's own click lost focus to
the menu. Ready for deploy (`be789654` to `89954d4f`, 1.514.0). See
[briefs/done/127-new-folder-and-new-file-of-a-type.md](briefs/done/127-new-folder-and-new-file-of-a-type.md).

## [2026-12-04] build | Brief 128: desktop icons drag into a folder, and Move to

Dropping icons on a desktop folder's tile moves their files into it (the whole selection when the dragged icon is in
it); the hovered tile takes an accent ring, and a drop elsewhere still moves the icon on the grid. A name the folder
already has stays on the desktop with one notice in Files' wording. The item menu's Move to lists the folders and does
the same by touch or keyboard, and a moved item loses its position record. Walked in the dev container: Calculator and
three selected icons dragged onto Tools, both opened from Files (Calculator opened its app), a clash showed the
notice, a drop off a folder pinned the icon, Move to worked by keyboard and by touch at 390 px. Ready for deploy. See
[briefs/done/128-desktop-icons-drag-into-a-folder.md](briefs/done/128-desktop-icons-drag-into-a-folder.md).

## [2026-12-04] research | Brief 129: what still breaks on a phone and a small screen

Walked the desktop and all 17 built-in apps at 390x844, 360x640, 768x1024, 1024x768 (touch), 1024x600 and 1280x720
(mouse), in Apricot light and dark, with Classic dark at three sizes, measuring offscreen and cut controls, sideways
scrolls, covered targets, touch targets under 44 px and text under the floor. The worst: the kit dialog has no height
cap (the shortcuts overlay runs off every screen, a laptop's included), the file dialog is 520 px wide on a 390 phone,
the notification panel's first open on touch lands off the screen and Chrome widens the page to fit it (390 read as
636x1377), and Files on a phone scrolls sideways and opens on a double-click. No add-on adapts to touch or phone
width; small laptops pass but for the shortcuts overlay. Filed briefs 132-149 in rank order, six calls for the owner,
and the phone's keyboard rule (`interactive-widget=resizes-content`, the taskbar hidden while typing) in its own page.
No tickets: the board was not reachable from the session. See
[wiki/research-phone-and-small-screens.md](wiki/research-phone-and-small-screens.md) and
[briefs/done/129-what-still-breaks-on-a-phone-and-a-small-screen.md](briefs/done/129-what-still-breaks-on-a-phone-and-a-small-screen.md).

## [2026-12-04] build | Brief 130: Ctrl+1 to 4 switch workspaces, full screen holds the keyboard, and a power menu

Ctrl+1…4 jump to a workspace, beside Ctrl+Alt+1…4: browsers don't reserve their tab-choosing keys, so a cancelled
keydown keeps them. A shortcut row can name a second binding (`alsoKeys`), which the list shows with "or" and a Linux
window gives up, so Ctrl+1…4 stay with the desktop there too. The desktop menu ends with Full screen (hidden where the
page can't go full screen), which asks for Chromium's keyboard lock so Ctrl+W and Alt+Tab reach the desktop. No page
ever sees the power button, so Ctrl+Alt+End (and Ctrl+Alt+Delete or a power key where a system passes one on) opens a
Power dialog holding Start's Cover screen and Log off, now one shared function. Walked in the dev container at 1280x800
and 390x844. The owner's checks in Chrome and Firefox are open. Ready for deploy. See
[briefs/done/130-ctrl-digit-switches-workspaces-and-a-power-menu.md](briefs/done/130-ctrl-digit-switches-workspaces-and-a-power-menu.md)
and [wiki/browser-key-limits.md](wiki/browser-key-limits.md).

## [2026-12-05] build | Brief 150: saving an emptied file works

Promoted from the todo on the owner's ask to take work from the backlog. `PUT /files/content` refused an empty
`content` (`@IsNotEmpty()` on `WriteContentDto`), so Notepad couldn't save an emptied note or make a blank one. The
decorator is gone from `content` only; a spec through the real `ValidationPipe` writes `""` over a file and as a new
one, and still refuses a missing or non-string `content`. Ready for deploy. See
[briefs/done/150-saving-an-emptied-file-works.md](briefs/done/150-saving-an-emptied-file-works.md).

## [2026-12-05] build | Brief 151: a menu row that opens a dialog keeps focus

Promoted from the todo on the owner's ask to take work from the backlog. A kit `ContextMenu` row that opened a dialog
lost the dialog's focus to the closing menu, so Rename and New each waited one task first. The root popup's
`finalFocus` now returns `false` and gives focus back a task later only if nothing has taken it; a submenu restores
focus only while it is still in the menu. Both waits are gone; `SHARED_KIT_VERSION` stays 1. Checked in jsdom (three
new tests, the first red on the old menu) and in headless Chromium against the old and new menu. Ready for deploy. See
[briefs/done/151-a-menu-row-that-opens-a-dialog-keeps-focus.md](briefs/done/151-a-menu-row-that-opens-a-dialog-keeps-focus.md).

## [2026-12-05] build | Brief 152: unslop the UI text and look

The owner approved [the unslop todo](todos/unslop-the-ui.md) with each owner call's recommendation. 103 word rows
(dashes out, one name per thing, `Could not` for `Failed to`) across the shell, the add-ons and the backend's messages;
Settings' install notes lose their left stripe and twelve add-on labels their tracked capitals. The calls: UK
`Minimise` and `Maximise`, sentence case in Code Editor's menus, contractions spelled out in error text, and the
start-up screen says `Checking your session.` Curly quotes, the empty-cell dash and the tracked heads stay.
[Brief 153](briefs/done/153-the-add-ons-text-reaches-11-px.md) is filed for the add-ons' 9 and 10 px text. Ready for
deploy. See [briefs/done/152-unslop-the-ui-text-and-look.md](briefs/done/152-unslop-the-ui-text-and-look.md).

## [2026-12-08] build | Brief 132: a dialog never runs off the screen
The kit's `Dialog` is capped to the screen (`100dvh` and `100vw` less 16 px, and the taskbar's height twice through
`--k-dialog-inset`), its body scrolls in a `ScrollArea` under a title band that stays, and Close is 44 px on a
touch-only screen. The shortcuts overlay, 1883 px tall at 390x844 with its title and Close off the screen, now fits at
five viewports and scrolls to its last row. The taskbar inset was not in the brief: the taskbar sits above dialogs and
covered the last row. `SHARED_KIT_VERSION` stays 1. Ready for deploy. See
[briefs/done/132-a-dialog-never-runs-off-the-screen.md](briefs/done/132-a-dialog-never-runs-off-the-screen.md).

## [2026-12-08] build | Brief 133: the file dialog fits a phone
The file dialog was a fixed 520x340 box, cut off on both sides at 390 and 360 px with Close and Save out of reach. Under
600 px it now fills the screen above the taskbar (places wrap above the list, the name field and Save at the foot),
from 600 px up it keeps its box, and on a touch-only screen its places, Up, rows, name field and Save are 44 px. A
Notepad Open from a subfolder and a Save into Pictures work by touch at 390x844 and 360x640. No kit change. Ready for
deploy. See [briefs/done/133-the-file-dialog-fits-a-phone.md](briefs/done/133-the-file-dialog-fits-a-phone.md).

## [2026-12-08] build | Brief 134: notifications open on the screen and take a finger
On a touch screen the notification panel's first open ran off the screen and widened the page (390x844 read 502 px).
The panel was a lazy part: React showed it at least 300 ms after the popover had placed the empty box, and a preload
did not change that, so the popover's panel now loads with the Tray. Under 600 px it is the kit's bottom sheet in a
layer that ends at the taskbar, its drawer code loaded on phones only. html and body clip overflow and body is
positioned; the clip alone did not stop an absolutely placed popup from widening the page. Remove shows at rest on a
touch-only screen and the panel's and toasts' controls are 44 px there; the toasts keep their stack. First load grows
4.7 kB gzip. An e2e spec failed 8 of 9 on the old code and passes. Ready for deploy. See
[briefs/done/134-notifications-and-toasts-on-a-touch-screen.md](briefs/done/134-notifications-and-toasts-on-a-touch-screen.md).

## [2026-12-08] build | Brief 135: Files on a phone
At 390 px the File Manager's places pane took 170 px, its list scrolled sideways and cut Modified, the toolbar ran
past the window at 360, and a row opened only on a double-click, with its verbs on hover. Under 600 px it is one pane
now: Places opens a bottom sheet with Home, Notes and the folder tree, a row shows the name over its size and date,
the toolbar keeps Places, Home, New Folder, Upload and Paste, and More holds Trash, Refresh, Show hidden files and the
view switch. The preview pane stays out of More, since it hides itself under 640 px. The phone's listing scrolls up
and down only: scrolling both ways, the icons view ran 3 px sideways at 390. On a touch-only screen a tap opens a row
and a long press selects it and opens its menu; a mouse works as before. Five new tests failed on the old code. Every
step was walked by touch at 390x844 and 360x640, with the tablet and the mouse unchanged but for the tap. Ready for
deploy. See [briefs/done/135-files-on-a-phone.md](briefs/done/135-files-on-a-phone.md).

## [2026-12-09] todo | Small-screen leftovers from briefs 132 to 135
The builders of briefs 132 to 135 noted seven things outside their briefs and left them alone. A selected folder's
icon vanishes in the File Manager, the shortcuts overlay's first row squeezes on a phone, Files' breadcrumb and search
are small on a phone, the icons view runs a few px sideways on the desktop, the file dialog is short on a touch tablet,
and the notification sheet has an empty row. The seventh is a measurement for the owner's call on phone toasts. See
[todos/small-screen-leftovers-from-briefs-132-135.md](todos/small-screen-leftovers-from-briefs-132-135.md).

## [2026-12-09] brief 136 | The phone desktop never scrolls sideways, and a long label fits
1.538.0 to 1.539.0, local commits, ready for deploy. With 36 desktop items and one pinned icon the phone grid counted its
rows without the pinned icon's cells and put the last icon in a fifth column, so the icon layer was 408 px wide at 390
and 360; it now adds rows (a new test failed on the old code, then passed) and the layer is 390 and 360 wide. The label
box was 76 px with 6 px padding, so "Minesweeper" broke as "Minesweep/er" at 390 and 1280; it is 80 px with 3 px padding
and each word is its own ellipsis box. 134's clip on html and body had already stopped the page itself from scrolling
sideways; only the icon layer did. Shots: os-briefs-2026-12-08/136/before-c and after2. See
[briefs/done/136-the-phone-desktop-never-scrolls-sideways.md](briefs/done/136-the-phone-desktop-never-scrolls-sideways.md).

## [2026-12-09] brief 137 | The phone's keyboard resizes the desktop, and the taskbar steps aside while typing
1.540.0 to 1.541.0, local commit, ready for test. The viewport tag takes `interactive-widget=resizes-content`; a
keyboard-state module (touch-only, a field focused, height over 150 px under the tallest at this width) makes
`taskbarHeight()` answer 0, hides the taskbar (not while Start is open) and drops the dialog inset. New tests failed on
the old code, then passed. Emulated 300 px shrink: a maximised Notepad ran 0-488 over the taskbar at 390x844 and now
runs 0-544; a mouse laptop is unchanged. Shots: os-briefs-2026-12-08/137/before and after. The real keyboard on the
owner's Android phone is not checked. See [briefs/done/137-the-phones-keyboard-resizes-the-desktop.md](briefs/done/137-the-phones-keyboard-resizes-the-desktop.md).

## [2026-12-09] brief 138 | The Terminal has a row of extra keys on a touch screen
1.542.0 to 1.543.0, local commit, ready for deploy. On a touch-only screen a row of 44 px keys sits under the
Terminal: Esc, Tab, a sticky Ctrl and Alt, the four arrows and Paste. Tapped keys go in through xterm's input; Ctrl and
Alt change the next key's bytes on the way to the PTY, while terminal replies and pastes pass untouched; a tap never
moves the focus. New tests failed on the old code, then passed. Walked by touch at 390x844 and 768x1024: Ctrl then c
stopped `sleep 30`, Tab completed, the up arrow recalled, Paste pasted. With a mouse nothing changes. Shots:
os-briefs-2026-12-08/138/before, after and walk2. A real phone keyboard is not checked. See
[briefs/done/138-the-terminal-has-extra-keys-on-a-phone.md](briefs/done/138-the-terminal-has-extra-keys-on-a-phone.md).

## [2026-12-09] brief 154 | A trashed dotfile can be restored and deleted behind the dot-path deny
1.545.0 to 1.546.0, local commit, ready for deploy. The Trash's restore and delete took the entry id in the URL path;
a trashed dotfile's id starts with a dot, which vps-deploy brief 55's Caddyfile answers with 404. Both are now POST
routes with the id in a JSON body (`files/trash/restore`, `files/trash/remove`), the old routes are gone and the File
Manager follows. The new spec failed on the old code, then passed; walked in the dev container. Owner step: `server`
before or with 55's Caddyfile. See [briefs/done/154-a-trashed-dotfile-can-be-restored-and-deleted-behind-the-dot-path-deny.md](briefs/done/154-a-trashed-dotfile-can-be-restored-and-deleted-behind-the-dot-path-deny.md).

## [2026-12-09] brief 139 | Sticky notes stay reachable on a small screen

1.548.0 to 1.549.0, local commits, ready for deploy. A note stored at x 900 was drawn there at every width, off the
screen at 1024 and below. It is now drawn through `fitToDesktop` (whole inside the desktop, the stored place kept), and
on a touch-only screen its header buttons and the Sticky Notes list's controls are 44 px, the list's shown at rest.
The new geometry cases failed first; walked in the dev container at four sizes. Owner step: `server`. See
[briefs/done/139-sticky-notes-stay-reachable-on-a-small-screen.md](briefs/done/139-sticky-notes-stay-reachable-on-a-small-screen.md).

## [2026-12-09] brief 141 | A touch tablet takes the touch sizes the phone has

1.551.0, local commit, ready for deploy. A touch tablet kept mouse sizes (taskbar buttons 32 px, pips 24, title-band
buttons 32x28, menu rows 27). A `touch:` variant (hover none, pointer coarse) in core's `index.css` now gives the
taskbar, pips, title band, Start's search and foot buttons and the kit's menu rows 44 px or more at any width; a mouse
screen and the phone layout are unchanged. New tests failed first; walked at 768x1024, 1024x768, 1280x800 and 390x844.
Owner step: `server`. See [briefs/done/141-a-touch-tablet-takes-the-touch-sizes.md](briefs/done/141-a-touch-tablet-takes-the-touch-sizes.md).

## [2026-12-09] brief 142 | The kit's controls and type grow on a touch screen, and a tap opens no tooltip

1.552.0 to 1.553.0, local commits, ready for deploy. On a touch-only screen the kit's `Button`, `Toggle` and `Tab` are at
least 44 px, an icon button 44x44 with its icon centred; a coarse pointer raises nano, micro and tiny text to 12 px; the
kit `Tooltip` opens on keyboard focus only while no touch or pen is in play, so Paint no longer opens with a tooltip over
its title band. System Monitor's End, Calendar's footer, Paint's tool column and Calculator's memory row make room. Nine
of ten new tests failed on the old code, then passed. Walked all 17 apps at 390x844 and 768x1024 by touch and 1280x800
with a mouse; kit `Input`, `Select`, `Checkbox` and Settings' radio cards stay under 44 px, asked on the board. Shots:
os-briefs-2026-12-08/142/before, final-acc and final. Owner steps: `server`, then kit:sync to 01d12239. See
[briefs/done/142-kit-controls-take-touch-sizes.md](briefs/done/142-kit-controls-take-touch-sizes.md).

## [2026-12-09] brief 140 | Paint fits a phone: the canvas fits the window and the colours fold away
Paint opens a canvas bigger than its window zoomed to fit (Fit in the zoom menu, 100% kept). Under 600 px the colours are
one swatch button with a popover, and fill, stroke size and zoom move into an Options popover so the toolbar is one row
of 44 px buttons; nothing scrolls sideways at 390 and 360. On a touch tablet the swatches are 44 px. Four new tests failed
on the old code. Walked by touch at 390x844 and with a mouse at 1280x800. Shots: os-briefs-2026-12-08/140. Owner step:
`server`. See [briefs/done/140-paint-fits-a-phone.md](briefs/done/140-paint-fits-a-phone.md).

## [2026-12-10] brief 143 | Widgets keep the type floor, find a free place, and can be removed by touch
1.558.0, local commit, ready for deploy. A widget added from the desktop menu goes to the first place no other widget
covers (`freePosition`), rows from the top and each row from the right margin rather than the brief's left, since from
the left the first widget sat on the icons at every width. The three widgets' text is at `text-label`, and on a
touch-only screen Remove is a chip on the widget's corner with a 44 px target, shown at rest. New tests failed on the
old code, then passed. Walked with three widgets at 1280x800, 768x1024 and 390x844: no overlap (three overlapped
before), nothing under 11 px, a tap removed one. Shots: `scratchpad/shots/143/`. brief-board was not updated: it is not
installed in this session. Owner step: `server`. See
[briefs/done/143-widgets-on-every-screen.md](briefs/done/143-widgets-on-every-screen.md).

## [2026-12-10] brief 144 | Clock's Remove shows on a touch screen
1.560.0, local commit, ready for deploy. A world clock's and an alarm's Remove showed only on hover; on a touch-only
screen both now show at rest and are 44 px, through one class string the two tabs share. The new test failed without
the touch classes. Walked by touch at 390x844 and 768x1024: a tap removed a city and an alarm; with a mouse at 1280x800
nothing changed. Shots: `scratchpad/shots/144/`. brief-board was not updated: it is not installed in this session.
Owner step: `server`. See [briefs/done/144-clock-on-a-touch-screen.md](briefs/done/144-clock-on-a-touch-screen.md).

## [2026-12-10] brief 145 | The task strip keeps the current task in view and shows where it is cut
1.562.0, local commit, ready for deploy, one acceptance line not met. Whenever focus moves or a task comes or goes, the
strip scrolls the focused window's task whole into view (`taskStrip.ts`), and each cut end fades with the house
`mask-image` fade. New tests failed on the old code, then passed. Walked with four windows: whole at 390x844 after focus
moves either way, unchanged at 1280x800. At 360x640 and 768x1024 the strip is narrower than one task (35 px; 36 to 43
px since the tablet's 44 px pips), so the task is centred, not whole; widening it changes the approved taskbar, so it
is left for the owner's call 1 in [todos/small-screen-leftovers-from-briefs-143-153.md](todos/small-screen-leftovers-from-briefs-143-153.md).
Shots: `scratchpad/shots/145/`. brief-board was not updated: it is not installed in this session. Owner step: `server`.
See [briefs/done/145-the-task-strip-keeps-the-current-task-in-view.md](briefs/done/145-the-task-strip-keeps-the-current-task-in-view.md).

## [2026-12-10] brief 146 | Calculator's keypad fills the window
1.564.0, local commit, ready for deploy. Under 600 px the display keeps the height its value needs and every key row of
Basic, Sci and Prog grows by the same share, never below its keys' own height, with centred labels; Conv has no
keypad. Wider screens keep today's layout, so the 340x560 window at 1280 is unchanged. A new e2e spec failed on both
phones without the change. Walked: digit keys at 390x844 went from 44 px to 114, 72 and 83; at 360x640 to 74, 50 and
54; 28 px at 1280 as before. Shots: `scratchpad/shots/146/`. brief-board was not updated: it is not installed in this
session. Owner step: `server`. See [briefs/done/146-calculators-keypad-fills-the-window.md](briefs/done/146-calculators-keypad-fills-the-window.md).

## [2026-12-10] brief 147 | The cover screen's buttons take a finger
1.566.0, local commit, ready for deploy. Uncover is sign-in's primary button, sharing its classes: 44 px, 48 px on a
phone (the brief said 48 everywhere, but Sign in is 44 from 600 px up, and the decision is to match it). "Log off
instead" is a 44 px row on a touch-only screen. A new test failed on the old screen. Walked at 1280x800, 768x1024 and
390x844: Uncover went from 28 to 44 px and from 44 to 48, Log off from 16 to 44 on touch. Shots:
`scratchpad/shots/147/`. brief-board was not updated: it is not installed in this session. Owner step: `server`. See
[briefs/done/147-the-cover-screen-on-touch.md](briefs/done/147-the-cover-screen-on-touch.md).

## [2026-12-10] brief 148 | The palette's rows take a finger and a long path stays in its row
1.568.0, local commit, ready for deploy. A result's name and path end in an ellipsis inside the row, so a deep file no
longer makes the results scroll sideways (943 px in 354 at 390, now none at every size walked). Rows and the field are
44 px on a touch-only screen, and the field takes its band's full height. The lines use a tight leading, since the
ellipsis clipped a "y" at a leading of 1 (recorded in ui-conventions rule 19). A jsdom test and a new e2e spec (the
files search stubbed with a 200-character path) failed on the old palette. Shots: `scratchpad/shots/148/`.
brief-board was not updated: it is not installed in this session. Owner step: `server`. See
[briefs/done/148-the-palette-on-touch.md](briefs/done/148-the-palette-on-touch.md).

## [2026-12-10] brief 149 | Alt+Tab wraps its windows into rows
1.570.0, local commit, ready for deploy. The switcher is a grid of as many 120 px columns as fit in 80% of the
screen, the box no wider than its columns, so the cells wrap into rows and never scroll sideways; a short screen
scrolls the rows down with the selected cell in view. With six windows: three rows at 390 and 360, two at 768, one at
1280, every cell in view (before: 772 px of cells in 310 at 390 and in 612 at 768). jsdom tests and a new e2e spec
failed on the old switcher. Shots: `scratchpad/shots/149/`. brief-board was not updated: it is not installed in this
session. Owner step: `server`. See [briefs/done/149-alt-tab-wraps.md](briefs/done/149-alt-tab-wraps.md).

## [2026-12-10] brief 153 | The add-ons' text reaches 11 px
1.572.0, local commit, ready for deploy. `text-micro` and `text-tiny` became `text-label` on 63 lines in 30 files
across 12 add-ons, so no add-on draws text under 11 px on a desktop (a touch screen already drew them at 12). Two rows
were fixed by their layout: the media player's time labels take `min-w-9`, and Clock's tab badge `min-h-3.5`. Walked
every affected screen at 1280 and 390, before and after, with an overflow detector: nothing new overflows, nothing is
clipped. The tokens stay for marketplace apps. Shots: `scratchpad/shots/153/`. brief-board was not updated: it is not
installed in this session. Owner step: `server`. See
[briefs/done/153-the-add-ons-text-reaches-11-px.md](briefs/done/153-the-add-ons-text-reaches-11-px.md).

## [2026-12-11] brief 155 | The taskbar's buttons are 44 px wide under 380 px
1.575.0, local commit, ready for deploy. The 44 px width under 380 px never applied because `phone:` out-ranked it; it is
now `phone:max-[380px]:w-[44px]` on six lines. At 360 every taskbar button is 44 px wide and the task strip gains 16 px;
390 and 1280 are unchanged. A new e2e width check failed first. Owner step: `server`. See
[briefs/done/155-the-taskbar-is-44-px-wide-under-380-px.md](briefs/done/155-the-taskbar-is-44-px-wide-under-380-px.md).

## [2026-12-11] brief 156 | A selected folder keeps its icon
1.578.0, local commit, ready for deploy. A selected folder's icon was the row's own colour (1.0:1); on a selected row it
now takes `text-on-primary-container` in the list, grid, search results, tree and Places sheet (5.4 to 8.0:1 in the three
looks). A new test failed first. Owner step: push imbatranim-apps to afd1bcc, then `server`. See
[briefs/done/156-a-selected-folder-keeps-its-icon.md](briefs/done/156-a-selected-folder-keeps-its-icon.md).

## [2026-12-11] brief 157 | Three small bugs: the sheet's empty row, an armed key after a failed paste, an icon under a pinned one
1.580.0, local commits, ready for deploy. The phone's notification sheet keeps its toolbar in the title row (new
`BottomSheet` `actions` slot); a failed clipboard read lets go of an armed Ctrl or Alt in the Terminal; a pin reruns the
desktop's auto-placement. Three new tests failed first. Owner steps: push imbatranim-apps to afd1bcc, kit:sync from
d14d7f5e, then `server`. See [briefs/done/157-three-small-screen-bugs-the-sheet-row-the-armed-key-and-the-pinned-icon.md](briefs/done/157-three-small-screen-bugs-the-sheet-row-the-armed-key-and-the-pinned-icon.md).

## [2026-12-11] brief 158 | The shortcuts overlay's first row fits a phone, and the file dialog grows on a touch tablet
1.582.0, local commits, ready for deploy. A shortcut row puts its key badges under the description when they don't fit
beside it; the file dialog takes up to 60% of the viewport height on touch-only screens (never under 340 px). Two new
e2e specs failed first. Owner steps: push imbatranim-apps to afd1bcc, kit:sync from d14d7f5e if not done, then `server`.
See [briefs/done/158-the-shortcuts-overlay-row-and-the-touch-tablet-file-dialog.md](briefs/done/158-the-shortcuts-overlay-row-and-the-touch-tablet-file-dialog.md).

## [2026-12-11] brief 159 | Files on a phone keeps its crumbs whole and touch-sized
1.585.0, local commits, ready for deploy. The crumb row scrolls sideways with whole names and ends on the current folder;
crumbs, search and its toggle are 44 px on touch; the Places sheet scrolls the open folder into view. New e2e failed
first. Owner steps: push imbatranim-apps to afd1bcc, kit:sync from d14d7f5e if not done, then `server`.
See [briefs/done/159-files-on-a-phone-keeps-crumbs-whole-and-touch-sized.md](briefs/done/159-files-on-a-phone-keeps-crumbs-whole-and-touch-sized.md).

## [2026-12-11] brief 160 | The kit's form controls take the 44 px touch floor
1.588.0, local commit, ready for deploy. `Input`, the `Select` trigger and Settings' Mode and Accent cards are 44 px on
touch, and `Checkbox` has a 44x44 hit area around a 20 px box; mouse sizes unchanged. Four new tests failed first. Owner
steps: push imbatranim-apps to afd1bcc, `kit:sync` to `37d1bbeb`, then `server`. See
[briefs/done/160-the-kits-form-controls-take-the-touch-floor.md](briefs/done/160-the-kits-form-controls-take-the-touch-floor.md).

## [2026-12-11] brief 161 | The Files icons view never scrolls sideways
1.591.0, local commits, ready for deploy. `gridColumns` leaves room for the grid's 8 px padding and the column count
follows the scroller's own width, so no window width runs the icons view sideways. New unit test and e2e failed first.
Owner steps: push imbatranim-apps to afd1bcc, `kit:sync` to `37d1bbeb` if not done, then `server`. See
[briefs/done/161-the-icons-view-never-scrolls-sideways.md](briefs/done/161-the-icons-view-never-scrolls-sideways.md).

## [2026-12-11] brief 162 | One touch-only query, in the kit

1.594.0, local commits, ready for deploy. The kit exports `TOUCH_ONLY` and `useTouchOnly()`; core, the File Manager,
the Terminal and the kit's Tooltip use them and the four copies are gone. `SHARED_KIT_VERSION` stays 1 (a new export).
Owner steps: push imbatranim-apps to afd1bcc, `kit:sync` to `1ef946df`, then `server`. See
[briefs/done/162-one-touch-only-query-in-the-kit.md](briefs/done/162-one-touch-only-query-in-the-kit.md).

## [2026-12-11] brief 163 | Five hand-rolled controls take the touch floor

1.597.0, local commits, ready for deploy. Calendar's view switch, Notepad's new-file link, Snipping Tool's rows,
System Log's rows and Settings' find field reach 44 px on touch; mouse sizes unchanged. Owner steps: push
imbatranim-apps to afd1bcc, `kit:sync` to `1ef946df` if not done, then `server`. See
[briefs/done/163-five-hand-rolled-controls-take-the-touch-floor.md](briefs/done/163-five-hand-rolled-controls-take-the-touch-floor.md).

## [2026-12-11] brief 164 | Four more hand-rolled controls take the touch floor

1.600.0, local commits, ready for deploy. System Monitor's tabs and filter, the Code Editor's menu buttons and the Terminal's
extra keys reach 44 px on touch (the keys row scrolls sideways); mouse sizes unchanged. Owner steps: push
imbatranim-apps to afd1bcc, `kit:sync` to `1ef946df` if not done, then `server`. See
[briefs/done/164-four-more-hand-rolled-controls-take-the-touch-floor.md](briefs/done/164-four-more-hand-rolled-controls-take-the-touch-floor.md).

## [2026-12-11] decision | On touch-only screens the desktop follows phone and tablet conventions

The owner answered the six calls of the phone and small-screen walk (calls 2 to 6 and the folder-icon shade became
briefs 166 and 167; call 1, a windows button with a sheet, is answered but unspecified because no screen now matches its
trigger). Calls 3 and 4 revisit the 2026-11-13 phone taskbar approval: one workspace button on a touch tablet, windows
maximised on a touch-only screen, plus one toast at a time on a phone. The layout stays. Rejected alternatives and the
reason are in [wiki/decisions-touch-screens.md](wiki/decisions-touch-screens.md). See
[briefs/done/166-the-touch-shell-one-toast-one-workspace-button-windows-maximised.md](briefs/done/166-the-touch-shell-one-toast-one-workspace-button-windows-maximised.md)
and
[briefs/done/167-the-apps-on-a-phone-code-editor-hands-over-calendar-opens-on-agenda-folder-icons-and-system-log.md](briefs/done/167-the-apps-on-a-phone-code-editor-hands-over-calendar-opens-on-agenda-folder-icons-and-system-log.md).

## [2026-12-11] done | Brief 165: dependency install scripts run only when approved

d9445250. house-style 1.7.0: `npm ci` fails on an install script `package.json` has not reviewed. root: approved `better-sqlite3@12.11.1`, `node-pty@1.1.0`; denied `@mercuryworkshop/scramjet`, `@swc/core`, `bufferutil`, `core-js`, `unrs-resolver`. The old list of eight approvals is gone: only `better-sqlite3` and `node-pty` need their script, and both load after the install. See [the brief](briefs/done/165-house-style-1-7-0-install-scripts-run-only-when-approved.md).

## [2026-12-11] done | Brief 167: the apps on a phone

ca67db40. The Code Editor hands text files to Notepad, Calendar opens on Agenda, folder icons take the strong accent, and System Log keeps its time on one line. See [the brief](briefs/done/167-the-apps-on-a-phone-code-editor-hands-over-calendar-opens-on-agenda-folder-icons-and-system-log.md).

## [2026-12-11] done | Brief 166: the touch shell

f148281a. A phone shows one toast at a time; on any touch-only screen the four workspace pips fold into one button and windows open maximised, with Restore kept from 600 px up. See [the brief](briefs/done/166-the-touch-shell-one-toast-one-workspace-button-windows-maximised.md).

## [2026-12-12] maintenance | The small-screen leftovers of briefs 143 to 153 close

Their last open item, the task strip on a phone, became brief 168 the same day, so the todo is promoted.

## [2026-12-12] todo | Briefs 169 and 170 filed: the dependency audit

The owner asked for an audit of every dependency, not only npm's, with upgrades where there is a known fault, the end of support or a fix we need. [169](briefs/done/169-security-updates-uploads-live-connections-node-24-24-0-and-the-wayland-host.md): security updates: uploads, live connections, Node 24.24.0 and the Wayland host. [170](briefs/done/170-the-linux-apps-move-to-nixos-26-11-before-26-05-ends.md): the Linux apps move to NixOS 26.11 before 26.05 ends. Nothing was installed or changed here.

## [2026-12-12] todo | Brief 171 filed: Node 26.15.0 and npm 11.21.3

The owner asked to move every repo to Node 26, and npm with it. [Brief 171](briefs/done/171-node-26-15-0-and-npm-11-21-3-in-the-image-and-locally.md) has the files and the versions; it comes after Brief 169. npm 11.21.3 comes with Node 26, and npm 12 waits for Node 27. In a trial run in a container, 321 web tests failed over Node's own `localStorage`; the brief has the cure. The trial also found a file that an unpack can leave open, which Node 26 makes an error; the brief closes it. No code or version changed here.

## [2026-12-14] done | Brief 169: security updates, uploads, live connections, Node 24.24.0 and the Wayland host

6b98c83b, 8970c693, 69eb405e, 0a9b1d2d. house-style 1.9.0; `multer` 2.5.0 through `@nestjs/platform-express` 11.2.12, `ws` 8.23.2, `better-sqlite3` 13.2.0 with its install script denied, `serde_json` 1.0.157 in the Wayland host, Node 24.24.0 in the image. The image strip now keeps better-sqlite3's `linuxmusl-x64.node`. `npm audit` went from 75 to 4: typedoc 0.28.20 can't take minimatch 11, so `minimatch` and `typedoc` stay beside `dompurify` and `monaco-editor`, all four accepted in [wiki/decisions-house-style.md](wiki/decisions-house-style.md), with [a todo](todos/typedoc-keeps-minimatch-10.md) for the way out. Ready for deploy, once with Briefs 171 and 170. See [the brief](briefs/done/169-security-updates-uploads-live-connections-node-24-24-0-and-the-wayland-host.md).

## [2026-12-14] done | Brief 171: Node 26.15.0 and npm 11.21.3, in the image and locally

afa66479, 6c484b58, 44b5b684, b3cf24bf, fdf9da84, a93cedf2, a1cc20b4. Node 26.15.0 in `.nvmrc` and the image, `engines` `node >=26` and `npm >=11.21.3`, `packageManager` `npm@11.21.3`, `@types/node` 26.6.12 in the backend and the desktop. The image's tag is `node:26.15.0-alpine3.24`, and the Wayland host builds on `rust:1.97-alpine3.24`: Alpine 3.25's nix package needs a `liblowdown` soname 3.25 doesn't ship. Core's and the REPL's Vitest configs turn Node's own `localStorage` off; `extractLone` closes its writer. The ISO notes name 3.22's Node 23.11.1, and [a todo](todos/the-kiosk-iso-moves-to-alpine-3-24.md) moves the ISO to Alpine 3.24. In the rebuilt dev container the full check passed with the same 3545 tests as Brief 169, with no open file handle; the gate needed four adjustments there, listed in the brief. A Terminal took input and the desktop's live connections held for a minute. Ready for deploy, once with Briefs 169 and 170. See [the brief](briefs/done/171-node-26-15-0-and-npm-11-21-3-in-the-image-and-locally.md).

## [2026-12-14] done | Brief 170: the Linux apps move to NixOS 26.11

0f6e67ec. The pin is `nixos-26.11.2320.ff8c1669a92f`, the newest 26.11 snapshot that day: Firefox 162.0, GIMP 3.2.8, LibreOffice 26.8.3.1, Xwayland 24.1.15. In the dev container, on the kept `/nix` volume, the three apps installed on 26.05 moved to 26.11 through Settings → Updates in 8 min 24 s (1,488 MiB received, Nix at 754 MiB RSS); `/nix` went from 4.21 GiB to 8.66 GiB during the move and 4.90 GiB after Free space. Each app opened, took the keyboard, opened and saved a file and closed; Firefox played a video and printed to PDF. Firefox and Writer together use 0.5% more memory. A 26.11 image pin beat a pin moved to 26.05.15885 at the next start. Boot rebuilds nothing, so installed apps stay on 26.05 until an Update or Upgrade from Settings; the owner's question on the ticket asks whether that should change. Ready for deploy, once with Briefs 169 and 171. See [the brief](briefs/done/170-the-linux-apps-move-to-nixos-26-11-before-26-05-ends.md).

## [2026-12-15] todo | Briefs 172 and 173 filed: every app's version, and a rebuild after a newer image pin

Promoted from the two todos of Brief 170's walk. [Brief 172](briefs/done/172-the-linux-apps-pane-reads-every-apps-version.md) reads the version from every store path of a profile element, so GIMP and LibreOffice show theirs. [Brief 173](briefs/done/173-updates-rebuilds-the-apps-a-newer-image-pin-left-behind.md) adds a Rebuild offer to Settings → Updates when the installed apps were built from an older commit than the current pin, asks for the Linux apps to be closed first, re-slots a stale Upgrade of the current release as the Update, and stops the README naming releases. Both deploy with `node cli.ts imbatranim-os server`.

## [2026-12-15] decision | No ISO: imbatranimOS is a server on a host OS

Asked whether to move the kiosk ISO to Alpine 3.24 now, the owner answered that the kiosk is no longer supported. imbatranimOS is a server installed on an existing OS, in a container for now (natively later), under an unprivileged system user, with its own app suite as today; its frontend is a browser on another device or on the host itself. This revisits the 2026-10-04 entry that turned the ISO into a server installer: no ISO is planned at all. Recorded in [decisions-estate-era.md](wiki/decisions-estate-era.md); the todo [the-kiosk-iso-moves-to-alpine-3-24](todos/the-kiosk-iso-moves-to-alpine-3-24.md) is dropped.

## [2026-12-15] todo | Brief 174 filed: the kiosk ISO and its notes go

After the decision above, the owner chose to remove `iso/` rather than keep it as a record. [Brief 174](briefs/done/174-the-kiosk-iso-and-its-notes-go.md) deletes the folder and its two ignore entries, rewords the docs, the Dockerfile comment, four code comments and the Alt+Tab shortcut note that name the kiosk, and adds a short "Where it runs" to the getting-started guide. Deploys with `node cli.ts imbatranim-os server`.

## [2026-12-15] todo | Brief 175 filed: the docs site drops TypeDoc

Promoted from the todo of 2026-12-14. typedoc 0.28.20 run on minimatch 11.0.13 against this repo's settings failed the same day (`mini.matchOne is not a function`: its own glob calls it on every subfolder), no minimatch 10.x has the fixes, and nothing more widely used replaces it. Asked, the owner chose to drop typedoc and the core reference (rejected: waiting for a typedoc release); the backend reference (Compodoc) stays. With typedoc gone, `eslint-plugin-import-x`'s minimatch moves to 11, and `npm audit` lists only DOMPurify inside Monaco. See [the brief](briefs/done/175-the-docs-site-drops-typedoc.md).

## [2026-12-15] done | Brief 172: the Linux apps pane reads every app's version

`parseProfileList` now reads every store path of a profile element, drops the hash and an output suffix and prefers the package's own path, so GIMP (`-man` first) and LibreOffice (`-wrapped`) show a version like Firefox. Built in f247e16d (1.638.0), three spec cases (backend 1178 to 1181). Settings → Linux apps in the dev container shows firefox 162.0, gimp 3.2.8, libreoffice 26.8.3.1. Ready for deploy with `node cli.ts imbatranim-os server`, together with 174 and 175. See [the brief](briefs/done/172-the-linux-apps-pane-reads-every-apps-version.md).

## [2026-12-15] done | Brief 174: the kiosk ISO and its notes go

`iso/` is deleted with its two ignore entries. The docs, the Dockerfile comment, four code comments, the kit's comment and the Alt+Tab shortcut note no longer name the kiosk or the server ISO, and getting-started has a short "Where it runs". The routing table and `status.md` stopped pointing at `iso/` too. Built in ab9594c9 (1.639.0); dated history keeps its words. Ready for deploy with `node cli.ts imbatranim-os server`, together with 172 and 175. See [the brief](briefs/done/174-the-kiosk-iso-and-its-notes-go.md).

## [2026-12-15] done | Brief 175: the docs site drops TypeDoc

typedoc, `ref:core` and `typedoc.json` are gone, and the docs pages and README name Compodoc alone; the generated core reference at `/reference/core/` no longer exists. `npm update minimatch` moved `eslint-plugin-import-x` to minimatch 11 on its own (no override), and `npm audit` lists only DOMPurify inside Monaco. Built in ca76e446 (1.640.0). One shared gate for 172, 174 and 175 passed in the dev container: 3548 tests, against 3545 (172's three). vps-deploy's stack description still says TypeDoc: the controller edits it. Ready for deploy with `node cli.ts imbatranim-os server`. See [the brief](briefs/done/175-the-docs-site-drops-typedoc.md).

## [2026-12-15] done | Brief 168: the windows sheet on a phone

On a phone (touch-only and under 600 px) a windows button with the open-window count replaces the task strip and opens a bottom sheet listing the windows, most recently focused first: a tap focuses (restoring if minimised), the 44 px close goes through the window's own close path, and a window that asks before closing closes the sheet so its question shows. A touch tablet and a narrow mouse window keep the strip. Built in 437216ee and 7ce674c4 (1.645.0, 1.646.0); core tests 975 to 986, 3548 to 3559 in all. Ready for deploy with `node cli.ts imbatranim-os server`, together with 172, 174 and 175. See [the brief](briefs/done/168-the-windows-sheet-on-a-phone.md).

## [2026-12-16] done | Brief 173: Updates rebuilds the apps a newer image pin left behind

`nix profile list --json` locks each element to `github:NixOS/nixpkgs/<commit>?narHash=…`, and `parseProfileList` now keeps that commit. When an installed app was built from another commit than the current pin's, Settings → Updates offers Rebuild first, from each app's installed version to the pin's. It runs the step Update and Upgrade run, onto the pin the desktop has, moves neither the registry nor `pins.json`, and deletes the builds it replaced, keeping Go back's generation. All three dialogs ask for the Linux apps to be closed first. A stored Upgrade of the release the desktop has reached is offered as the Update. In the dev container, apps on 26.05.13446 under the 26.11.2320 pin showed firefox 159.0 → 162.0, gimp 3.0.8 → 3.2.8 and libreoffice 25.8.5.2 → 26.8.3.1. The rebuild took 180 s and received 1,298 MiB, with Nix peaking at 739 MiB RSS, and the offer was gone afterwards. Built in f84de523, 1364d3ec, 58357cf0 and 685cc6f7 (1.648.0 to 1.651.0); tests 3559 to 3570. Ready for deploy with `node cli.ts imbatranim-os all` (after `npm run docs --workspace apps/docs`), together with 168, 172, 174 and 175. See [the brief](briefs/done/173-updates-rebuilds-the-apps-a-newer-image-pin-left-behind.md).

## [2026-12-20] todo | Brief 176 filed: Update and Upgrade count from the installed versions

Promoted from the todo of 2026-12-16 in the backlog grill of 2026-12-20. Update and Upgrade take "from" off each installed app's version, as Rebuild does, so all three offers count the same way; the done-job titles read "NixOS 26.11, build 2320 (…)" as the pane does; the Rebuild's clean-up keeps the previous pin's generations only while Go back can use them. See [the brief](briefs/done/176-update-and-upgrade-count-from-the-installed-versions.md).

## [2026-12-20] todo | Brief 177 filed: the windows sheet opens the task menu

Promoted from the todo of 2026-12-15 in the backlog grill of 2026-12-20. Asked how a phone reaches the task menu, the owner chose both ways in: a ⋮ button on each windows sheet row and a long-press on the row (rejected: either one alone). Both open the strip's `TaskbarContextMenu`, built from one helper the strip and the sheet share. See [the brief](briefs/done/177-the-windows-sheet-opens-the-task-menu.md).

## [2026-12-20] done | Brief 176: Update and Upgrade count from the installed versions

Update and Upgrade list each Linux app from its installed version, as Rebuild does, so an app an older pin built shows the whole change it will get. A finished job's title reads "Rebuilt on NixOS 26.11, build 2320 (c56a87d8)" (and Back on, Now on) through the new `snapshotName()`. The Rebuild deletes the previous pin's generation when Go back can't use it. Built in `c4f6d92` (1.661.0); tests +8. No dev container in this session, so no Updates screenshot; the tests cover the rows and titles. Ready for deploy with `node cli.ts imbatranim-os server`, together with 177. See [the brief](briefs/done/176-update-and-upgrade-count-from-the-installed-versions.md).

## [2026-12-20] done | Brief 177: the windows sheet opens the task menu

Each windows sheet row opens the task strip's menu from a ⋮ button or a long-press, through one `useTaskMenu()` hook the strip shares. Close, minimise and move keep the sheet open; maximise, restore and a launcher action close it. Moving a window also switches the desktop to that workspace, so the sheet follows. Built in `44d5b62` (1.662.0); tests +4. Checked at Pixel 7 and 360 by 800 in Apricot light and Classic dark on Vite's dev server with a mocked `/api`: titles in full, the menu on screen from the last row. Ready for deploy with `node cli.ts imbatranim-os server`, together with 176. See [the brief](briefs/done/177-the-windows-sheet-opens-the-task-menu.md).

## [2026-12-20] research | Brief 131: app icon practice, a DESIGN.md and the 17 icons drawn to it

The owner found batch 1's four icons too different from each other, with too much personality and too little contrast in places. They liked Terminal and the ideas behind File Manager and Notepad. Sources from GNOME, KDE, Papirus, Yaru, elementary, Haiku, Tango, the Windows 7 guide, Microsoft, Apple, Material, WCAG and NN/g agree: one construction for the whole set, with the object, the silhouette and the hue varying per app. Those findings are in [research-app-icons.md](wiki/research-app-icons.md). `design/icon-pack/DESIGN.md` sets the construction: a tile at one tone per look, one paper or screen figure, and marks in one colour on the figure. It also sets contrast floors (3:1, 3:1, 4.5:1) that every look passes. All 17 icons are drawn to it in `design/icon-pack/tools/`, with sheets in four looks. The tiles move from the pastels to mid tones of the same hues. The kit and the desktop are unchanged until the owner approves the look. See [the brief](briefs/done/131-an-icon-pack-for-the-built-in-apps.md).

## [2026-12-20] todo | Brief 178 filed: research the icon pack as a freedesktop icon theme

The owner asked for research on how existing Linux community icon themes could work in the OS, and settled that the OS's own pack takes the same format as a Unix icon theme (an `index.theme`, the spec's directories, standard names), so the two can stand in for each other. The brief asks how a static theme keeps the pack's theme-and-mode colouring, which community themes fit (licence, store size, coverage), how the backend and the web app would look icons up and draw untrusted SVGs safely, and how far a theme reaches: launchers, Files, and inside Linux apps' windows. Research only. See [the brief](briefs/done/178-research-the-icon-pack-as-a-freedesktop-icon-theme.md).

## [2026-12-20] done | Brief 131: the built-in apps' icon pack

The owner approved the look of the 17 icons drawn to `design/icon-pack/DESIGN.md`, with the tiles at mid tones rather than the pastels of their 2026-12-02 answer. The kit now has a component for each app, and every built-in manifest names its own. The four theme blocks in `index.css` carry the pack's tokens. The desktop and Start draw each icon as its own tile, with the selection outside it, and the contrast test holds DESIGN.md's floors in all four looks. The pack adds 8.1 KB to the kit's chunk (1.0 KB gzipped). Built in `ae1c31a` (1.666.0); imbatranim-apps syncs the kit to it. [decisions-themes.md](wiki/decisions-themes.md) records the revisit, which overrides the 2026-11-13 ruling 2. The iPhone corner check and the deploy are the owner's. See [the brief](briefs/done/131-an-icon-pack-for-the-built-in-apps.md).

## [2026-12-21] research | Brief 178: the icon pack as a freedesktop icon theme, and community themes

Our pack fits the Icon Theme Specification as one static theme per look (Apricot light, Apricot dark, Classic; Classic dark links Classic), generated from `pack.mjs`: an `index.theme`, one `scalable/apps` folder, the spec's names where they exist and role aliases as symlinks, 25 KB for all of them. GTK 3.24.52 resolved every name and `gtk-update-icon-cache` validated the scratch themes. Colours stay baked in per look: `var()` fills only show their fallback in a file renderer, and GTK's symbolic icons turn every app into a one-colour blob. Ten nixpkgs themes were measured at the pin: Papirus, Tela, Numix Circle, Fluent and WhiteSur carry 14 of the 17 built-ins by role name (17 if Paint, Diff and Code Editor borrow KolourPaint's, Meld's and Builder's icons) and all 17 Linux app entries the OS has run, but Papirus's closure is 1 GB (it pulls Qt), Fluent's 35 MB and WhiteSur's 49 MB; Adwaita 51 has no colour app icons at all. Under the Wayland host a GTK 3 app ignores `settings.ini` while GSettings schemas are present; `GSETTINGS_BACKEND=keyfile` with the keyfile's `icon-theme` worked. Community themes stay opt-in from nixpkgs, drawn only as `<img>`, never inlined. Five todos filed; three taste calls wait on the board ticket. Page: [research-linux-icon-themes.md](wiki/research-linux-icon-themes.md); sheet: `design/icon-pack/sheets/theme-lookup-2026-12-21.png`.

## [2026-12-21] done | Brief 178: research the icon pack as a freedesktop icon theme

Research only, nothing to deploy: [research-linux-icon-themes.md](wiki/research-linux-icon-themes.md) and the sheet `design/icon-pack/sheets/theme-lookup-2026-12-21.png`, in `95857c30` and `b516f8ff` (1.669.0). Five todos carry the follow-ups: the pack as three static themes, Linux apps following the theme through a GSettings keyfile and the toolkits' settings files, the backend's lookup through a theme with the untrusted-SVG rules, Settings offering community themes from nixpkgs, and Files' places and file types. Three taste calls wait on the board ticket: what Paint, Diff and Code Editor show under a community theme, which themes to offer and the fallback, and download or ship. See [the brief](briefs/done/178-research-the-icon-pack-as-a-freedesktop-icon-theme.md).

## [2026-12-22] done | Brief 179: house-style 1.10.0, the vendored check runner

`npm run check` calls `vendor/house-style/bin/check.mjs` and the repo's identical copy is gone, in `c7e679f2` (1.671.0); nothing deploys. In the dev container every step but `test` passed in each of three full runs; the tests failed on load, a different set each time, and passed when rerun (3694 of 3695 one task at a time, the last file then alone). See [the brief](briefs/done/179-house-style-1-10-0-the-vendored-check-runner.md).

## [2026-12-22] todo | Tests that fail when the machine is busy

Brief 179's gate exited 0 in one run on a quiet machine. The tests that failed under load are captured in [a todo](todos/tests-that-fail-when-the-machine-is-busy.md).

## [2026-12-22] security | Vite 8.3.8

From 8.3.5; core's range is `^8.3.8`. GHSA-p4f5-76q4-ffq7 (critical): a dev server reachable from the network could be made to run code. `npm run dev` listens on every address, so this repo was open to it while the dev container ran. The dev image was rebuilt and serves the desktop on 8.3.8; the full `npm run check` passes in it in one run, and so does core's build. Nothing deploys: the image that ships holds no Vite.

## [2026-12-22] todo | Brief 180 filed: a checked model of app installs and terminal sessions, and charts of the main flows

My-personal-skills read this repo for code whose steps can happen in more than one order. What qualifies: installing and removing an app and terminal sessions. The reading left one suspicion, none run yet. The brief also asks for `docs/user-flows.md` and takes house-style 1.11.0. See [the brief](briefs/done/180-a-checked-model-of-app-installs-and-terminal-sessions.md).

## [2026-12-22] maintenance | The README and docs match what a fresh install does

Six of the seven places that presentation-sites 47's trial run of 2026-12-18 found wrong. The clone line carries the real public address (the owner's choice: the command has to run as printed). "From anywhere" and the LAN lines now say the compose file publishes on `127.0.0.1` only, and what to change. The image is 338 MB and uses 121 MiB at rest, the Terminal's prompt is bash's, and Hollow is in the README's list. The phone caption's "three-column grid" stays: it describes the picture above it, which was taken on a shorter screen.

## [2026-12-22] todo | Briefs 181 to 188 filed: an improvements sweep

Agents read this repo on 2026-12-22 for faults, dead code and structure, and each finding was read again in the code
before it became a brief. Nothing was built.

- [Brief 181](briefs/done/181-restoring-a-backup-keeps-what-came-after-it.md), Restoring a backup keeps what came
  after it: a restore deleted newer files, the Trash, the browser's key and the installed apps.
- [Brief 182](briefs/done/182-git-works-in-a-folder-inside-a-repository.md), Git works in a folder inside a
  repository: stage, discard and diff failed when a subfolder was opened.
- [Brief 183](briefs/done/183-two-windows-share-one-app-server.md), Two windows share one app server: two requests at
  once started two servers, and one never stopped.
- [Brief 184](briefs/done/184-a-restored-file-keeps-its-extension.md), A restored file keeps its extension:
  `photo.png` came back as `photo.png-restored-1`.
- [Brief 185](briefs/done/185-a-file-named-with-a-dash-can-be-compressed.md), A file named with a dash can be
  compressed: tar read the name as an option.
- [Brief 186](briefs/done/186-the-backend-has-no-import-cycles.md), The backend has no import cycles: six files in a
  knot come apart, and the check is an error outside core.
- [Brief 187](briefs/done/187-tests-that-hold-on-a-busy-machine.md), Tests that hold on a busy machine: from the todo
  of the same day.
- [Brief 188](briefs/done/188-exports-nobody-uses-go.md), Exports nobody uses go: eleven names that appear in no other
  place.

## [2026-12-22] todo | Briefs 189 to 193 filed: from the owner's answers of the same day

The owner answered the open questions and approved writing this down. Nothing was built.

- [Brief 189](briefs/done/189-the-backend-finds-an-icon-in-a-theme.md), The backend finds an icon in a theme: the
  lookup the desktop, Settings and Files will all ask.
- [Brief 190](briefs/done/190-our-icons-ship-as-a-linux-icon-theme.md), Our icons ship as a Linux icon theme: four
  small theme folders in the image, so Linux apps can use our drawings.
- [Brief 191](briefs/done/191-settings-offers-fluent-and-whitesur-icons.md), Settings offers Fluent and WhiteSur
  icons: an Icons row in Appearance, with our own set, Fluent and WhiteSur.
- [Brief 192](briefs/done/192-linux-apps-use-the-desktops-icons.md), Linux apps use the desktop's icons: Firefox and
  the others draw the icon theme the desktop has.
- [Brief 193](briefs/done/193-files-takes-its-icons-from-the-theme.md), Files takes its folder and file icons from the
  theme: folders and file types follow Fluent or WhiteSur, in Files and on the desktop.

## [2026-12-22] done | Brief 189: the backend finds an icon in a Linux icon theme

`GET /api/linux-apps/icon-themes` lists the installed themes and `theme-icon` answers the first icon of a list of names; the launcher list and icon take a theme too (1.678.0, ready for deploy). Fluent and WhiteSur each find 14 of the 17 built-in apps. Nothing on the screen changes yet. The two theme packages clash in one Nix profile, which brief 191 needs a ruling on. See [the brief](briefs/done/189-the-backend-finds-an-icon-in-a-theme.md).

## [2026-12-22] todo | Briefs 194 to 200 filed: a deeper improvements sweep

An agent read this repo and ran it on made-up data, and each finding was checked again in the code before it became a
brief. Nothing was built.

- [Brief 194](briefs/done/194-a-backup-of-an-ordinary-home-restores.md), A backup of an ordinary home restores: a home
  with links, two-named files or more than 10,000 files can be restored from its own backup.
- [Brief 195](briefs/done/195-two-deletes-at-once-both-reach-the-trash.md), Two deletes at once both reach the Trash:
  deleting several files at once can't lose one of them any more.
- [Brief 196](briefs/done/196-a-sticky-note-keeps-what-you-type.md), A sticky note keeps what you type: a note open
  twice, a failed save and a closed tab no longer lose typed text.
- [Brief 197](briefs/done/197-a-name-with-a-percent-sign-means-that-file.md), A name with a percent sign means that
  file: a file called docs%2Fplan.txt or \notes.md is that file, and deleting it no longer deletes another one.
- [Brief 198](briefs/done/198-unsaved-text-is-never-dropped-without-a-question.md), Unsaved text is never dropped
  without a question: Notepad's back arrow, a reload, a closed tab and Back now ask before unsaved text goes.
- [Brief 199](briefs/done/199-settings-are-read-before-the-desktop-opens.md), Settings are read before the desktop
  opens: a failed first read of the settings is tried again, so the next change no longer replaces them with defaults.
- [Brief 200](briefs/done/200-editors-dont-damage-text-they-cant-read.md), The editors don't damage text they can't
  read: old Romanian text files and Windows scripts survive being opened and saved.

Corrected the same day: 181 (the old files stay when an undo fails, and the page no longer says that you stay signed
in), 183 (Linux apps have the same gap), 184, 185 (no screen asks for a `.tar.gz`), 188 (two source files hold a raw NUL
byte). Brief 191 now gives each theme package its own priority in the install job, and says that the app icons are the
same in light and dark. Brief 193 adds a size and a kind to the route from brief 189.

## [2026-12-22] done | Brief 190: our icons ship as a Linux icon theme

The image build writes the 17 app icons as four icon themes, one per look, into `/usr/local/share/icons`, and a test
holds the kit's components to the same drawings, which matched (1.680.0, ready for deploy). The built
image grew by 50 KB. [Brief 190](briefs/done/190-our-icons-ship-as-a-linux-icon-theme.md).

## [2026-12-22] done | Brief 181: restoring a backup keeps what came after it

A restore puts back what only the old folders have: files made since, the Trash, the Browser's key and the installed
apps' builds (1.681.0, ready for deploy). The old files are deleted only once nothing in them is needed. Otherwise they
stay in `.imbatranim-rollback-…`, and the answer and Logs name it. Don't restore a backup on a deployed machine before
this is out. [Brief 181](briefs/done/181-restoring-a-backup-keeps-what-came-after-it.md).

## [2026-12-22] done | Brief 194: a backup of an ordinary home restores

A home with more than 10,000 files, a link to a system file or to a missing one, or a file with two names can be restored
from its own backup (1.682.0; its checks finished on 2026-12-23, below). Links come back as links and are never followed. The preview, the restore
and Extract share one reading of what an archive holds (`archive/tar-listing.ts`) and one rule for the names in it. A
restore takes what a backup holds, one at a time, and the Backup page says what a backup brings with it. The container
starts when `notes` is a link to something that is gone. [Brief 194](briefs/done/194-a-backup-of-an-ordinary-home-restores.md). Two todos came out
of it: [a read-only folder makes a restore fail](todos/a-read-only-folder-makes-a-restore-fail.md) and
[four loose ends of a restore](todos/four-loose-ends-of-a-restore.md).

## [2026-12-22] research | A plan for rendering

The owner asked how to organise rendering for the whole OS, after LinuxServer's posts on Webtop and Selkies. Wayland
is not the overhead, so apps keep talking to it, and our own work goes into the frame protocol between the Wayland host
and the tab. The page orders the steps: measure again, faster colour conversion, small windows first, VP8 on a GPU;
then compatibility and running without Docker; then our own codec or cache, each only when a number calls for it.
Nothing is decided or filed yet. [research-rendering-plan.md](wiki/research-rendering-plan.md),
[sources](wiki/research-rendering-plan-sources.md).

## [2026-12-22] briefs | 201 to 207, the rendering plan

Filed from [the rendering plan](wiki/research-rendering-plan.md), at the owner's word:

- [Brief 201](briefs/done/201-where-a-linux-windows-frame-spends-its-time.md), Where a Linux window's frame spends its
  time: measure every stage again, since the old numbers are from before November's speedups.
- [Brief 202](briefs/todo/202-video-colours-are-converted-faster.md), Video colours are converted faster: a third of a
  video frame's encoding is one slow loop.
- [Brief 203](briefs/todo/203-the-window-you-type-in-goes-first.md), The window you type in goes first: typing no longer
  waits behind a video in another window. Built only if 201's number asks for it.
- [Brief 204](briefs/todo/204-a-trial-of-video-encoding-on-the-graphics-chip.md), A trial of video encoding on the
  graphics chip: a script the owner runs once; nothing goes into the OS.
- [Brief 205](briefs/superseded/205-linux-apps-start-on-wayland.md), Linux apps start on Wayland: Chromium, VS Code and SDL
  games stop going through X11.
- [Brief 206](briefs/done/206-the-host-listens-to-what-apps-already-say.md), The host listens to what apps already say:
  video starts sooner, the screen stays on during a film, and a cropped video shows right.
- [Brief 207](briefs/done/207-imbatranimos-runs-without-docker.md), imbatranimOS runs without Docker: a systemd service on
  Debian and Ubuntu, listening on the machine itself only.

This commit also carries the version step that the research commit before it (813684ec) left out.

## [2026-12-23] research | What we can take from Hyprland

The owner asked whether Hyprland, a tiling Wayland compositor, has ideas for our window manager. Its looks and drawing
code don't fit, but its rules for ordinary windows fill five gaps: a covered Linux window keeps streaming (on a phone,
every one behind the front window), a hung app can't be closed, dialogs aren't tied to their app, a slow app opens on
the wrong workspace and takes the keyboard, and full screen only maximises. Four more ideas are the owner's taste.
Read from the code, not reproduced. Nothing is decided or filed yet. [research-hyprland.md](wiki/research-hyprland.md),
[sources](wiki/research-hyprland-sources.md).

## [2026-12-23] briefs | 208 to 214, from Hyprland

Filed from [the Hyprland research](wiki/research-hyprland.md), at the owner's word. Nothing is built.

- [Brief 208](briefs/done/208-a-covered-linux-window-goes-quiet.md), A covered Linux window goes quiet: no pictures are
  sent for a window nobody can see, which on a phone is every window but the front one.
- [Brief 209](briefs/done/209-a-linux-app-that-hangs-can-be-closed.md), A Linux app that hangs can be closed: × on an app
  that doesn't answer for 5 s brings a question with Force quit.
- [Brief 210](briefs/done/210-a-dialog-stays-with-its-window.md), A dialog stays with its window: centred over it, never
  behind it, and with one taskbar button for both.
- [Brief 211](briefs/done/211-an-app-opens-where-you-started-it.md), An app opens where you started it: on that workspace,
  and without taking the keyboard from someone who is typing.
- [Brief 212](briefs/done/212-full-screen-is-full-screen.md), Full screen is full screen: no title bar and no taskbar, and
  the app is told that it got it.
- [Brief 213](briefs/done/213-windows-remember-their-size-and-place.md), Windows remember their size and place, per app
  and per browser. The random step at opening goes.
- [Brief 214](briefs/done/214-snapped-windows-share-their-edge.md), Snapped windows share their edge: dragging it resizes
  both sides.

They change the same files, so they go one at a time: 209 to 212 not beside 202, 203 or 206, and 208 not beside 206.

## [2026-12-23] done | Brief 194: the checks are finished

A backup of an ordinary home restores (1.682.0) is ready for deploy. Every test passed in the dev container, none
replayed. Three that [brief 187](briefs/done/187-tests-that-hold-on-a-busy-machine.md) lists for a busy machine failed
beside other work and passed alone, so `npm run check` never ended with 0 as a whole. The outcome note names them with
their times. [Brief 194](briefs/done/194-a-backup-of-an-ordinary-home-restores.md).

## [2026-12-23] bench | Brief 201, first half: a frame's stages, and five workloads

The measuring of [the rendering plan](wiki/research-rendering-plan.md)'s first step is built. No number is taken yet.
[Brief 201](briefs/done/201-where-a-linux-windows-frame-spends-its-time.md) stays in progress until the runs, which wait
for a quiet hour.

- **The host** has a cargo feature `profile`, off by default: CPU time and calls for ten stages, one JSON line when a
  session closes, and a socket that answers with the totals so far. The tenth stage, starting a VP8 stream, isn't in the
  brief. Without it that work would have counted as Wayland.
- **`node scripts/bench/rendering.mjs`** runs five workloads under two CPU caps, waits for a load under 2 before each run,
  saves every run and goes on where it stopped. `--fill` writes the tables of
  [research-rendering-measured.md](wiki/research-rendering-measured.md), which say "not measured yet".
- **The clip has a sum anyone can repeat now**, and lies there as raw frames for brief 204.
- **Open:** Docker gives the container its memory limit file read-only, so the 1 GiB cap needs a decision before the runs.

## [2026-12-23] briefs | 215 to 227: weight, persistence, reach and everyday use

From [the weight and reach research](wiki/research-weight-and-reach.md), after the owner's answers, which are in
[decisions-sessions-and-weight.md](wiki/decisions-sessions-and-weight.md). Nothing is built.

- **Weight.** [215](briefs/done/215-the-os-itself-stays-small.md): the OS's own memory gets three limits and a script
  that checks them. The container may have 2 GiB now, for Linux apps, so brief 207's `MemoryMax` follows.
- **Persistence.** [216](briefs/done/216-a-desktop-keeps-running-when-its-tab-goes.md): programs outlive the tab for 24
  hours. [217](briefs/done/217-the-next-tab-continues-your-desktop.md): the next tab, on any device, continues the
  desktop. [218](briefs/done/218-windows-come-back-with-what-was-open.md): apps come back with their files and unsaved
  text. [219](briefs/blocked/219-your-desktop-moves-to-the-device-in-your-hand.md): a desktop that is open elsewhere
  moves over. It waits for the owner's yes to its drawing.
- **Reach.** [220](briefs/done/220-the-desktop-has-a-second-address.md): a second address, such as Tailscale's, beside
  the one served today. [221](briefs/todo/221-the-tab-says-when-it-is-ready-for-the-next-frame.md): the tab acks frames.
  [222](briefs/done/222-typed-letters-show-at-once-on-a-slow-link.md): typed letters show at once.
  [223](briefs/todo/223-the-window-in-front-may-draw-60-times-a-second.md): up to 60 frames a second in front, tried
  with a light game.
- **Everyday use.** [224](briefs/done/224-the-media-player-opens-mkv-films.md): MKV films.
  [225](briefs/done/225-large-photo-folders-open-with-small-pictures.md): thumbnails.
  [226](briefs/done/226-linux-apps-use-the-desktops-file-dialog.md): one file dialog.
  [227](briefs/todo/227-share-from-android-into-files.md): Android's Share list.

Order: 216, 217, 218, then 219. 221 after 201 and 203, then 223. The emulator waits for the owner's word.

## [2026-12-23] bench | the graphics chip trial is built, and waits for a chip (brief 204)

`scripts/bench/gpu-vp8/` is a throwaway image and a script that encode the bench clip with libvpx and with VA-API, and
print one block to paste back. Only the libvpx half ran, on a busy machine. The method, the numbers and the commands are
on [research-video-encoding-on-the-graphics-chip.md](wiki/research-video-encoding-on-the-graphics-chip.md). Whether the
bar was met isn't known until the owner's run.

## [2026-12-23] notepad | unsaved text is never dropped without a question (brief 198)

Notepad's back arrow now asks as the close button does, and a reload, a closed tab or Back ask while any editor has
unsaved changes. A failed re-read no longer swaps the editor for an error screen. Outcome in
[the brief](briefs/done/198-unsaved-text-is-never-dropped-without-a-question.md). Ready for deploy.

## [2026-12-23] sticky notes | a note keeps what you type (brief 196)

The desktop note and the window share one draft, a failed save is tried again, and unsaved text leaves with the page.
Outcome in [the brief](briefs/done/196-a-sticky-note-keeps-what-you-type.md). Ready for deploy.

## [2026-12-23] sticky notes | a note over the limit is not sent

A note longer than the server's 10,000 characters was sent again every 15 seconds and never saved. The editors now say
"Too long to save (10,000 characters at most)" and send nothing until the text is short enough. Nothing is cut off. An
answer that refuses the text (400, 413) is not tried again until the text changes. A repair after brief 196, with no
brief of its own. Ready for deploy.

## [2026-12-23] editors | a text they can't read is not damaged (brief 200)

A file that isn't UTF-8 opens read-only in Notepad, Code Editor and Diff, and Notepad keeps Windows line breaks.
Outcome in [the brief](briefs/done/200-editors-dont-damage-text-they-cant-read.md). Ready for deploy.

## [2026-12-23] desktop | settings are read before the desktop opens (brief 199)

A failed read no longer opens the desktop on defaults that the next change would save over the real settings. The
start-up screen waits, tries again and says so. Outcome in
[the brief](briefs/done/199-settings-are-read-before-the-desktop-opens.md). Ready for deploy.

## [2026-12-23] editors and settings | follow-ups of briefs 196, 199 and 200

A file chosen as the right side of Diff, or reloaded after a save conflict in Code Editor, comes with its own line
breaks. Notepad keeps the byte order mark beside the text, and does not write a file that has turned out not to be
UTF-8. The desktop opens when a saved setting is damaged, and that setting keeps its default. A sticky note whose text
can't be saved says so, and closing the page asks first. A repair with no brief of its own. Ready for deploy.

## [2026-12-23] files | two deletes at once both reach the Trash (brief 195)

Files of one name deleted at the same moment replaced each other in the Trash. Each delete now claims its name before it
moves. Outcome in [the brief](briefs/done/195-two-deletes-at-once-both-reach-the-trash.md). Ready for deploy.

## [2026-12-23] files | a restored file keeps its extension (brief 184)

A file restored beside a newer one of its name comes back as `photo (2).png`, and two restores at once keep both.
Outcome in [the brief](briefs/done/184-a-restored-file-keeps-its-extension.md). Ready for deploy.

## [2026-12-23] archive | a file named with a dash can be compressed (brief 185)

A name that starts with a dash is no longer read by `tar` as an option when a `.tar.gz` is made. Outcome in
[the brief](briefs/done/185-a-file-named-with-a-dash-can-be-compressed.md). Ready for deploy.

## [2026-12-23] files, editors and desktop | follow-ups of briefs 184, 195, 199 and 200

The Trash works on an entry in one call at a time: a restore, a removal and an emptying no longer meet halfway, and a
delete that ends while the Trash is being emptied stays in it. An entry is deleted under its own name, whatever is in
the name, and a trashed link can be deleted wherever it points. A restored folder gets its number at the end
(`v1.2 (2)`), and a name too long for the Trash or for a number says so. Diff asks before another right file takes the
place of unsaved text, and keeps what is typed during a save, as Notepad does in the first save of a new note. Each
field of the saved desktop is read on its own, so one wrong icon position loses only that position. A repair with no
brief of its own. Ready for deploy.

## [2026-12-23] files | a name with a percent sign means that file (brief 197)

`docs%2Fplan.txt` and `\notes.md` can be opened, saved, renamed and deleted, and the file next to them stays as it is.
Outcome, with every way a path comes in, in
[the brief](briefs/done/197-a-name-with-a-percent-sign-means-that-file.md). Ready for deploy.

## [2026-12-23] todo | Briefs 228 to 236 filed: from the owner's answers and the review of brief 197

The owner answered the open questions the same day, and the review of brief 197 left five points. Each was read again in
the code, and the old encoding's table and a note's link were tried in Node. Nothing was built.

- [Brief 228](briefs/done/228-log-off-asks-about-unsaved-text.md), Log off asks about unsaved text: each window with
  unsaved text asks before the session ends, and Cancel stops the log off.
- [Brief 229](briefs/done/229-old-text-files-can-be-edited.md), Old text files can be edited: a file that isn't UTF-8 is
  read and saved as windows-1250, and a picture goes beside the note where it is now.
- [Brief 230](briefs/done/230-a-file-replaced-by-an-upload-goes-to-the-trash.md), A file replaced by an upload goes to
  the Trash: the old file can be brought back.
- [Brief 231](briefs/done/231-copies-beside-the-original-and-one-clipboard.md), Copies beside the original, and one
  clipboard: a paste into the same folder makes "name (2)", and Files' windows and the desktop share what was copied.
- [Brief 232](briefs/done/232-the-terminal-has-a-switch-for-screen-readers.md), The Terminal has a switch for screen
  readers: off at first, found in Start's search.
- [Brief 233](briefs/done/233-what-you-type-while-a-file-loads-or-saves-stays.md), What you type while a file loads or
  saves stays: in the Diff tool and in a new note's first save.
- [Brief 234](briefs/done/234-saving-through-a-link-writes-the-file-behind-it.md), Saving through a link writes the
  file behind it: the link stays a link.
- [Brief 235](briefs/done/235-an-archive-keeps-a-backslash-in-a-name.md), An archive keeps a backslash in a name: only
  a zip made on Windows has its backslashes read as folders.
- [Brief 236](briefs/done/236-files-says-what-is-wrong-with-a-name-or-a-place.md), Files says what is wrong with a name
  or a place: five small repairs, each with its own sentence.

Build order where files are shared: 233 before 229; 234, 236, 230, 231 in that order; 235 after 234.
Brief 218 has one more line from the same answers: a file opened in another window finds its draft too.

## [2026-12-23] files | a save through a link writes the file behind it (brief 234)

Open a link in Notepad, the Code Editor or Paint and save: the file behind it has the change, and the link stays a link.
An app that was given the link can save as often as it likes. An archive is never made onto a link. Outcome, with every
kind of link, in [the brief](briefs/done/234-saving-through-a-link-writes-the-file-behind-it.md). Ready for deploy.

## [2026-12-23] files | Files says what is wrong with a name or a place (brief 236)

A name that is too long, a folder moved into itself through a link and an upload with its path twice each answer with a
sentence. A file named `..foo` goes to the Trash and comes back, and a picture linked as `assets%2Fa.png` shows in a note.
Every file action is now tried with the paths that point out of the home. Outcome, with that table, in
[the brief](briefs/done/236-files-says-what-is-wrong-with-a-name-or-a-place.md). Ready for deploy.

## [2026-12-23] files | an upload keeps the file it replaces in the Trash (brief 230)

Upload over a file in Files, and the old one goes to the Trash, from where Restore brings it back with a number. If the
upload fails at any step, the old file is where it was. An editor's save sends nothing to the Trash. Outcome, with a
table of the steps that can fail, in
[the brief](briefs/done/230-a-file-replaced-by-an-upload-goes-to-the-trash.md). Ready for deploy.

## [2026-12-23] files, desktop | copies beside the original, and one clipboard (brief 231)

Paste a copy into its own folder and it becomes `notes (2).txt`. What is copied or cut in one window of Files can be pasted
in another and on the desktop, which has Cut, Copy and Paste in its menus and on the usual keys. A window that opened in
front of the desktop has the keys, also for Delete. Outcome, with the places where the keys were tried, in
[the brief](briefs/done/231-copies-beside-the-original-and-one-clipboard.md). Ready for deploy.

## [2026-12-23] todo | Brief 237 filed: the app groups move to the apps' newest commit, and three advisories close

Filed by the brief run's controller after its check of briefs 230 and 231. The pins and the lockfile were read; nothing
was installed or run.

- [Brief 237](briefs/done/237-the-app-groups-move-to-the-apps-newest-commit-and-three-advisories-close.md), The app
  groups move to the apps' newest commit, and three advisories close: the four groups pin imbatranim-apps `3d8f109`, so
  Sheets, PDF and Bookmarks stop losing what a person typed, and axios, dompurify and parse5 leave `npm audit`.

## [2026-12-23] marketplace, dependencies | the app groups move to imbatranim-apps `3d8f109`, and three advisories close (brief 237)

Sheets, PDF and Bookmarks from the Marketplace keep what a person typed. A group installed before offers an Update and
keeps its files. Office's `server.install` stays, which the apps repo's template lacks.

axios is 1.23.0 and parse5 8.1.1; no dependant of parse5 broke. The override that takes `dompurify` to 3.5.2 quiets
`npm audit` and changes nothing that runs, because Monaco loads a copy of its own, 3.4.15
([decisions-house-style.md](wiki/decisions-house-style.md)). `npm audit --omit=dev` still names `domutils` (high; the docs
site, and Scramjet in the backend) and `semver` (moderate; the docs site), neither listed here before. Outcome, with the trial
line by line, in
[the brief](briefs/done/237-the-app-groups-move-to-the-apps-newest-commit-and-three-advisories-close.md). Ready for deploy.

## [2026-12-23] dependencies | the override for Monaco's DOMPurify is taken out again

Brief 237's override quieted `npm audit` and changed nothing that runs: Monaco loads a copy of its own, 3.4.15. The
decision of 2026-12-14 had rejected that override, and it stands
([decisions-house-style.md](wiki/decisions-house-style.md)). `npm audit --omit=dev` names `dompurify` again, beside
`domutils` and `semver`. axios 1.23.0 and parse5 8.1.1 stay.

## [2026-12-24] files, archives | an archive keeps a backslash in a name (brief 235)

A file named `a\b.txt`, `\notes.md` or `C:x.txt` goes into a zip or a tar and comes out under that name. A zip made on
Windows with backslashes between its folders shows and unpacks them. A backup of a home with a file named `..\up.txt` can
be restored, which failed before. Names that climb out with `..` or start at the root are refused as they were. Outcome,
with a table of the names, in
[the brief](briefs/done/235-an-archive-keeps-a-backslash-in-a-name.md). Ready for deploy.

## [2026-12-24] todo | four archive faults the backslash brief's walk found

A zip name with ș or ț that lacks the UTF-8 flag shows right in the list and unpacks under a garbled name. One file
chosen from a tar fails when its name has a backslash or a bracket. A refused archive leaves an empty folder. Files
didn't show a file made in the Terminal until Refresh. All older than brief 235. In
[the todo](todos/four-archive-faults-the-backslash-walk-found.md).

## [2026-12-24] done | brief 233: what you type while a file loads or saves stays

Diff asks again about text typed while it read the next file, and drops a read that a later one has passed. A new note
whose first save ends after it was left no longer takes the window from the file opened since. Outcome in
[the brief](briefs/done/233-what-you-type-while-a-file-loads-or-saves-stays.md). Ready for deploy.

## [2026-12-24] done | brief 229: old text files can be edited

A file that isn't UTF-8 and has no NUL byte opens as windows-1250 in the three editors and is saved as it was, or as
UTF-8 when a character doesn't fit. A picture chosen while a new note is first saved goes beside the note. Outcome in
[the brief](briefs/done/229-old-text-files-can-be-edited.md). Ready for deploy.

## [2026-12-24] todo | Other places that read an old text file as UTF-8

Renaming a launcher writes its file back as text, and Files' preview, the Media Player's subtitles, Diff's left side
from Git and the Calendar still read an old file as UTF-8. Filed as
[a todo](todos/other-places-that-read-an-old-text-file-as-utf-8.md), with what briefs 233 and 229 left unwalked.

## [2026-12-24] backend, backup | a start beside a restore that did not finish stays closed until its files are back

Only a start on a machine with no database, and with no `.imbatranim-rollback-…` folder in the home, makes a database.
With such a folder the backend starts, opens nothing, answers every request with what happened and the folder's name,
and writes the same in the container's log and in the system log. A restore whose undo fails leaves it in the same
state. The Marketplace clears old builds only when the database is open. `docs/backup.md` says how to put the files
back; that was done once on a scratch home, which then signed in with its old password. Ready for deploy.

## [2026-12-24] backend, backup | a backup and a restore go by one list of what stays out

The Trash, the apps' caches, the Browser's key, the installed builds, the live database and the folders a restore or an
unpacking works in come from one list: a backup leaves them out and a restore refuses an archive that has one. Both
follow a link on the way there, so a home whose `.local` is a link backs up without its Trash and restores with both
`tar` programs. What a restore moves to the Trash goes through `TrashService.moveIn`, so emptying the Trash meanwhile
leaves it listed. Ready for deploy.

## [2026-12-24] backend, backup | a restore that is cut short is undone at the next start

Before its first move a restore writes what it will move into `.imbatranim-undo.json`, in the folder of the old files,
and deletes that file as its last step. A start that finds the file puts every old entry and the old database back
before it opens the database, deletes the staged copy, and tells it once on the desktop and in the Logs app. A step the
disk refuses leaves the desktop closed with the folder's name, and the next start goes on from there. No backup holds
the file, and an archive that has one is refused. The order of the steps is a checked model,
[verify-restore](../.claude/skills/verify-restore/SKILL.md), and a test ends a real process after each change on the
disk. Ready for deploy.

## [2026-12-24] done | brief 228: Log off asks about unsaved text

Each window with unsaved text is asked in turn, in front and on its own workspace, and nothing closes before the last
answer. A Cancel or a failed save puts the desktop back as it was. The kit is 1.9.0: a window says that it has unsaved
work with the optional `system.window.setUnsaved`. Outcome in
[the brief](briefs/done/228-log-off-asks-about-unsaved-text.md). Ready for deploy.

## [2026-12-24] done | brief 232: the Terminal has a switch for screen readers

"Screen reader support in the Terminal", off at first, in Start's search and the palette. It reaches every open Terminal
at once, in other tabs too, and stays in this browser. Nobody has listened to it yet. Outcome in
[the brief](briefs/done/232-the-terminal-has-a-switch-for-screen-readers.md). Ready for deploy.

## [2026-12-24] backend, sign-in | tries at the password are checked in turn

`throttle.ts` now runs the password check itself. One try at a time is checked for each address, each after the one
before it was counted; five more may wait, and the next one gets a 429 with `Retry-After: 1`. The process runs two checks
at once, since each takes scrypt's memory. A wrong current password, when the owner changes it, counts as a wrong sign-in
does, and a right one clears the count. The five free tries and the growing wait up to 15 minutes are the same. The 429
says "Too many tries; wait before trying again". Ready for deploy.

## [2026-12-24] backend | every file and stream is sent by one function

`sendStream` in `apps/backend/src/lib/send-stream.ts` sends the downloads, the built desktop's compressed files, an
installed app's files, the answers of its server, the Browser's files and the icons. It closes the source when the browser
leaves, before the first byte or in the middle, and ends the connection when the source fails. A request to an app's own
server ends with the browser's. Headers, ranges and caching are as they were. The lint rule
`answers-through-send-stream` holds the rest of the backend to it, by type; the backup's download keeps the pipeline it
waits for. Ready for deploy.

## [2026-12-24] todo | What the log-off and screen-reader briefs left

What briefs 228 and 232 left open: two things for the owner to say, and what neither brief ran.
[Todo](todos/what-the-log-off-and-screen-reader-briefs-left.md).

## [2026-12-24] done | Brief 187: seven tests wait for the thing and not for a time

Seven test files, no product code (1.724.0). The servers test tells its server when to crash and waits for the next
one. The bus listener leaves out the bus's own `NameAcquired`. The guesser test holds the clock. The reload test has a
grace period of a minute, and the grace test moves `setTimeout` itself. `WindowsButton` loads the sheet's code before its
tests: that first import was the unknown cause. The hashing, the proxy and the restore have 20 s. Each passed ten times
beside 16 spinning processes, and the backend's `test` and `test:e2e` passed three times in a row there. Nothing to
deploy. [Brief 187](briefs/done/187-tests-that-hold-on-a-busy-machine.md).

## [2026-12-24] done | Brief 186: the backend has no import cycles

`InstalledRow` moved to `apps/backend/src/modules/marketplace/installed-row.ts` (1.725.0), which cut the backend's knot
of 7 files. In `.dependency-cruiser.cjs` `no-circular` is now an error outside `apps/core`, and `no-circular-in-core` is
a warning for the desktop's knot of 34 files (51 findings). A cycle added on purpose in the backend ended the check with
exit 8. Nothing to deploy. [Brief 186](briefs/done/186-the-backend-has-no-import-cycles.md).


## [2026-12-24] todo | One more test that fails on a busy machine

`KitAppHost.test.tsx`, "renders a service kit app without taking a lease", failed once in a full check beside two other
checks and passed straight after. It is in
[the todo](todos/tests-that-fail-when-the-machine-is-busy.md), with two things that are not tests.

## [2026-12-24] done | Brief 188: nine exports nobody uses are gone

Nine are deleted, with the one type and the four Notepad calls that only they used (1.727.0). `MAX_PROBES` keeps its
place without `export`, and `CLOSED_EXPIRED` stays beside the two reasons that are used. No backend route lost its last
caller. The three raw NUL bytes in `useTrackDurations.ts` and `systemHooks.tsx` are written as `"\0"`, so searches and
diffs see both files again. Nothing to deploy. [Brief 188](briefs/done/188-exports-nobody-uses-go.md).

## [2026-12-24] done | Brief 182: Git works in a folder inside a repository

Every git command of the backend runs at the repository's top, so the list, the diff and the buttons mean the same files
whichever folder of the repository is opened (1.728.0). The status answer has a new field `top`: the repository's top as
a path under the same root, empty when the root itself is the repository. Which folders may be opened, and by which app,
is unchanged. Ready for deploy; imbatranim-apps' brief 30 uses the field.
[Brief 182](briefs/done/182-git-works-in-a-folder-inside-a-repository.md).

## [2026-12-24] todo | Brief 238 filed, and what the unused-exports and git briefs left

Six advisories name `domutils` up to 4.0.2 and no package above it takes the fix. The owner chose to replace it. A
29-line layer over the fixed 4.1.2, tried in copies of two docs builds, leaves both audits clean and every built file
the same. [Brief 238](briefs/done/238-the-docs-build-takes-domutils-through-a-layer-of-our-own.md). Four smaller things
from briefs 188 and 182 are in
[a todo](todos/what-the-unused-exports-and-git-briefs-left.md).

## [2026-12-24] done | Brief 238: `domutils` comes through a folder package of our own

Every user of `domutils` in the root lockfile gets `vendor/domutils-compat/`, 29 lines over the fixed 4.1.2, which the
lockfile holds as `domutils-upstream` (1.730.0). `npm ls domutils` exits 0 with every user on the folder. The two audits
went from 38 and 37 findings to 3 each and name no `domutils`; `dompurify` and `semver` stay. The docs build writes the
same 680 files. The 209 that Docusaurus writes are the same byte for byte, the search index among them, and a search in
a browser opens its hit. Of compodoc's 471 reference pages 18 differ, as they do between any two runs of it: a time
stamp, two interfaces of one name that swap file names, and the order and positions in the module graphs. Their text is
the same. `npm ls` showed a user the brief didn't list, Scramjet in the backend, so the image copies the folder in
(`manifests` and `prod` in the Dockerfile). The backend serves Scramjet's prebuilt files and loads none of its
dependencies. Those files have one file of `domutils` 3.2.2 built in, which no override changes
([decisions-house-style.md](wiki/decisions-house-style.md)). Ready for deploy.
[Brief 238](briefs/done/238-the-docs-build-takes-domutils-through-a-layer-of-our-own.md).

## [2026-12-24] done | Brief 183: two windows share one app server

An app's server is entered in the list before the first wait, with its port still open, so a second window that asks in
the same moment finds the entry and waits for the same start (1.731.0). Before, both started a process, and the first
one was in no list: neither closing the windows nor stopping the system ended it. If no port is free the entry goes and
both windows get the error. A stop that comes while the port is still open starts no process, and the window that asked
gets "The app server did not start", a sentence the service had. Linux apps had the same gap. `runJob` now asks
`requireNoJob` in the step in which it writes the job, so of two installs started together one runs and the other gets
409 with the sentence it had. Leases, the limit, crash and restart are as they were. Ready for deploy.
[Brief 183](briefs/done/183-two-windows-share-one-app-server.md).

## [2026-12-24] todo | Briefs 240 and 239 filed, and what the domutils and app-server briefs left

The backend reference on the docs site prints the absolute path of the folder it was built in, on 348 pages: Compodoc
is started in the docs folder and falls back to full paths for files outside it. Started in the backend's folder it
writes `src/…`. [Brief 240](briefs/done/240-the-backend-reference-shows-repository-paths.md) changes the two scripts
and adds a check. [Brief 239](briefs/done/239-semver-moves-to-6-3-2-and-7-8-6.md) moves `semver` inside its ranges,
which leaves `dompurify` under Monaco as the audit's only name. Three smaller things from briefs 238 and 183 are in
[a todo](todos/what-the-domutils-and-app-server-briefs-left.md).

## [2026-12-24] todo | Brief 240 amended: the backend's README, old pages, the task's inputs

The first build of [brief 240](briefs/done/240-the-backend-reference-shows-repository-paths.md) stopped where the brief
told it to: started in the backend's folder, Compodoc puts the backend's README on the reference's front page, and
that README is the NestJS starter's. Ruled: the backend gets a short README of its own. Also ruled: the output folder
is emptied before Compodoc runs (32 pages of deleted classes were being published), and the `docs` task lists the two
backend files the reference now reads. Two more things went into
[the todo](todos/what-the-domutils-and-app-server-briefs-left.md).

## [2026-12-24] done | Brief 240: the backend reference shows repository paths

The docs site's backend reference named the home folder and the checkout of the machine that built it, on 318 of its
439 files. Compodoc now starts in `apps/backend` and writes `src/…`, so none does (1.734.0). A check at the end of the
reference's build fails on any file that names the repository's root or the builder's home folder, and its test runs in
the gate. The output folder is emptied first: 32 files of deleted classes were still being published. The reference opens
on a README of the backend's own, written from its modules, in place of the NestJS starter's. The live pages keep the
path until the next deploy. Ready for deploy.
[Brief 240](briefs/done/240-the-backend-reference-shows-repository-paths.md).

## [2026-12-24] done | Brief 239: semver 6.3.2 and 7.8.6

`npm update semver` moved 14 lockfile entries inside their ranges, and nothing else (1.735.0). `npm audit` no longer
names `semver`. What it still names is DOMPurify under Monaco, which stays by the decisions of 2026-12-14 and
2026-12-23. Ready for deploy. [Brief 239](briefs/done/239-semver-moves-to-6-3-2-and-7-8-6.md).

## [2026-12-24] done | Brief 191: Settings offers Fluent and WhiteSur icons

Settings → Appearance has a fifth row, Icons: our own set, or Fluent or WhiteSur, each downloaded on the first click
through the Linux apps install job and applied when it ends (1.736.0). The icon changes in the app registry; an app the
theme has no icon for keeps our drawing, and a theme removed in Linux apps puts the choice back to our own. The install
job gives the two theme packages priorities 8 and 9, so both install together, in either order. Ready for deploy.
[Brief 191](briefs/done/191-settings-offers-fluent-and-whitesur-icons.md).

## [2026-12-24] brief | Brief 241 filed: the Wayland host builds without cgmath

The estate's dependency audit still named two things here. `dompurify` 3.4.15 under Monaco was decided on 2026-12-14
and 2026-12-23, and [the decision](wiki/decisions-house-style.md) now carries the line the audit reads. `cgmath` 0.18.0
has had a known fault since brief 169 let it stay, and the host compiles it for one function nothing calls:
[brief 241](briefs/done/241-the-wayland-host-builds-without-cgmath.md) drops it from the host's build in the vendored
smithay. Also filed: [what the reference-path brief left](todos/what-the-reference-path-brief-left.md), and the ruling
that the Icons row's samples may ask the backend.

## [2026-12-24] done | Brief 193: Files takes its folder and file icons from the theme

Under Fluent or WhiteSur, Files and the desktop draw folders and file types from the theme; our own set keeps the line
icons (1.738.0, kit 1.10.0). The theme-icon route takes `size` and `kind`, so a PDF is the document and a list gets the
themes' small drawings. A folder of 2,000 files asks for 10 icons, once each. In the captures a selected row hid about
half of the small drawings, so a picture keeps the list's ground there. Ready for deploy. What stayed a line icon is in
[a todo](todos/what-files-left-as-line-icons.md).
[Brief 193](briefs/done/193-files-takes-its-icons-from-the-theme.md).

## [2026-12-24] wiki | The owner looked at the three icon sets, and all stay

The owner saw the two contact sheets of brief 191 (ImbatranimOS, Fluent and WhiteSur, light and dark, desktop and
phone) and all three stay as built. WhiteSur's drawings follow macOS closely, so it stays out of pictures this
repository publishes. The Icons decision moved from decisions-themes.md, which was at its size limit, to
[decisions-app-icons.md](wiki/decisions-app-icons.md), with the owner's look under it.

## [2026-12-24] done | Brief 192: Linux apps use the desktop's icons

A GTK app's own buttons and file dialogs draw from the icon set the desktop shows (1.740.0). The backend names the
theme in GLib's keyfile and in GTK 3's and GTK 4's `settings.ini`, one key each, at start and at every change of the
look, the mode or the icon choice, and Linux apps get `GSETTINGS_BACKEND=keyfile`. Before the variable a GTK 3 app's
changed setting was gone when it closed, so nothing is hidden, and now it is kept. GTK 3 always gets the light
variant: its windows stay light, and Fluent's dark variant left Mousepad's toolbar blank in the first captures. Qt
stays as it is, because a KDE session changes its colours too. Ready for deploy. What is left is in
[a todo](todos/what-linux-apps-icons-left-open.md).
[Brief 192](briefs/done/192-linux-apps-use-the-desktops-icons.md).

## [2026-12-24] brief | Brief 242 filed: Linux apps stop drawing their text in the maths font

Brief 192's captures show every menu and file list of a GTK app in a serif face. Measured in the dev container: the
fonts file `setup-image.sh` writes knows `sans-serif`, `serif` and `monospace`, but GTK 3 asks for `Sans` and
libadwaita for `Adwaita Sans`, no family matches, and the one face whose weight is Regular wins, which is DejaVu's
maths face. [Brief 242](briefs/done/242-linux-apps-stop-drawing-their-text-in-the-maths-font.md) adds the names and a
last rule that ends at DejaVu Sans. Brief 192's note has the planner's checks of its build.

## [2026-12-24] done | Brief 242: Linux apps stop drawing their text in the maths font

Menus, file lists and buttons of Linux apps are in DejaVu Sans (1.742.0). The fonts file answers the names apps ask for,
and any other name ends at DejaVu Sans. Its text is in `infrastructure/nix/fonts-conf.sh`, and a check asks fontconfig in
the dev container. Measured: GTK 3 asks for `Adwaita Sans` and GTK 4 for `Sans`, not the other way round as the brief had
it, and Qt asks for `Sans Serif`, so it was in the maths face too. The icon calls moved to
[decisions-linux-apps-icons.md](wiki/decisions-linux-apps-icons.md). Ready for deploy.
[Brief 242](briefs/done/242-linux-apps-stop-drawing-their-text-in-the-maths-font.md).

## [2026-12-24] done | Brief 241: the Wayland host builds without cgmath

The host no longer builds `cgmath`, which has a known fault and no fixed version, nor the `approx` it brings (1.744.0).
In the vendored smithay it belongs to the OpenGL renderer, which the host leaves off. The lockfile lost those two
packages and nothing else moved. The binary has the same size, and one Wayland app and one X11 app drew with it. The
folder's [README](../apps/wayland-host/vendor/README.md) names both changes and what to look at before it goes. Ready
for deploy. [Brief 241](briefs/done/241-the-wayland-host-builds-without-cgmath.md).

## [2026-12-24] done | Brief 208: a covered Linux window goes quiet

The tab now hides a Linux window from the host when nothing of it can be seen behind other windows, 500 ms after it
was covered, and shows it in the same update that uncovers it (1.746.0). The rule is a pure function, `covered.ts`.
With mpv playing a generated picture in the dev container, the host sent 0 frames for the covered window where it
sent about 460 in 20 s before, and its CPU fell from about 31% of a core to 4%, the same as with mpv minimised. The
idle cover comes no sooner: the tab remembers whether a window sent a frame in the 3 s before it was covered, and the
idle check shows such a window for 4 s to see whether it still draws. Two things the brief's plan missed came out in
the walk and are in the code: a terminal's first rows are too small to count as drawing, and a resting terminal
redraws its cursor when it loses the focus. One limit stays, a covered window that starts drawing by itself later:
[status-linux-apps-layer.md](wiki/status-linux-apps-layer.md). Ready for deploy.
[Brief 208](briefs/done/208-a-covered-linux-window-goes-quiet.md).

## [2026-12-24] todo | What brief 208 left, and a third test that fails on a busy machine

The controller's check of brief 208: the full gate in the dev container failed once in its test step, on a File
Manager test that draws 2,000 rows, with the machine's load at 24; every suite passed in the forced run after it (37
tasks, none from the cache). That test is now on
[the busy-machine list](todos/tests-that-fail-when-the-machine-is-busy.md). What the brief left is in
[a todo of its own](todos/what-the-covered-window-brief-left.md): the idle cover can come sooner for a covered window
that rested when it was covered, a film is in coarse blocks for under a second after an uncover, the protocol page's
line on `toplevel_visible`, a window restored minimised that is told hidden late, and the corner number in the code.

## [2026-12-24] done | Brief 213: windows remember their size and place

An app's window opens where the last one was closed in that browser, at the same size and maximised if it was
(1.748.0). A first opening is in the middle of the desktop: the random step of up to 100 px is gone, and a second window
of an app steps 32 px down and right. The places are one short list in `localStorage`, read only when a window is opened
new, so the per-tab layout and its restore are as they were. A Linux app keeps its own size, and only its place is
remembered. Two rules came out of the build: a phone writes nothing, since the screen decides there, and a dropped
connection isn't a close. Until brief 210 tells dialogs apart, a Linux app's dialog can leave its place for the app.
[os-layering.md](wiki/os-layering.md), ready for deploy.
[Brief 213](briefs/done/213-windows-remember-their-size-and-place.md).

## [2026-12-24] todo | What the window-places brief left

Three items from [brief 213](briefs/done/213-windows-remember-their-size-and-place.md): snapping a maximised window, a
log-off, and Linux apps without an id. Brief 210 got one more decision from it, and the busy-machine list a fourth test:
the tab counts decoder failures with a clock that can step. See
[the todo](todos/what-the-window-places-brief-left.md).

## [2026-12-24] todo | Briefs 243 to 283 filed: the open todos become briefs

The owner had the Backlog's open todos read on 2026-12-24 and asked for every item to be built, with two rules: stored
data stays as it is, and a person sees no difference without an approved drawing. Each item was checked again in the
code before it became a brief. Nothing was built.

- [Brief 243](briefs/done/243-one-file-chosen-from-a-tar-comes-out-whatever-its-name.md), One file chosen from a tar
  comes out alone, whatever its name is: a file chosen from a tar comes out also with a backslash, a bracket or a star
  in its name, and brings no other file along.
- [Brief 244](briefs/done/244-one-hunk-of-an-old-text-file-is-staged-as-it-is.md), Staging one hunk of an old text
  file keeps its letters: staging or unstaging one hunk of a file that isn't UTF-8 puts its own bytes into the index.
- [Brief 245](briefs/done/245-compare-with-head-shows-the-committed-file-as-it-is.md), Compare with HEAD shows the
  committed file as it is: Compare with HEAD shows no difference in the last line when there is none, and reads an old
  text file with its letters.
- [Brief 246](briefs/done/246-a-zip-name-is-the-same-in-the-list-and-on-the-disk.md), A zip's names are the same in
  the list and on the disk: a zip entry with ș or ț unpacks under the name that the list shows, and can be chosen
  alone.
- [Brief 247](briefs/done/247-a-refused-archive-leaves-no-empty-folder.md), A refused archive leaves no empty folder
  behind: an archive that is refused or damaged leaves no new, empty folder.
- [Brief 248](briefs/done/248-an-archive-with-a-read-only-folder-unpacks.md), An archive with a read-only folder
  unpacks in Files: Extract unpacks a tar with read-only folders, and the folders are read-only afterwards.
- [Brief 249](briefs/done/249-renaming-a-launcher-never-damages-its-file.md), Renaming a launcher never damages its
  file: a launcher file that isn't UTF-8 isn't rewritten when it is renamed.
- [Brief 250](briefs/done/250-files-preview-and-subtitles-read-old-text-files.md), Files' preview and the Media
  Player's subtitles read old text files: the preview in Files and subtitles show Romanian letters from old Windows
  files.
- [Brief 251](briefs/done/251-a-calendar-file-in-an-old-encoding-is-imported-right.md), A calendar file in an old
  encoding is imported with its letters: Calendar imports an old Windows .ics file with its Romanian letters.
- [Brief 252](briefs/done/252-files-lists-a-folder-again-when-you-come-back-to-it.md), Files lists a folder again when
  you come back to it: Files reads a folder again when its window opens or comes to the front, so a file made in the
  Terminal is there.
- [Brief 253](briefs/done/253-notepad-loses-its-last-unused-call.md), Notepad has no call that nobody uses: notepad's
  unused create folder query and its request are gone.
- [Brief 254](briefs/done/254-two-command-sources-of-one-name-fail-a-test.md), Two built-in command sources with one
  name fail a test: a built-in app whose command source would be dropped now fails a test that names it.
- [Brief 255](briefs/done/255-three-pages-say-what-the-code-does.md), Three pages say what the code does today: the ui
  conventions, the wayland protocol page and a guard's comment say what the code does today.
- [Brief 256](briefs/done/256-the-docs-path-check-sees-three-more-shapes.md), The docs site's path check sees three
  more shapes of a path: the check on the generated backend reference sees a file address, a path that ends a sentence
  and one after an escaped line break.
- [Brief 257](briefs/done/257-the-settings-store-holds-a-limited-number-of-keys.md), The settings store holds a
  limited number of keys: a settings write that would take the store past 256 keys is refused whole.
- [Brief 258](briefs/done/258-a-linux-app-that-is-removed-fast-leaves-the-list.md), A Linux app that is removed
  quickly leaves the list: linux apps and updates in settings notice a job that ended before their first look at it.
- [Brief 259](briefs/done/259-the-script-tests-run-in-the-gate.md), The tests of the root scripts run in the gate: the
  tests of the icon theme and verified list scripts run in npm run check.
- [Brief 260](briefs/done/260-the-icon-sets-sizes-are-checked-when-the-pin-moves.md), The download sizes of the icon
  sets are checked when the pin moves: a test asks for the icon sets' download sizes to be read again whenever the
  image's nixpkgs pin moves.
- [Brief 261](briefs/done/261-a-clock-that-steps-changes-no-wait.md), A clock that steps changes no wait and no count:
  the tab's count of decoder failures and the app servers' waits run on a clock that never steps.
- [Brief 262](briefs/done/262-tests-wait-for-the-thing-on-a-busy-machine.md), The tests that measured the machine wait
  for the thing itself: eight more test files wait for what they check, or have a limit that fits their work.
- [Brief 263](briefs/done/263-two-apps-that-start-together-get-two-ports.md), Two apps that start at the same moment
  get two ports: two marketplace apps that start in the same moment can no longer be given the same port.
- [Brief 264](briefs/done/264-a-maximised-window-that-is-snapped-keeps-its-own-size.md), A maximised window that is
  snapped goes back to its own size: snapping a maximised window keeps the floating size it had before, not the size
  of the whole desktop.
- [Brief 265](briefs/done/265-logging-off-remembers-where-the-windows-were.md), Logging off remembers where the open
  windows were: a log-off keeps the place of every window that was open, as a close does.
- [Brief 266](briefs/done/266-the-idle-cover-asks-every-covered-linux-window.md), The idle cover asks every covered
  Linux window before it comes: the idle cover looks at every covered linux window for four seconds before it comes,
  so a build that starts late holds it off.
- [Brief 267](briefs/done/267-a-linux-window-nobody-sees-is-quiet-from-its-first-moment.md), A Linux window that opens
  out of sight is quiet from its first moment: a linux window that comes back on another workspace is told hidden at
  once, and a test ties the open corner to the themes.
- [Brief 268](briefs/done/268-an-icon-set-is-applied-when-it-arrives.md), An icon set is applied when it arrives, with
  Settings open or closed: a downloaded icon set is applied when it is here, also after settings was closed.
- [Brief 269](briefs/done/269-an-icon-is-asked-for-again-after-a-lost-connection.md), An icon is asked for again after
  a lost connection: an icon of a theme that failed because the connection was lost is asked for again, and a missing
  one still isn't.
- [Brief 270](briefs/done/270-an-apps-setting-survives-a-change-of-the-look.md), A Linux app's setting survives a
  change of the desktop's look: the desktop looks again before it replaces the file that linux apps keep their
  settings in, so a setting saved meanwhile stays.
- [Brief 271](briefs/done/271-an-open-gtk-4-app-follows-a-new-icon-set.md), An open GTK 4 app follows a new icon set
  at once: an open gtk 4 app takes the desktop's icon set and mode for its icons at once, as a gtk 3 app does.
- [Brief 272](briefs/done/272-a-failed-unpacking-says-why-and-not-its-command.md), A failed unpacking says why, not
  which command ran: a full disk and a damaged tar are named in words when an archive is unpacked or a backup
  restored, never with the raw command.
- [Brief 273](briefs/done/273-a-backup-with-long-file-names-can-be-read.md), A backup with long file names can be
  read: a backup of up to 200,000 files is read also when their names are long.
- [Brief 274](briefs/done/274-a-home-with-a-read-only-folder-restores.md), A home with a read-only folder restores
  from its own backup: a backup of a home with read-only folders inside its folders restores, and they are read-only
  again.
- [Brief 275](briefs/done/275-a-read-only-folder-at-the-top-of-the-home-restores.md), A read-only folder at the top of
  the home restores too: a restore moves a read-only folder at the top of the home, and an undone one gives it its
  mode back.
- [Brief 276](briefs/done/276-a-restore-goes-on-when-its-request-is-cut.md), A long restore is followed to its end
  when its request is cut: Settings follows a restore to its end also when a proxy cuts the request that started it.
- [Brief 277](briefs/done/277-a-failed-restore-keeps-the-uploaded-backup.md), waits for its drawing, A failed
  restore keeps the uploaded backup, ready for another try: after a restore that failed with the home unchanged, the
  backup is still there and can be restored without a new upload.
- [Brief 278](briefs/done/278-a-linux-apps-icon-fills-its-tile.md), waits for its drawing, A Linux app's icon is as
  large as the others on the desktop and in Start: a linux app's icon is drawn at the full size of the tile on the
  desktop and in start.
- [Brief 279](briefs/done/279-settings-list-of-apps-shows-icons-at-full-size.md), waits for its drawing, The list
  of apps in Settings shows its icons at full size: the apps list in settings draws an icon as start's list does,
  without the small box around it.
- [Brief 280](briefs/done/280-search-results-in-start-have-their-icon.md), waits for its drawing, Every result in
  Start's search has its icon: files, folders and an app's commands in start's search show an icon in place of an
  empty tile.
- [Brief 281](briefs/done/281-files-tree-dialogs-and-trash-follow-the-icon-set.md), waits for its drawing, The
  folder tree, the file dialogs and the Trash follow the chosen icon set: files' folder tree, the file dialogs and the
  trash draw folders and files from the chosen icon set.
- [Brief 282](briefs/done/282-a-film-is-sharp-when-its-window-comes-back.md), waits for its drawing, A film is
  sharp when its window comes back into sight: the first picture of a linux window's video stream gets a larger
  budget, so a film shows no coarse blocks after an uncover.
- [Brief 283](briefs/done/283-qt-apps-take-the-desktops-icons.md), waits for its drawing, Qt apps draw the
  desktop's icon set: qt apps take the icon set, the fonts and the file dialog that gtk apps have.

## [2026-12-25] done | Brief 243: one file chosen from a tar comes out alone

The image's busybox `tar` reads a chosen name as a pattern, so `n[1].txt` failed and `p*.txt` brought `photo.txt` along,
over the one in the folder (1.751.0). A choice with a backslash, a star, a question mark or a bracket in it now unpacks
the whole archive beside the target and keeps only what was chosen. The size cap is checked from the listing first.
Every other choice goes to `tar` as before. GNU `tar` spells such names in its list, so the server turns them back when
that is the program it has. Ready for deploy.
[Brief 243](briefs/done/243-one-file-chosen-from-a-tar-comes-out-whatever-its-name.md).

## [2026-12-25] done | Brief 246: a zip's names are the same in the list and on the disk

A name from an older zip could show as `ţ.txt` and unpack as `Å£.txt`, and choosing it alone failed (1.753.0). One
function in `zip-reader.ts` now names an entry for the list and the unpacking: valid UTF-8 is read as UTF-8, whatever the
entry says about itself, and all other bytes as latin1. No old code page is guessed. Files that were unpacked before keep
their names. Ready for deploy. [Brief 246](briefs/done/246-a-zip-name-is-the-same-in-the-list-and-on-the-disk.md).

## [2026-12-25] done | Brief 247: a refused archive leaves no empty folder behind

Extract made the new folder before it looked into the archive, so a refused or damaged one left it empty, and the next
try made `name (2)` beside it (1.754.0). Now the folders that this call made go again when the unpacking failed, as long
as they are empty. A folder that was there before stays, empty or not. Empty folders from earlier tries aren't looked
for. Ready for deploy. [Brief 247](briefs/done/247-a-refused-archive-leaves-no-empty-folder.md).

## [2026-12-25] done | Brief 248: an archive with a read-only folder unpacks in Files

The image's busybox `tar` gives a folder its mode at once and then can't write into it, so an archive with a read-only
folder, as Go's module cache has, didn't unpack (1.755.0). The server now makes such folders and the ones above them
first, open to their owner alone, and gives them their modes when everything lies in its place, the deepest first. A
folder that was in the target before keeps its mode. A restore doesn't ask for this yet: that is brief 274. Ready for
deploy. [Brief 248](briefs/done/248-an-archive-with-a-read-only-folder-unpacks.md).

## [2026-12-25] todo | A zip that holds one name twice keeps one file, and says nothing

What brief 246 left. No such zip was seen. See [the todo](todos/a-zip-with-one-name-twice-keeps-one-file.md).

## [2026-12-25] docs | The backend's README keeps its place as the reference's front page

Two versions met: brief 240's, which opens the generated reference and so has no command and no link into the repository,
and a new one from zero. Brief 240's stays, and takes the map of the folders and the rule about a program's environment
from the new one. The core's README is the new one.

## [2026-12-25] done | The sign-in counts tries by known address

With `TRUST_PROXY` on, an address that gave the right password, at a sign-in or at a password change, has a count of
wrong passwords for itself (1.758.0). All other addresses share one. The last 100 such addresses are kept in memory. An
IPv6 address counts by its first 64 bits, and an IPv4 address written as IPv6 as the IPv4 address. Without `TRUST_PROXY`
each address has a count, as before. The free tries, the growing wait and the number of tries that wait or run at once
are the same.

## [2026-12-25] done | A sign-in opens its session in one statement

One statement asks for the hash that the password was checked against and opens the session (1.759.0). So a session
belongs to the password that is stored when it opens. The tables stay as they are.

## [2026-12-25] done | The file sender has one guard for a browser that left

`sendStream` closes the file in the `catch` around `pipeline`, for every reason `pipeline` has to throw (1.760.0). The
look at the answer before it is gone. Nothing a person sees changes.

## [2026-12-25] docs | The docs name the desktop's own host

The README says that the owner's machine runs on a host of its own (1.761.0). The hosting guide advises the same to
whoever hosts it, and the compose file's comment says that only a proxy on the same machine reaches the port.

## [2026-12-25] docs | What the docs say about the host and the proxy, once more

The guard's comment and the architecture diagram name the desktop's own host too (1.762.0), and the README says when
Caddy's `{client_ip}` is the visitor's address.

## [2026-12-25] done | A password change is one statement on the password it checked

The change asks for the hash that the current password was checked against, and ends the other sessions in the same
transaction (1.763.0). Without a row the answer is "The current password is not right". A new password and a restore
begin the list of known addresses again, and the address that made the change is the first one on it. The tables stay as
they are. Ready for deploy.

## [2026-12-25] done | An undone restore puts the database back in its own place

The start tells the undo where the machine's database lies, and the undo file has to name the same place or none
(1.764.0). The desktop stays closed otherwise, as with any undo file that is damaged, and nothing moves. The undo file's
format stays as it is. Ready for deploy.

## [2026-12-25] done | A restore empties the database's log before it moves the file

`replaceWith` runs SQLite's `wal_checkpoint(TRUNCATE)` before it closes the database (1.765.0), so the old file alone
holds every row, also while another program has it open. When that program is in the middle of a read or a write, SQLite
waits five seconds for it. Then the restore ends before the database is closed or moved, undoes itself, and the system
log has the reason. Ready for deploy.

## [2026-12-25] done | A restore writes the files out before it moves them

After `tar` and the checks, the restore runs `sync -f` on the folder it unpacked into (1.766.0), one call for the whole
file system. The undo file and the first move come after it, and a `sync` that fails ends the restore before anything in
the home moved. `replaceWith` syncs the database's folder after the rename. Restoring 400 files on ext4 took as long as
before, about half a second. Extract in File Manager stays as it is. Ready for deploy.

## [2026-12-25] done | A restore empties the log only of a database that stays where it is

When the database lies in the folder that the restore moves, its log moves along and nothing can be lost, so another
program's read no longer ends the restore there (1.767.0). With the database elsewhere all stays as it was. Ready for
deploy.

## [2026-12-25] todo | Some backend tests leave folders in the temp folder

[The todo](todos/some-backend-tests-leave-folders-in-tmp.md) names the four.

## [2026-12-25] done | A restore writes the end of the backup's sessions out before it is done

`DbService.writeThrough` runs one write with SQLite's `synchronous` at "full" and puts the level back after it, also
when the write throws (1.768.0). `installDatabase` ends the sessions that came with the backup in it, so that is on the
disk before the undo file goes. Every other write keeps the driver's "normal". A `sync` that says "No space left on
device", or the words of glibc or musl for a used-up quota, gives the sentence about a full disk. Ready for deploy.

## [2026-12-25] done | An undone restore keeps what lies in an old folder's place

When a start undoes a restore and the backup's copy of a folder is out of the home already, what lies in the folder's
place is the person's, or the log of a start that stayed closed. It goes into the `.imbatranim-rollback-…` folder under
a name that begins with `newer-` (1.769.0). The start then has its line for files that an earlier restore left behind,
and no start deletes that folder. The restore's model has the rule `NewWorkKept` for it, also with three refusals of the
disk. Ready for deploy.

## [2026-12-25] done | The notice about an undone restore waits for its reader

A start that undid a restore leaves an empty file in the home, `.imbatranim-undo-notice`, right before the undo file
goes (1.770.0). Every start that finds it has the notice, and the first desktop that asks gets it and deletes the file.
No backup holds the file. A disk that takes no new file doesn't end the undo: then only that start has the notice. The
words are the same, and the system log has its line once, from the start that did the undo. Ready for deploy.

## [2026-12-25] done | Compare with HEAD shows the committed file as it is

`showAtHead` takes the bytes from git and reads them as UTF-8, else as windows-1250 (1.772.0). The last line break is
there, so a file has only the differences it has, and an old Romanian file has its letters on both sides. Every other
git call keeps its text. The spec runs the real `execa`, which Node loads for it. Ready for deploy.

## [2026-12-25] done | One hunk of an old text file is staged as it is

`diff` reads each file's part of git's output in that file's own encoding, and `applyPatch` asks for that diff again to
turn the patch back into its bytes (1.773.0). The index has the same blob as after `git add -p`. A hunk whose lines with
letters are no longer in the diff is refused, unless every byte there is UTF-8. Ready for deploy.

## [2026-12-25] todo | The last hunk of a file with Windows line breaks isn't staged right

[The todo](todos/the-last-hunk-of-a-file-with-windows-line-breaks.md): git refuses it, or the last line loses its `\r`.

## [2026-12-25] done | Files' preview and the Media Player's subtitles read old text files

Both ask the server as before, and read the bytes only when it says that the file isn't UTF-8 (1.774.0). Then the kit's
`decodeFileText` reads them, as in Notepad. A UTF-8 file costs one request. Ready for deploy.

## [2026-12-25] todo | Files shows a card for a subtitle file, not its text

[The todo](todos/files-previews-no-subtitles.md) asks the owner whether `.srt` and `.vtt` get a text preview.

## [2026-12-25] done | A calendar file in an old encoding is imported with its letters

The Calendar's import reads an `.ics` with the kit's `decodeFileText` and takes a byte order mark off (1.775.0). A file
whose folded lines cut a UTF-8 letter in two is still read as UTF-8. Export stays UTF-8. Ready for deploy.

## [2026-12-25] done | Stage hunk asks git for one file's plain diff, and puts each hunk where it belongs (brief 244)

After a review of brief 244 (1.776.0). Only names inside the repository are asked about, one file in a call, and the diff
is git's own whatever the settings are. A hunk that is sent alone goes to its own place among equal blocks, and the last
line of a Windows file keeps its `\r`. The todo about that line break is closed. Ready for deploy.

## [2026-12-25] todo | Specs put an unset FILES_ROOT back as the text "undefined"

[The todo](todos/specs-put-an-unset-files-root-back-as-text.md) names the specs. A test that runs out of time then writes
into `apps/backend/undefined`, which was in git and is gone.

## [2026-12-25] done | The tests of the root scripts run in the gate

`npm test`, and so `npm run check`, starts with Node's test runner over `scripts/*.test.mjs` (1.778.0). Both files passed
as they were. Nothing to deploy.

## [2026-12-25] done | The download sizes of the icon sets are checked when the pin moves

The commit at which Fluent's 4.3 MB and WhiteSur's 4.9 MB were read stands beside them, and a script test compares it with
the pin (1.779.0). Its message says what to do, and the guide has the command that reads the sizes. Nothing to deploy.

## [2026-12-25] done | Renaming a launcher never damages its file

`renameOnDesktop` writes nothing when the server says that the launcher's file isn't UTF-8 (1.780.0). The desktop shows
the sentence it has, Could not rename "X". Ready for deploy.

## [2026-12-25] done | Notepad has no call that nobody uses

`useCreateDirectoryMutation` and the `createDirectory` it called are gone from Notepad (1.781.0). Files keeps its own two.
It goes along with the next deploy.

## [2026-12-25] done | Two built-in command sources with one name fail a test

`manifest.test.ts` finds every source that a built-in app or the shell declares in the registry (1.782.0). When two have
one group name, it fails and names the one that is left out. Nothing to deploy.

## [2026-12-25] done | The settings store holds a limited number of keys

`PUT /api/prefs` refuses a write that adds a key past 256, whole and with a 400 (1.783.0). A change of a key that is there
always goes through, and no stored row is removed. Ready for deploy.

## [2026-12-25] done | A Linux app that is removed quickly leaves the list

Linux apps and Updates read their lists again after every job, also one that ended before the first look and one from
another tab (1.784.0). Both take the rule from `useJobEnded`. Opening Settings still reads the installed apps once. Ready
for deploy.

## [2026-12-25] done | A maximised window that is snapped goes back to its own size

`snapWindow` keeps the floating place a window had before it was maximised, or the one un-maximising would give when a reload
lost it (1.786.0). The next window of the app opens at that size too. Ready for deploy.

## [2026-12-25] done | Logging off remembers where the open windows were

`rememberPlaces` in the window store keeps the place of every open window, and `endSession` calls it before the windows go
(1.787.0). It runs after every question about unsaved text, so a Cancel writes nothing. Of two windows of one app the one in
front decides. Ready for deploy.

## [2026-12-25] done | Files lists a folder again when you come back to it

A folder that is opened in Files shows the kept list at once and is read again behind it, and the window reads the folder it
shows when it comes to the front (1.788.0). One request each time; the selection and the scroll place stay. Ready for deploy.

## [2026-12-25] done | A Linux window that opens out of sight is quiet from its first moment

The tab tells the host at once that nobody sees a window that comes back on another workspace (1.789.0): `created()` calls
`syncShown()` after it has added the window. The 12 px that a floating window's corner leaves open stand in `covered.ts`, and a
test holds them to the themes' largest corner. Ready for deploy.

## [2026-12-26] done | An icon set is applied when it arrives, with Settings open or closed

The running download of an icon set is a small store of the tab, `iconDownload.ts` in Settings (1.791.0). It asks for the job once a
second until the job ends, with Settings open or closed, and then chooses the set or keeps the reason of the failure for
the next opening. Ready for deploy.

## [2026-12-25] approved | Briefs 277 to 281: the owner's yes to the drawings

[277](briefs/done/277-a-failed-restore-keeps-the-uploaded-backup.md),
[278](briefs/done/278-a-linux-apps-icon-fills-its-tile.md),
[279](briefs/done/279-settings-list-of-apps-shows-icons-at-full-size.md),
[280](briefs/done/280-search-results-in-start-have-their-icon.md) and
[281](briefs/done/281-files-tree-dialogs-and-trash-follow-the-icon-set.md) are free to build, 279 after 278. The
pictures are in `design/`, one folder for each. In the folder tree each folder keeps its own picture, open or closed.

## [2026-12-25] closed | Briefs 282 and 283, without a change of the code

[282](briefs/done/282-a-film-is-sharp-when-its-window-comes-back.md): a larger first picture makes one picture sharper
for 40 ms and the next ones worse, so nothing changes. [283](briefs/done/283-qt-apps-take-the-desktops-icons.md): Qt
apps keep their own icons, because the way to the desktop's brings a file dialog that fills the screen. The numbers
are in the two outcomes.

## [2026-12-26] done | Two apps that start at the same moment get two ports

An app server's port is written into its entry before it is tried (1.793.0), in `takePort` of `marketplace-servers.service.ts`,
so two searches that run side by side never try the same one. Ready for deploy.

## [2026-12-26] done | A clock that steps changes no wait and no count

The failures of the tab's video decoder (`frames.ts`) and the five lengths an app server is measured by
(`marketplace-servers.service.ts`) go by `performance.now()` (1.794.0). A correction of the machine's clock no longer
ends a lease or drops a failure. Ready for deploy.

## [2026-12-26] done | The tests that measured the machine wait for the thing itself

Eight test files (1.795.0): limits that fit real password checks, whole restores and 2,000 rows, and waits for the thing where
a fixed time stood. `vi.waitFor` with an `act` inside it can give up while that `act` is open, and then the next test
renders nothing; `WindowsButton.test.tsx` has a wait that doesn't. Three runs of every suite passed on a busy machine.
Nothing to deploy.

## [2026-12-26] done | Three pages say what the code does today

Rules 28 to 30 of [ui-conventions](wiki/ui-conventions.md) name today's hooks and file calls, and the host's protocol page
has one whole table with a right row for `toplevel_visible` (1.796.0). The guard's comment had lost its address the day
before.

## [2026-12-26] done | The docs site's path check sees three more shapes of a path

`namesFolder` finds a folder of the building machine in a file address, at the end of a sentence and after a line break that
JSON escapes (1.797.0), with the function and the cases of the docs-site skill. The docs README says what a hit means.

## [2026-12-26] done | A Linux app's setting survives a change of the desktop's look

The files that name the icon set are read again just before the rename (1.798.0). When an app saved one meanwhile, our copy
is thrown away and the name goes into the new text, three rounds at most. [ui-conventions](wiki/ui-conventions.md) no longer
points at the removed Markdown editor. Ready for deploy.

## [2026-12-26] done | An icon is asked for again after a lost connection

When a theme's icon fails, the kit's `ThemeIcon` asks its address once why (1.799.0). A 404 stands until the set changes.
Everything else waits for one timer and is asked for again, so the desktop no longer mixes two icon sets until it is loaded
again. Ready for deploy.

## [2026-12-26] done | The idle cover asks every covered Linux window before it comes

At the deadline the tab shows every covered Linux window for 4 s and decides after it (1.800.0). A build that starts to print
long after its window was covered holds the cover off now, and a terminal that stopped printing no longer holds it off for one
period too many. Ready for deploy.

## [2026-12-26] finding | An open GTK 4 app can follow a new icon set, but not with its icons alone

[Brief 271](briefs/done/271-an-open-gtk-4-app-follows-a-new-icon-set.md) was tried and stopped by its own rule; no code
changed. Once the bus lists our Settings portal, GTK 4 takes every setting from it: larger text, a title bar with the close
button alone, and a plain GTK 4 app that goes dark. A portal that also answers today's values leaves only the last of these. The
brief stays in todo with the question for the owner.

## [2026-12-26] decision | A plain GTK 4 app may go dark with the desktop

The owner said yes to the one change a person sees when an open GTK 4 app follows a new icon set. [Brief
271](briefs/done/271-an-open-gtk-4-app-follows-a-new-icon-set.md) is written again for that way: the portal answers every
setting that GTK 4 asks it for, from GTK 4's own file where the file has the value and with today's value otherwise. The
approved pictures are in `design/271-an-open-gtk-4-app-follows-a-new-icon-set/`.

## [2026-12-26] done | A failed unpacking says why, not which command ran

A full disk, the time limit and a damaged file each have their own sentence in Files, and a full disk has one in a restore
(1.803.0). `tar` is another program, so the reason is read from the error lines it wrote, and those go to the server's log.
What still shows a raw error is in [a todo](todos/raw-errors-an-unpacking-can-still-show.md). Ready for deploy.

## [2026-12-26] done | A backup with long file names can be read

`readTarListing` takes the list of an archive line by line (1.804.0), so the number of entries ends it, as the docs say, and not
a buffer of 32 MB. One list may have 128 MB; a made-up backup near that takes the server to 1.3 GB for some seconds. Ready for
deploy.

## [2026-12-26] done | A home with a read-only folder restores from its own backup

The restore opens such folders while it works and gives each its mode at the end, also what was put into them since (1.805.0). The
delete of a working folder no longer stops at a part that is already gone, which Extract had too. The Trash can't delete a
read-only folder: [a todo](todos/the-trash-keeps-a-read-only-folder-for-good.md). Ready for deploy.

## [2026-12-26] brief | The Trash and read-only folders

[Brief 284](briefs/done/284-the-trash-deletes-and-gives-back-a-read-only-folder.md) is filed from the todo that brief 274's
builder wrote: a read-only folder in the Trash can't be deleted or given back, and Empty Trash stops at it.

## [2026-12-26] done | A read-only folder at the top of the home restores too

Linux moves no such folder into another one, so the restore opens it first, and the undo file has its mode (1.807.0). An undo gives
the mode back whether it moved the folder or found it in its place. The model of the restore has that as a rule, and a real
process was stopped after each step. Ready for deploy.

## [2026-12-26] done | A long restore is followed to its end when its request is cut

The request still answers at the end. When something in between cuts it, Settings asks the server every two seconds what became of
the restore (1.808.0). A 401 means that it is done, because a restore ends every session. A folder with files that could not go back is
named after the next sign-in. Ready for deploy.

## [2026-12-26] done | The Trash deletes and gives back a read-only folder

Files can delete such a folder too, which answered 500 before (1.809.0). It keeps its mode in the Trash and where it came from. Empty Trash
goes on after an item that can't be deleted, and still answers with the first error. The functions that open and close folders are in
one file that the archive, the restore and the Trash share. Ready for deploy.

## [2026-12-26] done | A stopped restore is undone beside another user's folder

A start gives no mode to an old folder that has it already (1.810.0), because only its owner may do that. The correction is in
[brief 275](briefs/done/275-a-read-only-folder-at-the-top-of-the-home-restores.md). Ready for deploy.

## [2026-12-26] done | A refused delete in the Trash leaves the modes, and is in the log

When an item in the Trash can't go whole, the folders that are left keep their modes, and an emptying that is refused in part is
recorded with how many items went and how many stayed (1.811.0). The correction is in
[brief 284](briefs/done/284-the-trash-deletes-and-gives-back-a-read-only-folder.md). Ready for deploy.

## [2026-12-26] brief | What the review of the restore briefs left

A read-only review of briefs 272 to 276 and 284 gave two briefs and one todo.
[Brief 285](briefs/done/285-a-cut-restore-tells-what-became-of-it.md): a restore whose request was cut tells a failure
at the next desktop, counts only the server's own 401, and ends at the server's 503.
[Brief 286](briefs/done/286-files-deletes-a-read-only-folder-for-good.md): the delete for good in Files and the
clean-up of a half copy delete a read-only folder as the Trash does. The todo
[A backup with very long names needs more memory than the proposed
cap](todos/a-backup-with-very-long-names-needs-more-memory-than-the-cap.md) holds the measurements of brief 273
beside the cap.

## [2026-12-26] done | A failed restore keeps the uploaded backup

When a restore fails and the home is as it was, the server keeps the upload for another half hour and says so, and the box in Settings stays
(1.813.0). A person frees some space, types RESTORE again and uploads nothing. A backup that is the reason itself goes as before. One that
didn't fit when it was uploaded can be tried too. Ready for deploy.

## [2026-12-26] done | Files deletes a read-only folder for good

Shift+Delete, and a delete where there is no Trash, take a folder that its owner can't write into (1.814.0). A copy of a folder that fails half way
takes its half copy away, also with such a folder in it, and says its own reason. Ready for deploy.

## [2026-12-26] done | A Linux app's icon is as large as the others

On the desktop and in Start a Linux app's icon fills its place, with no white tile, and a chosen one gets the edge a built-in one has
(1.815.0). An app without an icon keeps the tile. Ready for deploy.

## [2026-12-26] done | The list of apps in Settings shows its icons at full size

Each icon is 28 px with no box around it, by the tile of Start's list, which both import now (1.816.0). The words stand 5 px further to
the right. Ready for deploy.

## [2026-12-26] done | Every result in Start's search has its icon

A file or folder has the icon the desktop gives it, a command that of the app it acts in, and anything else a magnifier (1.817.0). The
tile was empty for all three before. Ready for deploy.

## [2026-12-26] done | The folder tree, the file dialogs and the Trash follow the icon set

Under Fluent or WhiteSur they draw the pictures that the list in Files has, at 16 px (1.818.0). An open folder in the tree keeps its own
picture. With our own set nothing changes. Ready for deploy.

## [2026-12-26] done | A cut restore tells what became of it

A restore that fails after its request was cut leaves "Restore failed" and the reason for the next desktop (1.819.0). Before, one that failed after the
sessions had ended was told as done. Settings takes only the server's own 401 for the end, stops at its 503 and after five minutes without an answer,
and tells a second try whose request never arrived apart from the first. Ready for deploy.

## [2026-12-26] done | An open GTK 4 app follows a new icon set

It takes the new set and the mode within two seconds (1.820.0), and a plain GTK 4 app is dark on a dark desktop. GTK 4 reads all its settings
from our Settings portal now, which answers what the app's own file says or else GTK 4's own value. Ready for deploy.

## [2026-12-26] todo | What brief 271 left

[Brief 271](briefs/done/271-an-open-gtk-4-app-follows-a-new-icon-set.md) is accepted with ten lines of GTK 4's settings list that differ: a
portal can't say "not set", and the captures show that nothing else moved. Its walk found a fault that is older than the brief:
[a dead key gives the plain letter in a GTK 4 app](todos/a-dead-key-gives-the-plain-letter-in-a-gtk-4-app.md).
[What Linux apps' icons left open](todos/what-linux-apps-icons-left-open.md) has one more line, about font hinting.

## [2026-12-26] todo | Brief 205 waits: what the Wayland walk found

[Brief 205](briefs/superseded/205-linux-apps-start-on-wayland.md) walked Chromium, VSCodium and two SDL games before and
after, and changed nothing: each of its four variables left an app worse or moved nothing. Chromium doesn't start in the
container at all without its sandbox switched off, VSCodium ends on Wayland because the shared memory folder is 64 MB,
and an SDL game finds no OpenGL. The brief is in `blocked/` with its tables, and
[What the Wayland walk found](todos/what-the-wayland-walk-found.md) has the ten points.

## [2026-12-26] done | Linux apps use the desktop's file dialog

Firefox and GTK 4 apps open and save files in the desktop's own dialog (1.823.0), several files at once with Ctrl, Shift or a held finger.
A closed tab or ten minutes without an answer tells the app "cancelled". Mousepad, GIMP and LibreOffice keep their own file window: GTK 3's
switch for ours changes an app's font and title bar, and brought Mousepad no other dialog. The table is in
[the decisions page](wiki/decisions-linux-apps-input-files-look.md#linux-apps-ask-for-files-in-the-desktops-own-dialog). Ready for deploy.

## [2026-12-26] brief | Chromium's sandbox, and a save over a file in another folder

Two briefs are filed. [Brief 287](briefs/done/287-a-trial-of-chromiums-sandbox-in-the-container.md) measures the three
known ways for Chromium and VSCodium to start in the container, in throwaway containers, and ships nothing: it ends with
the owner's choice. [Brief 288](briefs/done/288-saving-over-a-file-in-another-folder-asks-first.md) comes from a note of
brief 226's builder: the Save dialog asks before it replaces a file only in the folder it shows, and Linux apps save
through it now.

## [2026-12-26] done | A save over a file in another folder asks first

The desktop's Save dialog asks before it replaces any file the typed name points at (1.826.0), not only one in the folder shown. It reads that
folder once, at Save. A folder that can't be read saves nothing, and a typed folder opens. The rules are on
[the decisions page](wiki/decisions-linux-apps-input-files-look.md#linux-apps-ask-for-files-in-the-desktops-own-dialog). Ready for deploy.

## [2026-12-27] done | A Linux app that hangs can be closed

× on a Linux window also asks the app whether it answers (1.827.0). After 5 s without an answer the desktop offers Wait and Force quit, and
a late answer closes the dialog. "Force quit…" is in every Linux window's taskbar menu too, which is the way out for an X11 app. The rules are on
[the decisions page](wiki/decisions-linux-apps-built.md#a-linux-app-that-hangs-is-ended-only-by-the-owner). Ready for deploy.

## [2026-12-27] done | A Linux app's dialog stays with its window

"Save as" in a Linux app opens centred on its window, stays above it, and is raised, minimised and moved with it, as one taskbar button
(1.828.0). A press on a window with a modal dialog goes to the dialog. An X11 app's dialog, and a GTK 3 app's, never says it is modal. The rules are on
[the decisions page](wiki/decisions-linux-apps-built.md#a-linux-apps-dialog-and-its-window-act-as-one). Ready for deploy.

## [2026-12-27] done | A Linux app opens where it was started

A slow Linux app used to open on whatever workspace was on the screen, over what the owner was typing. Now it opens on the workspace it was
started from, behind the window the owner works in, and the workspace's pip shows that it waits (1.829.0). One that was waited for opens on top, and
now takes the keyboard, which stayed on the Start button before. The rules are on
[the decisions page](wiki/decisions-linux-apps-built.md#a-linux-app-opens-on-the-workspace-it-was-started-from). Ready for deploy.

## [2026-12-27] done | Chromium's sandbox, measured in throwaway containers

[Brief 287](briefs/done/287-a-trial-of-chromiums-sandbox-in-the-container.md) shipped nothing. Four rules on top of Docker's seccomp profile bring up
Chromium and VSCodium with their sandbox on, and one rule fewer fails. They let every program in the container make a user namespace, with mounting
still refused. The setuid helper needs a capability, and `--no-sandbox` leaves no wall but the container. The table and the recommendation are in
[research-chromium-sandbox.md](wiki/research-chromium-sandbox.md), the owner chooses, and `infrastructure/check-user-namespaces.sh` says what a
host allows. The server allows the four rules.

## [2026-12-27] todo | A seventh busy-machine failure, and two leftovers of the save dialog

The check of brief 288 failed once in one backend case beside two other heavy jobs and passed six times alone. It is
written into [the busy-machine todo](todos/tests-that-fail-when-the-machine-is-busy.md). The builder of 288 saw a
confirm box with no greatest width and a typed folder that becomes a file. Both are in
[a new todo](todos/two-leftovers-of-the-save-dialogs-question.md).

## [2026-12-27] done | The desktop has a second address

`EXTRA_ADDRESSES` names more addresses for the desktop, each with a Browser proxy of its own, so a private network can stand beside the public
address. The request's host picks the answers, and an unlisted host gets the main address's. Unset, every header is what it was. Two names behind
a Caddy were walked; Tailscale Serve itself is untested, and the steps for it are in `infrastructure/README.md`. Ready for deploy.

## [2026-12-27] done | Typed letters show at once on a slow link

On a link slower than 30 ms the Terminal shows a letter typed at the prompt at once, at 60% strength, until the shell sends it back. With 100 ms
added, the p95 from key to letter went from 121 ms or more to under 4. A wrong guess leaves nothing behind, and a password question never shows
one. The rules are on
[the Terminal's decisions page](wiki/decisions-terminal.md#letters-typed-at-the-prompt-show-before-the-shell-answers). Ready for deploy.

## [2026-12-27] done | Full screen is full screen

A Linux app that asks for full screen fills the browser tab and is told so, where its window was only maximised before. The taskbar is away while it is
in front, and its end puts the window back exactly. mpv, Firefox, Mousepad and xterm were walked. The walk also found that a workspace key left Ctrl held
in a Linux app, which is mended. The rules are on
[the decisions page](wiki/decisions-linux-apps-built.md#a-linux-apps-full-screen-fills-the-browser-tab). Ready for deploy.

## [2026-12-27] done | Snapped windows share their edge

Dragging the edge between two snapped windows moves both, with no gap at any width, and each workspace keeps where its lines are through a reload.
Beside a Linux app the picture has its new width 118 ms after the pointer stops (median of 15), over the tenth of a second the brief asked for: the
host's 33 ms steps are part of it. [Brief 214](briefs/done/214-snapped-windows-share-their-edge.md) has the numbers. Ready for deploy.
## [2026-12-27] done | The next tab continues your desktop

A new tab, on any device, goes on with the desktop that was left last: windows, workspace, shells and Linux apps. Two tabs open together stay two
desktops, and one page writes each. A window keeps a place for each size of screen, so a phone in between changes nothing on the laptop. After a
restart of the server the windows come back and the programs don't. A new tab asks the server once, and with 100 ms added its desktop took a press
a quarter of a second after it was drawn. In the kit, still 1.11.0, `renewDesktopSessionId` takes an optional id: the desktop the tab goes on with.
The rules are on [the decisions page](wiki/decisions-sessions-and-weight.md#how-the-next-tab-finds-it). Ready for deploy.
## [2026-12-27] done | An app being uninstalled takes no install

An uninstall waits up to five seconds for the app's server to end. An install in that time lost its job or its files, or brought the app back
later, and a window could start a server that outlived the app. An install, one from a URL and a window's request for the server are now told
that the app is being uninstalled. The path that the model of app installs still finds is
[a todo](todos/a-second-checks-clone-goes-with-the-first-install.md). Ready for deploy.

## [2026-12-27] done | An install that a restart cut off says so

An accepted install was in memory alone, so a restart in the middle left "Not installed" and no word about it. The database now keeps each
accepted install until the app is installed or uninstalled (step 21), and after a restart its row in the Marketplace says that it failed and why.
Nothing starts again by itself: a build that took the server down would do that at every start. The walk left two todos:
[the row of a failed install](todos/what-the-row-of-a-failed-install-lacks.md) and
[a damaged record](todos/an-app-from-a-url-with-a-damaged-record-isnt-listed.md). Ready for deploy.

## [2026-12-27] done | The OS itself stays small

`scripts/bench/memory.mjs` reads what the OS itself holds in three states of the production image and fails over a limit: 50 MiB at rest, 58 in use and
78 after heavy work. The Linux package list goes 5 minutes after the last search and is collected, which took the third state from 77 to 62. The Linux
apps page no longer reads it back to say that it is ready. The readings, and what was left as it is, are on
[the results page](wiki/research-memory-measured.md). Ready for deploy.
## [2026-12-27] done | Windows come back with what was open

Notepad, Code Editor, Files, Image Viewer, Media Player and Calendar come back where they were, after a reload and in the next tab. Text that was
never saved is a draft on the server that comes back with its window, or in the next empty editor once no kept desktop has it. No backup holds
drafts, and they go after 30 days. An app gets its file again but not the folder around it, which is a question for the owner. The rules are in
[the outcome](briefs/done/218-windows-come-back-with-what-was-open.md). Ready for deploy.

## [2026-12-27] done | Large photo folders open with small pictures

Image Viewer's date grid shows a 256 px WebP for a picture without a camera's preview: 0.43 MB instead of 396 for 200 screenshots. On a 100 Mbit/s link the first visit takes half the time or less and later ones under a second; on the server's own machine the first is no faster than before.
`vipsthumbnail` makes it, one short process per picture, and the image is 36 MiB larger. The result is a cache that no backup holds. How it works is
in [the architecture page](../docs/architecture.md#small-pictures-for-a-folder-of-large-ones). Ready for deploy.
## [2026-12-27] done | A desktop keeps running when its tab goes

Closing a tab leaves its desktop on the server. Terminal jobs finish, Linux apps freeze after 30 seconds and wake when the tab is back, and all of
it ends after 24 hours (`DESKTOP_KEEP_HOURS`), at a log off, or at a restore. A new password ends every desktop but the one of the tab that changed
it. foot and Firefox, left for an hour, used no processor time and came back with their text. The rules are on
[the decisions page](wiki/decisions-sessions-and-weight.md#how-a-left-desktop-is-kept). Ready for deploy.

## [2026-12-27] done | The Marketplace's socket proxy looks at the sign-in again before it connects a tab

It does so once the app's server has answered, as the Terminal and the Linux windows do since [brief 216](briefs/done/216-a-desktop-keeps-running-when-its-tab-goes.md).
## [2026-12-27] done | Two tabs that ask for one shell both get an answer

A duplicated tab asks for the shell of the tab it was made from. When two asked at once, each started a ping of its own: the timer of the first one
dropped a tab that had answered, and that asker got an empty Terminal. They wait for one ping now. The first one that asked gets the shell of a tab
that is gone, and the others are told. The path came from [brief 180](briefs/done/180-a-checked-model-of-app-installs-and-terminal-sessions.md)'s
model. See [the outcome](briefs/done/291-two-tabs-that-ask-for-one-shell-both-get-an-answer.md). Ready for deploy.

## [2026-12-27] done | What a page says while it waits for its shell counts

A page on a new network asks for its shell, and the server waits up to 2 seconds for the old connection to answer. What the page sent in that time was
lost: a command that was typed, and that its window was closed, so the shell ran on for a day. It is kept now until the shell is the page's own, and
counts only then. A page that has been signed out meanwhile changes nothing. See
[the outcome](briefs/done/292-what-a-page-says-while-it-waits-for-its-shell-counts.md). Ready for deploy.

## [2026-12-27] done | Checked models of app installs and terminal sessions

Two TLA+ models with their skills, `verify-app-installs` and `verify-terminal-sessions`, and [docs/user-flows.md](../docs/user-flows.md) with five
charts. A checker tried the steps of an install and of a Terminal's shell in every order and found nine paths that broke a rule. Eight are fixed
the same day, by briefs [289](briefs/done/289-an-app-being-uninstalled-takes-no-install.md) to
[292](briefs/done/292-what-a-page-says-while-it-waits-for-its-shell-counts.md), and the ninth is
[a todo](todos/a-second-checks-clone-goes-with-the-first-install.md). `npm run check` fails now when code changes under a model. See
[the outcome](briefs/done/180-a-checked-model-of-app-installs-and-terminal-sessions.md).

## [2026-12-27] todo | What the briefs of 27 December left

Eight todos from the builders' reports of briefs 212 to 225 and 289 to 292: a Linux app's picture trails a dragged edge,
the session bus outlives a server without a Wayland host, a reload brings back the window of an uninstalled app,
Notepad's Save button is cut off on a touch phone, a Terminal could reconnect after an ended sign-in, the host writes
frames ahead of waiting messages, a notification sent while no tab is open is lost, and a Terminal closed while offline
leaves its shell. Each is in [todos/](todos/). [Brief 219](briefs/blocked/219-your-desktop-moves-to-the-device-in-your-hand.md)
has a note from the builder of 217. [status.md](wiki/status.md) names the fourteen briefs closed that day, and its line
about the memory limit gives the README's numbers.
## [2026-12-27] done | A socket that errors while it waits is ended

Every WebSocket of the Terminal, the Linux windows and the Browser's relay has an `error` listener from the moment it opens. A socket that
errors while it waits, or while it is refused, is ended and takes no shell and no desktop. The tab that has them keeps them, and the server
runs on. A mend of [brief 292](briefs/done/292-what-a-page-says-while-it-waits-for-its-shell-counts.md).

## [2026-12-27] done | The Media Player opens MKV films

An MKV, or a film the browser refuses, is rewrapped in the tab and played in the same player, and Dolby sound is decoded there too. The server
only sends the file. MP4, WebM and MP3 load none of the new code. A film in HEVC still needs a device that decodes it, and the player says so.
A large film over a slow link starts and seeks slowly, which the owner accepted. The packages, their licences and sizes are on
[the decisions page](wiki/decisions-sessions-and-weight.md#the-browsers-own-player-first-and-an-mkv-rewrapped-in-the-tab); what was measured and
what is left are in [the outcome](briefs/done/224-the-media-player-opens-mkv-films.md). Ready for deploy.

## [2026-12-27] todo | Briefs 293 to 334 filed: the open todos become briefs

The owner had the Backlog's open todos read on 2026-12-27 and asked for every item to be built, with two rules: stored
data stays as it is, and a person sees no difference without an approved drawing. Each item was checked again in the
code before it became a brief. Nothing was built.

- [Brief 293](briefs/done/293-a-long-listing-of-a-backup-takes-less-memory.md), The preview of a backup with very long
  names takes about half the memory: the long listing of a tar is read line by line and not kept, and a path no longer
  copies its name.
- [Brief 294](briefs/done/294-the-later-of-two-zip-entries-with-one-name-wins.md), Of two zip entries with one name,
  the later one is what lands on the disk: a zip that writes one path twice always leaves the later one, as `unzip -o`
  does.
- [Brief 295](briefs/done/295-files-previews-the-text-of-a-subtitle-file.md), Files previews the text of a subtitle
  file: the preview pane shows the text of an .srt or .vtt file.
- [Brief 296](briefs/done/296-a-restore-says-that-the-disk-is-full-for-the-database-too.md), A restore says that the
  disk is full when the database runs out of room too: a restore whose database fills the disk answers with the
  sentence for a full disk.
- [Brief 297](briefs/done/297-files-lists-the-start-of-a-tar-with-very-many-files.md), Files lists the start of a tar
  with very many files and doesn't call it damaged: a tar with more names than fit into 32 MB opens in Files with the
  start of its list.
- [Brief 298](briefs/done/298-extract-says-that-a-folder-is-read-only.md), waits for its drawing, Extract says in
  plain words that a folder is read-only: an unpacking into a folder that can't be written says so and names the
  folder.
- [Brief 299](briefs/done/299-the-backend-tests-take-their-temp-folders-away.md), The backend's tests take their
  temporary folders away: no backend spec leaves a folder in the temp folder.
- [Brief 300](briefs/done/300-the-backend-tests-have-a-home-of-their-own.md), The backend's tests have a home folder
  of their own from the start: Jest points FILES_ROOT at a temporary folder for every backend test, so none can write
  beside the source or into a real home.
- [Brief 301](briefs/done/301-a-question-with-a-long-name-fits-the-screen.md), waits for its drawing, A question
  with a long file name fits the screen: the kit's confirm box is never wider or higher than the screen, and a long
  name in it wraps.
- [Brief 302](briefs/done/302-the-save-dialog-says-when-a-typed-folder-isnt-there.md), waits for its drawing, The
  save dialog says when a typed folder isn't there: a name that ends in a slash and names no folder no longer becomes
  a file.
- [Brief 303](briefs/done/303-the-web-build-lists-the-licences-of-its-packages.md), The web build carries the licence
  texts of every package in it: the desktop's build writes a file with the licence of every package it bundles, and
  the notice by hand is checked against what is installed.
- [Brief 304](briefs/done/304-the-command-palette-puts-the-named-app-first.md), The command palette puts the app you
  name first: an app's name typed into the command palette puts that app first, so Enter opens it.
- [Brief 305](briefs/done/305-notepads-bar-grows-with-its-buttons-on-a-touch-screen.md), Notepad's bar grows with its
  buttons on a touch screen: on a touch screen Notepad's bar is as high as its buttons and wraps when they don't fit.
- [Brief 306](briefs/done/306-a-dead-key-makes-its-letter-in-every-linux-app.md), A dead key makes its letter in every
  Linux app: a dead key and a letter give the accented letter in GTK 4 apps too.
- [Brief 307](briefs/done/307-search-hides-the-launchers-the-desktop-hides.md), Search doesn't list a launcher that
  the desktop hides: search leaves out the launcher of an app that is gone or turned off.
- [Brief 308](briefs/done/308-a-linux-window-is-announced-before-its-first-picture.md), A Linux window is announced
  before its first picture: the host sends what waits in the outbox before the frames of the same step.
- [Brief 309](briefs/done/309-sdl-games-play-with-their-sound-on.md), SDL games start and play with their sound on: a
  game made with SDL no longer ends at its start on the desktop's sound server.
- [Brief 310](briefs/done/310-a-game-that-needs-opengl-opens.md), A game that needs OpenGL opens, or we know what it
  would cost: software OpenGL comes with the first SDL game, or its numbers are on a page.
- [Brief 311](briefs/done/311-an-x11-app-pastes-romanian-letters-whole.md), An X11 app is offered only the text types
  that can hold the text: text with letters outside Latin-1 is no longer offered to X11 apps as STRING.
- [Brief 312](briefs/done/312-gtk-3-apps-with-their-own-title-bar-get-three-buttons.md), waits for its drawing,
  Linux apps with their own title bar show Minimise and Maximise too: a GTK 3 app that draws its own title bar has the
  same three buttons as every window.
- [Brief 313](briefs/done/313-an-x11-app-that-starts-full-screen-is-full-screen.md), An X11 app that starts full
  screen is full screen: the host reads an X11 app's wish for full screen from before its window shows.
- [Brief 314](briefs/done/314-linux-apps-without-a-name-dont-share-a-place.md), A Linux app that gives no name doesn't
  open where another one was: a Linux app without an id no longer opens where another nameless app was closed.
- [Brief 315](briefs/done/315-a-snapped-window-that-is-maximised-keeps-its-own-size.md), A snapped window that is
  maximised keeps its own size: maximising a snapped window no longer makes its half the size it floats at.
- [Brief 316](briefs/done/316-a-damaged-window-record-costs-one-window.md), A damaged record in the saved layout costs
  one window, not all: a window's record that can't be read is skipped at a reload, and the others open.
- [Brief 317](briefs/done/317-a-linux-apps-picture-keeps-up-with-a-dragged-edge.md), A Linux app's picture keeps up
  with a dragged edge: a window with a new size no longer waits for the host's next step.
- [Brief 318](briefs/done/318-a-linux-window-opens-as-tall-as-its-picture.md), A Linux window with our title bar opens
  as tall as its picture: a Linux app's window no longer cuts the bottom ten pixels in the Apricot look.
- [Brief 319](briefs/done/319-the-session-bus-ends-with-its-session.md), A session bus never outlives its session: the
  session bus is counted from the moment it starts, so its session's end stops it.
- [Brief 320](briefs/done/320-the-linux-apps-pages-say-what-is-true.md), The pages about Linux apps say what is true
  today: the linux apps pages catch up with x11 copy and paste, cursors, notifications and icons.
- [Brief 321](briefs/done/321-notifications-wait-for-the-next-tab.md), A notification sent while no tab shows the
  desktop is in the next tab's bell: notifications of a left desktop are kept, the last 50, and the next tab finds
  them unread in its bell.
- [Brief 322](briefs/done/322-the-folder-comes-back-with-the-window.md), Image Viewer, Media Player and Notepad have
  their folder again after a reload: after a reload or in the next tab, Image Viewer, Media Player and Notepad have
  the folder that the desktop gave their window before.
- [Brief 323](briefs/done/323-a-window-whose-app-was-uninstalled-closes.md), A window whose app was uninstalled closes
  after a reload: a kept window whose Marketplace app is gone closes once the list of apps is known, and one whose app
  is late says "Loading…".
- [Brief 324](briefs/done/324-an-accepted-installs-clone-stays-until-it-is-built.md), The clone of an accepted install
  stays until it is built: the clean-up after one install leaves the clone of the next one that was accepted.
- [Brief 325](briefs/done/325-install-works-on-the-failed-row-of-an-app-from-a-url.md), Install works on the failed
  row of an app from a URL: install on the failed row of an app from a URL builds the commit that was checked and
  trusted, and no longer answers "Not Found".
- [Brief 326](briefs/done/326-a-failed-installs-row-can-be-ended-and-read.md), waits for its drawing, The row of a
  failed install can be ended and its reason read: a failed update has a button that puts its row back, and the whole
  reason can be read on a phone.
- [Brief 327](briefs/done/327-a-failed-install-with-a-damaged-record-can-be-cleared.md), waits for its drawing, A
  failed install whose record is damaged is named and can be cleared: a failed install from a URL whose stored record
  no longer reads has a line in the Marketplace and a way to clear it.
- [Brief 328](briefs/done/328-a-terminal-closed-while-offline-ends-its-shell.md), A Terminal that is closed while
  offline ends its shell at the next connection: a Terminal window that is closed without a connection ends its shell
  once the connection is back.
- [Brief 329](briefs/done/329-a-terminal-reconnects-after-an-ended-sign-in.md), waits for its drawing, A Terminal
  has a Reconnect button after an ended sign-in: after an ended sign-in a Terminal comes back to its shell with
  Reconnect, without a reload of the page.
- [Brief 330](briefs/done/330-a-film-without-a-colour-matrix-has-the-right-colours.md), A rewrapped film that names no
  colours looks as it does in the browser's own player: a rewrapped film that doesn't name its colour matrix gets the
  one that the browser's own player would assume.
- [Brief 331](briefs/done/331-a-film-plays-the-sound-track-the-browser-can.md), A film whose first sound track can't
  be played plays the next one that can: a film whose main sound is DTS or TrueHD plays another track in the same
  language when it has one.
- [Brief 332](briefs/done/332-a-silent-film-says-why.md), waits for its drawing, A film whose sound can't be played
  says so: a film that plays without its sound names the kind of sound that is missing.
- [Brief 333](briefs/todo/333-an-mkv-at-4x-drops-no-more-than-its-mp4.md), An MKV at four times the speed plays about
  as smoothly as its MP4: the frames that a rewrapped film drops at 4x are explained, and mended where the cause is
  ours.
- [Brief 334](briefs/done/334-the-media-player-fits-a-phone.md), waits for its drawing, Every control of the Media
  Player can be reached on a phone: in a narrow window the Media Player's queue stands under the film and its controls
  take two rows.

## [2026-12-27] decision | Brief 205 closes without a build, and two todos close

The owner was asked how Chromium and VSCodium should start in the container, and left both out: no seccomp rule for user
namespaces and no `--no-sandbox`. [Brief 205](briefs/superseded/205-linux-apps-start-on-wayland.md) stood on those two
apps, so it is closed without a build, and the points of [the Wayland walk](todos/what-the-wayland-walk-found.md) that are
about them need nothing more. Firefox stays the browser and Code Editor the editor. Two todos have no open point left and
are closed: [the icons of Linux apps](todos/what-linux-apps-icons-left-open.md) and
[the unused exports and git briefs](todos/what-the-unused-exports-and-git-briefs-left.md).

## [2026-12-27] unblocked | Brief 298: the owner's yes to the drawing

[Brief 298](briefs/done/298-extract-says-that-a-folder-is-read-only.md) is free to build. The pictures, their README
and the sketch are in `design/298-extract-says-that-a-folder-is-read-only/`. Moved from `blocked/` to `todo/`.

## [2026-12-27] unblocked | Brief 301: the owner's yes to the drawing

[Brief 301](briefs/done/301-a-question-with-a-long-name-fits-the-screen.md) is free to build. The pictures, their
README and the sketch are in `design/301-a-question-with-a-long-name-fits-the-screen/`. Moved from `blocked/` to
`todo/`.

## [2026-12-27] unblocked | Brief 326: the owner's yes to the drawing

[Brief 326](briefs/done/326-a-failed-installs-row-can-be-ended-and-read.md) is free to build. The pictures, their
README and the sketch are in `design/326-a-failed-installs-row-can-be-ended-and-read/`. Moved from `blocked/` to
`todo/`.

## [2026-12-27] unblocked | Brief 327: the owner's yes to the drawing

[Brief 327](briefs/done/327-a-failed-install-with-a-damaged-record-can-be-cleared.md) is free to build. The owner
chose the wording of the line beside it: no capital, no full stop, and it ends "Clear it". The pictures, their README
and the sketch are in `design/327-a-failed-install-with-a-damaged-record-can-be-cleared/`. Moved from `blocked/` to
`todo/`.

## [2026-12-27] unblocked | Brief 329: the owner's yes to the drawing

[Brief 329](briefs/done/329-a-terminal-reconnects-after-an-ended-sign-in.md) is free to build. The owner chose the
shorter sentence, B: "Session ended. Press Reconnect to come back to this shell." The pictures, their README and the
sketch are in `design/329-a-terminal-reconnects-after-an-ended-sign-in/`. Moved from `blocked/` to `todo/`.
## [2026-12-27] done | A snapped window that is maximised keeps its own size

Maximising a snapped window kept its half as the place to go back to, so restoring it, and the app's next window, came out as large as that half.
It keeps the place from before the snap now. [Brief 315](briefs/done/315-a-snapped-window-that-is-maximised-keeps-its-own-size.md). Ready for deploy.

## [2026-12-27] done | A damaged record in the saved layout costs one window

One damaged entry in the list the tab keeps stopped every window from coming back after a reload. The check that the server's copy of the desktop
went through reads the tab's list too now, so only the damaged window is missing.
[Brief 316](briefs/done/316-a-damaged-window-record-costs-one-window.md). Ready for deploy.

## [2026-12-27] done | A Linux window with our title bar opens as tall as its picture

The window of a Linux app that leaves its title bar to the desktop was sized with the classic bar's 30 px in every look, so Apricot, whose bar is 40,
cut ten rows off the picture. One function answers the bar's height now, for the window and for the smallest height at a shared edge.
[Brief 318](briefs/done/318-a-linux-window-opens-as-tall-as-its-picture.md). Ready for deploy.

## [2026-12-27] done | The folder comes back with the window

After a reload and in the next tab, Image Viewer, Media Player and Notepad may read the folder of their file again. The kept layout names only the id
the window had, and the server gives the new window the folder it had given that one. The rules are on
[the decisions page](wiki/decisions-sessions-and-weight.md#the-folder-comes-back-with-the-window). Pictures that Notepad attached itself stay empty,
which is [a todo](todos/a-notes-assets-folder-doesnt-come-back.md). Ready for deploy.

## [2026-12-27] done | A Linux app without a name keeps no place

Every Linux app that gives no name of its own shared one remembered place, so it could open where another program was. None is kept or read for them
now, and they open in the middle. [Brief 314](briefs/done/314-linux-apps-without-a-name-dont-share-a-place.md). Ready for deploy.

## [2026-12-27] done | A window whose app was uninstalled closes

A tab that reloads after another one uninstalled an app had that app's window back, with "Unknown app" in it. It closes now, once the list of installed
apps was read, also in a new tab that takes the desktop. A window whose app is only late says "Loading…" until then.
[Brief 323](briefs/done/323-a-window-whose-app-was-uninstalled-closes.md). Ready for deploy.
## [2026-12-27] done | The backend's tests take their temporary folders away

Both backend suites leave nothing in the temp folder but the caches of Jest and Node. Besides the four places of
[brief 299](briefs/done/299-the-backend-tests-take-their-temp-folders-away.md), the spec with the real session bus left a folder now and then:
`rmSync` stops without a word when another process takes a file away under it, and `rm` of `fs/promises` goes on. Nothing to deploy.

## [2026-12-27] done | The backend's tests have a home folder of their own

Both Jest settings start with a setup file that points `FILES_ROOT` at a temporary folder, whatever the shell has. A test that runs out of time and
writes late no longer makes a folder "undefined" in the repo, and never writes into a real home. The folder goes when Jest's process ends, not in a
global teardown: such a test can go on after that one too. [Brief 300](briefs/done/300-the-backend-tests-have-a-home-of-their-own.md). Nothing to
deploy.

## [2026-12-27] done | The web build carries the licence texts of its packages

The desktop's `licenses/` folder has the licence of each of the 112 packages behind its scripts, written by Vite's own setting, Monaco's notices out of
the installed package, and the licence of the four fonts. A test in `scripts/` says when a new version makes the Media Player's notice wrong. Nothing
on a screen changed, and the desktop asks for none of the files. [Brief 303](briefs/done/303-the-web-build-lists-the-licences-of-its-packages.md).
Ready for deploy. Two things are left as todos: [two texts that the build can't see](todos/two-licence-texts-the-web-build-cant-see.md), and
[turbo, which doesn't notice an add-on's new package](todos/a-new-version-in-an-add-on-doesnt-rebuild-the-desktop.md).

## [2026-12-27] unblocked | Brief 302: the owner's yes to the drawing

[Brief 302](briefs/done/302-the-save-dialog-says-when-a-typed-folder-isnt-there.md) is free to build. The owner chose
B: the list stays, and a red line above the name field says: There is no folder "New folder" here. The pictures, their
README and the sketch are in `design/302-the-save-dialog-says-when-a-typed-folder-isnt-there/`. Moved from `blocked/`
to `todo/`.

## [2026-12-27] unblocked | Brief 334: the owner's yes to the drawing

[Brief 334](briefs/done/334-the-media-player-fits-a-phone.md) is free to build. The pictures, their README and the
sketch are in `design/334-the-media-player-fits-a-phone/`. Moved from `blocked/` to `todo/`.

## [2026-12-27] unblocked | Brief 332: the owner's yes to the drawing

[Brief 332](briefs/done/332-a-silent-film-says-why.md) is free to build. The pictures, their README and the sketch are
in `design/332-a-silent-film-says-why/`. Moved from `blocked/` to `todo/`.

## [2026-12-27] unblocked | Brief 312: the owner's yes to the drawing

[Brief 312](briefs/done/312-gtk-3-apps-with-their-own-title-bar-get-three-buttons.md) is free to build. The pictures
and their README are in `design/312-gtk-3-apps-with-their-own-title-bar-get-three-buttons/`. Moved from `blocked/` to
`todo/`.

## [2026-12-27] filed | Brief 335: a note's attached pictures come back after a reload

[Brief 335](briefs/done/335-a-notes-attached-pictures-come-back-after-a-reload.md) is filed from the todo that brief 322
left, after the owner's yes: after a reload a Notepad window gets its `assets` grant back with its folder, so attached
pictures show and a new one can be attached. The same call does it, and the server's own row decides.
## [2026-12-27] done | A notification sent while no tab is open waits in the bell

A Terminal's job runs on after its tab closed, and the notification it sent at its end was lost. The server keeps the last 50 of a desktop now, in memory,
until a page says that it has them: also what went into the socket of a laptop that slept. The next tab has them in its bell, unread, at the time they
were sent, with no toast. See [the outcome](briefs/done/321-notifications-wait-for-the-next-tab.md). Ready for deploy.

## [2026-12-27] done | A session bus never outlives its session

On a machine without a Wayland host each try of a tab left a `dbus-daemon` behind: Node reports the missing host before it reports that the bus has
started, so the session was over when its bus was written down. It is written down right after the start now, and ends with its session. See
[the outcome](briefs/done/319-the-session-bus-ends-with-its-session.md). Ready for deploy.

## [2026-12-27] done | The pages about Linux apps say what is true today

Copy and paste with X11 apps, their cursors and a click on a notification have worked for weeks, and the page about the architecture said that they don't.
It is corrected, with six lines of the wiki, the rules and a comment that were out of date in the same way. See
[the outcome](briefs/done/320-the-linux-apps-pages-say-what-is-true.md). Ready for deploy.

## [2026-12-27] done | A Terminal closed while offline ends its shell

A Terminal window that was closed without a connection left its shell running for a day, in one of the 12 places. The tab writes the shell down now and
asks for its end when it has a connection again, also after a reload. The server ends it unless a tab that answers shows it. See
[the outcome](briefs/done/328-a-terminal-closed-while-offline-ends-its-shell.md). Ready for deploy.

## [2026-12-27] done | The clone of an accepted install stays until it is built

Two checks of one app were installed one after the other, and when the second was accepted in the moment after the first, the clean-up of the first deleted
its clone. The service remembers the clones of accepted installs now. It was the last path that the checked model of app installs found in the code:
every rule holds. See [the outcome](briefs/done/324-an-accepted-installs-clone-stays-until-it-is-built.md). Ready for deploy.

## [2026-12-27] done | Install works on the failed row of an app from a URL

The row of an app from a URL whose install had failed said "Install it again", and its Install button answered "Not Found". It builds the commit again that
was checked and trusted, from the accepted install that the database keeps. See
[the outcome](briefs/done/325-install-works-on-the-failed-row-of-an-app-from-a-url.md). Ready for deploy.

## [2026-12-27] done | The walk of 2026-12-27 for briefs 319, 320, 321, 325 and 328

One session on a scratch system with the built server, the built page and the real Wayland host. The numbers of brief 328 are from a second start of
its part, because the script had typed into the wrong window in the first. Brief 324 has nothing to see and was not walked. `npm run check` runs once for all
six, on the merged code.

- **321:** a job in the Terminal sent its notification 12.6 s before the next tab was there. The bell had it once, unread, with the time it was sent, and
  no toast came. A click ran its default action (`ActionInvoked`). A second one was sent during a minute without a network: it was in the bell once, 62 s
  old, with no toast. With the tab open a toast came 1.1 s after Enter, and after a reload each of the three was there once.
- **319:** without a host, a sign-in and two reloads were three failed starts and left no bus, and none was there after `SIGTERM`. With the real host
  `notify-send` showed, the text editor (GTK 4) opened our file dialog, and no bus was left after a log off.
- **320:** a word copied in xterm was pasted into Notepad, and one copied in Notepad into xterm. A click on a notification ran its default action.
- **328:** four Terminals, the network cut, three closed: four shells ran on. One was left 2.7 s after the network was back, with its output, and it took
  keys. The same with a reload in place of the network: 2 s. A Terminal closed with a connection ended its shell in 0.3 s, and the tab's list was empty.
- **325:** the server was stopped during the build of an app from a URL. Its row said "The server restarted before this was installed. Install it again.",
  Install was accepted (202), and the app was installed and opened. The row and the log name the commit that was checked, and the rows of the two
  other installed apps were the same before and after.
## [2026-12-27] done | The preview of a backup with very long names takes about half the memory

The server reads `tar`'s long listing line by line and keeps only the names. A backup with 200,000 names of 560 letters takes it to 467 MB
instead of 807, and to 664 instead of 1,325 with an emoji in each name. What is refused, and the words for it, stay the same.
[Brief 293](briefs/done/293-a-long-listing-of-a-backup-takes-less-memory.md) has the numbers. Ready for deploy.

## [2026-12-27] done | Files lists the start of a tar with very many files

A tar whose list is longer than 32 MB, about 400,000 files, was called damaged. Files now shows its first 10,000 entries and says that the list
is cut short, as it does for every tar with more than 10,000. `tar` still reads to the end, so real damage is still named.
[Brief 297](briefs/done/297-files-lists-the-start-of-a-tar-with-very-many-files.md) has the numbers. Ready for deploy.

## [2026-12-27] done | A restore says that the disk is full when the database runs out of room too

SQLite has a code of its own for a full disk. When a restore met it, the restore was undone and Settings said "Internal server error". It gets
the sentence for a full disk now. [Brief 296](briefs/done/296-a-restore-says-that-the-disk-is-full-for-the-database-too.md) has the cases.
Ready for deploy.

## [2026-12-27] done | Of two zip entries for one path, the later one is unpacked

"a.txt" and "./a.txt" in one zip were written at the same time into one file, which came out as a mix of the two or as the old one. Files now
unpacks only the later one, as `unzip -o` does, and says nothing about it. The rule is on
[the decisions page](wiki/decisions-desktop.md#2026-12-27--archives-in-files-of-two-zip-entries-for-one-path-the-later-one-is-unpacked), and
[brief 294](briefs/done/294-the-later-of-two-zip-entries-with-one-name-wins.md) has the comparison. Ready for deploy.
## [2026-12-27] done | A rewrapped film that names no colours looks as it does in the browser's own player

A film that names neither primaries, transfer nor matrix gets the ones Chrome's `<video>` would take: BT.601 under 720 lines and BT.709 from there
on, and BT.601 at every size for VP9 and AV1. A film that names any of the three stays as it was. The measured colours are in
[the outcome](briefs/done/330-a-film-without-a-colour-matrix-has-the-right-colours.md). Ready for deploy.

## [2026-12-27] done | A film whose first sound track can't be played plays the next one that can

A film whose main sound is DTS or TrueHD plays its next sound track in the same language when the browser can play that one. A commentary, a track
for people who can't hear or see well, and a track in another language aren't taken, so such a film stays silent. The main track is still the first
choice. The tones that were measured are in [the outcome](briefs/done/331-a-film-plays-the-sound-track-the-browser-can.md). Ready for deploy.

## [2026-12-27] done | Files previews the text of a subtitle file

The preview pane in Files shows the text of an `.srt` and a `.vtt` file, where it showed a card with the name. Nothing else about them changes: not
their icon, and not what opens them. [Brief 295](briefs/done/295-files-previews-the-text-of-a-subtitle-file.md). Ready for deploy.

## [2026-12-27] done | The command palette puts the app you name first

With something typed, the palette lists apps first, the best match on top, in the order Start has. "Media Player" and Enter opens the Media Player,
where it opened Calculator. In both places an app whose whole name was typed stands above one whose name goes on. The palette still shows every
result. [Brief 304](briefs/done/304-the-command-palette-puts-the-named-app-first.md). Ready for deploy.

## [2026-12-27] done | Search doesn't list a launcher that the desktop hides

Start's search and the command palette leave out a launcher in the Desktop folder that names no app, or one that was removed or is turned off, as the
desktop does. One rule serves both. The file stays where it is, and Files still shows it.
[Brief 307](briefs/done/307-search-hides-the-launchers-the-desktop-hides.md). Ready for deploy.

## [2026-12-27] done | Notepad's bar grows with its buttons on a touch screen

On a touch-only screen Notepad's bar is as high as its buttons and wraps when they don't fit beside the name, as brief 142 decided for every bar. Save
was cut off at the top on a phone and on a tablet. With a mouse nothing changes.
[Brief 305](briefs/done/305-notepads-bar-grows-with-its-buttons-on-a-touch-screen.md). Ready for deploy.

## [2026-12-28] done | The walk of briefs 295 to 333, for 295, 304, 305, 307, 330 and 331

The built server and the built page in Chrome, each on a scratch home, beside a build of the code from before these six briefs. Brief 333 is a
measurement and has no part in this walk.

- **295:** the preview pane showed "Şedinţă la ora nouă." from an `.srt` in windows-1250, and the text of a `.vtt`, in light and in dark. A `.sub`, a type
  the pane doesn't know, still had its card.
- **304:** from the taskbar's Search button, "Media Player" and Enter opened the Media Player, where the older build opened Calculator. "Terminal" and Enter
  opened a Terminal, where the older build had a Terminal setting as its first row and opened no window. "calculator" in Start gave the same rows in both
  builds. `palette.spec.ts` passes without a change, on the two desktop sizes and the two phone sizes.
- **305:** at 390x844 and 820x1180, in light and dark, every button of Notepad's bar was whole and nothing ran off the side, also with a long name and
  with the split view. The heights, and the captures with a mouse at 1280x800, are in
  [the outcome](briefs/done/305-notepads-bar-grows-with-its-buttons-on-a-touch-screen.md).
- **307:** the terminal foot was installed, found in both searches, and removed in Settings. Its launchers were gone from Start and from the palette without
  a reload. Files still showed them, with the same bytes and the same dates. Calculator's launcher left both searches when the app was turned off and came
  back with it. An app that is removed by a call to the API keeps its rows in a page that is open, because the page doesn't hear of it.
- **330:** the four silent H.264 films, 640x360 to 1280x720, had the same red, green, blue and white as MKV and as MP4, to the last digit. The two films
  that name their colours looked as they did in the older build.
- **331:** the film with DTS and with AC-3 in the same language played at 880 Hz, the tone of its AC-3 track, and was silent in the older build. With the
  AC-3 track in another language it stayed silent. The film with AAC first played its first track, at 439 Hz, in both builds.
## [2026-12-27] done | A Linux window is announced before its first picture

When a window opened in the same moment as the host's next step for another one, its picture left before the message that announces it. The tab drops
such a picture, so the window stayed empty until the app drew again. The host sends what it has to say before it adds a picture now. Two tests force
the moment: they failed 10 times in 10 before, and pass 50 times in 50. See
[the outcome](briefs/done/308-a-linux-window-is-announced-before-its-first-picture.md). Ready for deploy.

## [2026-12-28] done | A dead key makes its letter in every Linux app

With the Romanian layout, AltGr and 9 and then `e` gave `e` in GNOME Text Editor and gives `é` now. GTK 4 leaves accents to the display once it offers
text-input, so the host puts the accent and the letter together for an app whose text field is on, from a table of 661 sequences. An app with no field
on, and every X11 app, gets its keys as before. Tried in GNOME Text Editor, Mousepad, FeatherPad and xterm, and with a phone-sized tab. See
[the outcome](briefs/done/306-a-dead-key-makes-its-letter-in-every-linux-app.md). Ready for deploy.

## [2026-12-28] done | A question with a long file name fits the screen

The kit's question box has the ordinary dialog's two limits, a long name wraps, and a long message scrolls between the title
and the buttons. On a phone both buttons were off the screen before, and at 1280 px Replace was cut. An ordinary question
keeps its size and place. [Brief 301](briefs/done/301-a-question-with-a-long-name-fits-the-screen.md). Ready for deploy.

## [2026-12-28] done | The save dialog says when a typed folder isn't there

"New folder/" typed as the name, with no such folder, saves nothing now. A red line above the name field names the folder, the
list stays and the name can be mended. Before, a file with the folder's name was saved, and "readme.txt/" offered to overwrite
a file readme.txt. [Brief 302](briefs/done/302-the-save-dialog-says-when-a-typed-folder-isnt-there.md). Ready for deploy.

## [2026-12-28] done | Notepad can attach a picture again after a reload

After a reload and in the next tab Notepad has the `assets/` folder of its note again, so one more picture goes into it without
a dialog. The pictures attached before showed all along: their address goes out as the user's own call.
`POST /api/files/grants/again` gives the newest `assets` grant with the folder it lies in, after the checks of the first
grant. In a note without an `assets/` folder the first picture still opens the save dialog, until it is opened from Files.
[Brief 335](briefs/done/335-a-notes-attached-pictures-come-back-after-a-reload.md). Ready for deploy (`server`).

## [2026-12-28] done | The row of a failed install can be ended and its reason read

An update that failed left "Install failed" on the row of an app that ran, until a later install worked or the app was uninstalled. The row has Dismiss
now, which forgets the failure and nothing else, and it shows the whole reason, on a phone with the buttons under it. See
[the outcome](briefs/done/326-a-failed-installs-row-can-be-ended-and-read.md). Ready for deploy.

The walk, on a scratch system with the built server and the built page: an update of an installed app was cut off by a stop of the server in the middle of
its build. After the start the row had the whole sentence at 1280x800 and at 390x844, light and dark, and the app opened. Dismiss put "Installed" and the
commit back (204) and asked nothing. After another restart it was still so, the app opened, its log was the same text, and so was every row of
`marketplace_apps`. The failure of another app was still there. A Dismiss while the update ran was refused (409).

## [2026-12-28] done | A failed install whose record is damaged is named and can be cleared

When the stored record of a failed install from a URL was damaged, the Marketplace said nothing of that app and the record stayed for ever. It has a line
now under "Apps that could not be read", with Clear, and a start says so once in the server's log. See
[the outcome](briefs/done/327-a-failed-install-with-a-damaged-record-can-be-cleared.md). Ready for deploy.

The walk, on the same scratch system as the one before: the server was stopped while an app from a URL was built, and the manifest in its record was cut in
half. After the start the line named its repository, and the log had one warning, with the id and the word "manifest". The other apps were listed as
before. An installed app whose record was cut the same way kept its words, and its Uninstall asked first. Clear took the line away (204) and asked nothing.
After another restart it was still gone, and the rows of the three other apps were the same as before the stop.

## [2026-12-28] done | A Terminal has a Reconnect button after an ended sign-in

An open Terminal whose sign-in ended says "Session ended. Press Reconnect to come back to this shell.", with the button beside it. Before, only a reload
of the page brought the shell back. On a phone the sentence stands on two lines, where it was cut.

Walked in the dev container with Chrome at 1280x800 and 390x844, in light and dark. A Terminal had a line of output and `sleep 600` in the foreground, and
the same sign-in was signed out from another browser. After a new sign-in in the page nothing connected by itself for 6 seconds, one press brought back
the output and the same `sleep` process, and after Ctrl+C the shell answered. A press before the sign-in is in
[the outcome](briefs/done/329-a-terminal-reconnects-after-an-ended-sign-in.md). Ready for deploy.

## [2026-12-28] done | Linux apps with their own title bar show Minimise and Maximise too

Firefox and Mousepad have Minimise, Maximise and Close at the right end of their own bar, where they had Close alone. GTK 3 takes the buttons from a GNOME
setting whose default is Close, and the desktop now names the three in GLib's keyfile, where it writes the icon theme already. A home with a layout of its
own keeps it.

Walked in the dev container with Firefox 162 and Mousepad 0.7.0 on a home that had the theme's name and no layout. At 1280x800 Minimise hid each window
and Maximise filled the desktop and gave the old size back, in both apps, and in Mousepad at 390x844 too. With `close:` in the keyfile a change to Classic
altered the theme's line only, Mousepad drew Close alone at the left, and back in Apricot the file was the same bytes.
[Brief 312](briefs/done/312-gtk-3-apps-with-their-own-title-bar-get-three-buttons.md). Ready for deploy.

## [2026-12-28] done | Every control of the Media Player can be reached on a phone

In a window narrower than 514 px the queue is under the film and the controls, and the controls wrap into a second row where they don't fit. The film
has the whole width and at most half the height. On a touch screen the queue's rows are 44 px high and the volume slider is gone. The desktop's first
size and the whole desktop are as they were. A message about a broken file gets the height it needs there.
[Brief 334](briefs/done/334-the-media-player-fits-a-phone.md). Ready for deploy. `apps/core/e2e/mediaPlayer.spec.ts` measures it in a real browser;
`npm run check` doesn't run it.
## [2026-12-28] done | Extract says which folder is read-only

When a folder refuses what an archive has for it, Files says 'The folder "cache" is read-only, so nothing could be put into it.', or that the home folder
is. It showed the system's error with two long paths. The sentence names the folder that refused, which can be the parent of the chosen one, because the
files are staged beside it. Nothing is made writable, what was put into other folders before stays, and the system's error goes to the server's log.
[Brief 298](briefs/done/298-extract-says-that-a-folder-is-read-only.md). Ready for deploy (`server`).

## [2026-12-28] done | A film whose sound can't be played says so

A film whose only sound is DTS or Dolby TrueHD played without a word about why it was quiet. It has a small notice at the top now: "This film's sound is
DTS, which this browser can't play." It goes after ten seconds of the film were played, or at once with its Close button, and comes again when the film
is opened again. A film without a sound track says nothing. [Brief 332](briefs/done/332-a-silent-film-says-why.md). Ready for deploy.

## [2026-12-28] done | The last write of a restore is on the disk before its undo file goes

A restore ends the backup's sessions and then drops the rows of apps without a usable build. Both are one write-through to the disk now, before the
undo file is deleted. What a restore drops, and everything else in the home and the database, is the same.

The test that ends a process after each change on the disk counts a new file as a change too, so it also stops right after the undo file's first part and
right after the notice. All of those homes come back whole. Ready for deploy.

## [2026-12-28] done | An undo of a restore that runs late keeps what was made since

When a start undoes a restore, whatever somebody made or changed after it goes beside the old files, under a name that begins with `newer-`: a folder
from the backup with a change in it, one made anew in its place, and the backup's database with its log. The old files go back into their place as before,
and what only came from the backup is deleted as before.

A restore that failed leaves an empty mark beside its undo file when that file can't go and the desktop goes on, and an undo with the mark keeps all it
finds. Without the mark the undo asks the disk what changed after the undo file was written. A home copied to another disk has new times everywhere, so there
everything is kept. The checked model has the person's work, the mark and the question. Ready for deploy.

## [2026-12-28] done | The notice about an undone restore comes when something was undone, and only a plain file is one

A start leaves the notice "A restore was interrupted" right before it moves the first file back, so a stop at any moment after that still tells it. After a
failed restore that had put everything back itself, a start with nothing to move says nothing. The line in the Logs app comes from the next start when the
first one stopped before it. The words are the same.

Only a plain file of the notice's name counts. A folder, a link or a pipe there is somebody's: a start neither opens nor deletes it, and goes on. The checked
model has the new order and a rule that the notice is true. Ready for deploy.
## [2026-12-28] done | An X11 app that starts full screen is full screen

LTris2 asks for the whole screen as it starts and got a window of one pixel. The host now hears an X11 app that asks before the tab knows its window,
by the property `_NET_WM_STATE` or by the message for it, and tells it at once that it is heard, because SDL waits only a tenth of a second.
`xterm -fullscreen`, LTris2 and SDLPoP fill the tab, and xterm gets its own size back when it leaves. It is the third change to the vendored smithay. See
[the outcome](briefs/done/313-an-x11-app-that-starts-full-screen-is-full-screen.md). Ready for deploy.

## [2026-12-28] done | OpenGL for Linux apps, measured and not built

A game that draws through OpenGL finds no driver in the container. Mesa's software driver from Nix was measured on one CPU and 1 GiB against four
bars written before: it adds 863 MB to a home with one SDL game, where 300 was the most, and Neverball's first level runs at 9 to 11 pictures a second,
where 20 was the least. Firefox and SDLPoP stay as they are with it, and GTK 4 needs `GSK_RENDERER=cairo` beside it. No code changed. See
[the outcome](briefs/done/310-a-game-that-needs-opengl-opens.md) and [the numbers](wiki/research-opengl-for-linux-apps-measured.md).

## [2026-12-28] done | SDL games start with their sound on, and are heard

LTris2, SDLPoP and Tux Paint crashed at their start, because SDL copies the name of the default source and the session's sound server named none. It names the
monitor of its sink now. Tux Paint was then silent: SDL games write more than they are asked for, and the server forgot the surplus, so that both sides
waited for good. It counts it now, as PulseAudio does. See [the outcome](briefs/done/309-sdl-games-play-with-their-sound-on.md). Ready for deploy.

## [2026-12-28] done | An X11 app that pastes again gets the text whole

From the second paste into the same window on, Tk and Emacs got broken letters. The vendored smithay kept a finished paste in its list and refused it once more ahead of
the next answer, and those two then asked for a poorer type. A finished paste leaves the list now, the fourth change to that copy. The tab's text is also
offered as `STRING` only when Latin-1 holds every letter. xterm and Java paste as before. See
[the outcome](briefs/done/311-an-x11-app-pastes-romanian-letters-whole.md). Ready for deploy.

## [2026-12-28] status | The briefs of 2026-12-28 on one page, and what they left

[status-briefs-2026-12-28.md](wiki/status-briefs-2026-12-28.md) says per area what the day's briefs changed, and
[one todo](todos/what-the-briefs-of-2026-12-28-left.md) holds what their builders noticed and left: two wordings for the
owner, nineteen things a person can meet, and seven about tests and pages. The tests that ran into their limits in the
day's two full checks are in [the busy-machine todo](todos/tests-that-fail-when-the-machine-is-busy.md). `CLAUDE.md`
said that the 13 px base size is on `html`; it is on `body`, so `rem` is 16 px.

## [2026-12-29] walk | The built image after the briefs of 2026-12-28

A browser walk of the production image at 1.876.0, twelve points at 1280 and 390 px: the start, Start and the palette,
Files, the save dialog, Notepad, the Media Player (colours equal to a `<video>` of the same film, the second sound
track, both notices), a failed install, a Terminal that reconnects into the same shell, a backup and its restore, xterm
from the pane, the phone, and the server's log. Nothing stops ordinary use. Ten things it met, all older than the day's
briefs, are in [the day's todo](todos/what-the-briefs-of-2026-12-28-left.md) under their own heading.

## [2026-12-29] todo | Briefs 336 to 372 filed: the open todos, sorted

Every open todo was read against today's code. What was already repaired is closed, what waits on something outside
stays, and the rest became these briefs. Nothing was built.

- [Brief 336](briefs/done/336-two-dots-in-the-save-dialog-go-up.md), Two dots typed in the save dialog open the folder
  above: `..` typed in the save dialog opens the folder above, as the Up button does.
- [Brief 337](briefs/done/337-the-blocked-playback-line-goes-on-play.md), The Media Player's line about blocked
  playback goes when the film plays: "Playback was blocked" leaves the picture once Play is pressed, and the last
  curly apostrophes go.
- [Brief 338](briefs/done/338-a-film-matches-both-codes-of-a-language.md), A film finds its other sound track under
  both codes of a language: two sound tracks marked `ron` and `rum` count as one language when the first can't be
  played.
- [Brief 339](briefs/done/339-a-notes-first-picture-needs-no-dialog.md), A note takes its first picture after a reload
  without a dialog: a note without an `assets/` folder can attach its first picture after a reload.
- [Brief 340](briefs/done/340-an-open-terminal-follows-the-desktops-mode.md), An open Terminal follows the desktop's
  mode: a Terminal that is open when the mode changes takes the new colours at once.
- [Brief 341](briefs/done/341-fast-typing-counts-in-palette-and-start.md), What is typed fast in the palette and in
  Start counts: Enter in the palette opens what was typed, not what the last search found, and Start is ready before
  it is asked for.
- [Brief 342](briefs/done/342-linux-apps-take-every-letter.md), Linux apps take every letter from their first second:
  Linux apps start in UTF-8, and text copied before the first X11 app reaches it whole.
- [Brief 343](briefs/done/343-compress-names-a-read-only-folder.md), Making an archive in a read-only folder says so:
  Compress names a read-only folder as Extract does, and a folder chosen through a link keeps its chosen name.
- [Brief 344](briefs/done/344-files-says-that-a-pasted-name-is-taken.md), Files says that a pasted name is taken, and
  an upload below a file is refused: a paste onto a taken name says so, and a path below a plain file answers 400 or
  403, not 500.
- [Brief 345](briefs/done/345-a-new-window-shows-at-once.md), A window shows at once on a busy machine: windows and
  Start don't wait, unseen, for the animation code.
- [Brief 346](briefs/done/346-the-server-ends-within-seconds.md), The server ends within seconds, and no request meets
  a closed database: a stop closes the database last and ends open connections, so the server is gone in seconds.
- [Brief 347](briefs/done/347-a-restored-file-keeps-its-mode.md), A restored file has the mode it had: a restore gives
  files and folders the modes in the backup, the group's write bit too.
- [Brief 348](briefs/done/348-signed-out-pages-stop-asking-for-linux-windows.md), A signed-out page stops asking for
  its Linux windows: behind the sign-in screen the page waits with its Linux windows until somebody signs in.
- [Brief 349](briefs/done/349-clear-asks-nothing-a-failed-install-says-why.md), Clear asks nothing, and a failed
  catalog install says why in words: Clear drops a failed first install without a question, and a source that can't be
  fetched is named in words.
- [Brief 350](briefs/blocked/350-settings-rows-say-what-installs-failed-or-stopped.md), waits for its drawing, A row
  in Settings says what is installing, what failed and what stopped: a row in Settings shows a failure beside a
  stopped server, a failed install that left the catalog, and the Linux app being installed.
- [Brief 351](briefs/blocked/351-a-long-name-keeps-files-toolbar-and-columns.md), waits for its drawing, A very long
  name leaves Files' toolbar and columns in place: Files cuts a very long name with "…" in its toolbar, its status
  line and the details view.
- [Brief 352](briefs/blocked/352-three-narrow-bars-keep-words-and-buttons.md), waits for its drawing, Three narrow
  bars keep their words and buttons: the bars of the Terminal, Notepad and the Media Player keep their words and
  buttons whole in a narrow window.
- [Brief 353](briefs/done/353-browser-tests-run-side-by-side.md), The browser tests run side by side, and a reinstall
  is replayed to its end: two runs of the browser tests no longer share a folder, windows close on a phone, and the
  replay of a reinstall gets to its end.
- [Brief 354](briefs/done/354-a-full-marketplace-page-gets-room-again.md), A full corpus page is split, a wrong
  sentence goes, and a function says what it writes: the Marketplace's decisions are on two pages, a wrong clause on
  notes is gone, and `writeIconTheme` is `writeToolkitSettings`.
- [Brief 355](briefs/done/355-a-film-goes-on-after-a-cut-reply.md), A film goes on after a cut reply: the Media Player
  asks again for a part of a film whose reply was cut, and no longer calls the film corrupt.
- [Brief 356](briefs/done/356-a-reload-keeps-a-maximised-windows-own-size.md), A maximised window keeps its own size
  over a reload: a maximised or snapped window goes back to its own place and size after a reload, and a Linux window
  after a dropped connection too.
- [Brief 357](briefs/done/357-an-add-ons-new-package-rebuilds-the-desktop.md), A new version of an add-on's package
  rebuilds the desktop: turbo builds, checks and tests the desktop again when an add-on or the kit gets another
  version of a package.
- [Brief 358](briefs/done/358-the-licences-folder-has-every-text.md), The licences folder has every text, and says
  when a file isn't there: the build adds the licences of Tailwind CSS and DOMPurify, and a file that isn't in the
  licences or the assets folder is a 404.
- [Brief 359](briefs/done/359-a-notification-its-app-closed-leaves-the-bell.md), A notification that its app took back
  leaves the bell: a Linux app's notification that was closed while the page had no connection leaves the bell when
  the connection is back.
- [Brief 360](briefs/done/360-a-terminal-comes-back-when-the-network-does.md), A Terminal comes back when the network
  does: a Terminal keeps trying to come back to its shell after the first 23 seconds without a connection.
- [Brief 361](briefs/done/361-an-archive-that-cant-be-unpacked-says-so.md), An archive that can't be unpacked says so
  in the app's words: a zip with a file and a folder for one path is always refused in the app's words, and packing
  very many files into a tar.gz no longer fails after the archive is written.
- [Brief 362](briefs/done/362-an-app-is-in-start-after-its-install.md), An app is in Start as soon as its install
  ends: the tab follows an install with Settings closed, and learns of an uninstall in another tab when it is shown.
- [Brief 363](briefs/done/363-a-restore-stopped-at-its-end-is-finished.md), A restore stopped at its last step is
  finished at the next start: a restore that a stop cuts off after its undo file has gone is finished by the next
  start, newer files and folder modes included.
- [Brief 364](briefs/done/364-a-late-undo-starts-with-the-newest-restore.md), A late undo starts with the newest
  restore, and keeps an older file put there since: two unfinished restores are undone newest first, each undo has its
  own log line, and a file put back with its old time is kept.
- [Brief 365](briefs/done/365-windows-read-again-after-a-new-sign-in.md), After a new sign-in the windows read again
  what they couldn't: when a sign-in comes back over an open desktop, the reads that had failed are made again.
- [Brief 366](briefs/done/366-a-dialog-in-a-low-window-scrolls.md), A dialog in a low window can be scrolled to its
  end: the kit's ordinary dialog scrolls its content when the window is too low for it.
- [Brief 367](briefs/done/367-the-app-groups-move-to-the-newest-commit.md), The app groups move to the apps' newest
  commit: the four app groups and the verified list name the newest commit of imbatranim-apps.
- [Brief 368](briefs/blocked/368-the-desktop-says-when-an-install-is-over.md), waits for its drawing, The desktop says
  when an install is over: a notification says that an app from the Marketplace was installed or why it wasn't, when
  the pane isn't on the screen.
- [Brief 369](briefs/blocked/369-an-unsaved-question-fits-a-long-name.md), waits for its drawing, A question about
  unsaved text fits a very long name: the questions about unsaved text and about a file changed on disk wrap a very
  long name.
- [Brief 370](briefs/blocked/370-files-counts-what-it-shows.md), waits for its drawing, Files counts what it shows:
  the count in Files' status bar leaves the hidden items out while they aren't shown.
- [Brief 371](briefs/blocked/371-an-apps-name-is-readable-on-a-phone.md), waits for its drawing, An app's name can be
  read in the Marketplace on a phone: on a phone a Marketplace row with several buttons has them under the app's name.
- [Brief 372](briefs/blocked/372-plain-http-says-what-doesnt-work.md), waits for its drawing, On plain http the
  desktop says what doesn't work there: on plain http Settings and the Browser each say what a browser turns off
  there.

## [2026-12-29] done | imbatranimOS runs without Docker, as a service

`infrastructure/native/` has a systemd service for Debian 13 and Ubuntu 26.04, a script that installs it from the checkout and one that takes it away. The server
listens on `127.0.0.1` unless `LISTEN_ADDRESS` says otherwise, and the image says every address, as before. On Debian a backup failed when a file changed under it,
and pictures had no preview; both work with BusyBox's programs and with GNU's now. `systemd-analyze security` gives the service 1.6, "OK". The scripts were read and not
run to their end: the trial on a fresh machine is in the outcome's Owner steps. See [the outcome](briefs/done/207-imbatranimos-runs-without-docker.md) and
[the reasons](wiki/running-without-docker.md). Ready for test.

## [2026-12-29] done | The line about blocked playback goes when the film plays

When a browser refused to start a film by itself, the Media Player said so over the picture, and the line stayed after Play. It goes as soon as the film plays now. A
start that ended because the film was paused or emptied no longer counts as a block. "Can't" and "Euler's number" have the straight apostrophe in every add-on.
[Brief 337](briefs/done/337-the-blocked-playback-line-goes-on-play.md). Ready for deploy.

## [2026-12-29] done | A film finds its other sound track under both codes of a language

A film whose main sound can't be played takes the next track in the same language. Romanian is `ron` in one file and `rum` in another, and a film that had both stayed
silent. The browser's own table of languages decides now, for all twenty languages with two codes.
[Brief 338](briefs/done/338-a-film-matches-both-codes-of-a-language.md). Ready for deploy.

## [2026-12-29] done | A film goes on after a cut reply

A connection that cut a reply in the middle made the Media Player call an MKV film corrupt and stop. It asks for that part again now, up to four
times, as it does when no reply comes. A film whose replies stay cut says that the network failed. [Brief
355](briefs/done/355-a-film-goes-on-after-a-cut-reply.md). Ready for deploy.

## [2026-12-29] done | The browser run of briefs 337, 338 and 355

The desktop built from the three, in Chrome, with films made by ffmpeg:

- **337,** at 1280x800 and 390x844, with the autoplay rule that asks for a press first. A window that came back in a new tab had its film paused and
  said nothing. The next film, chosen from the queue by a script, was refused with `NotAllowedError` and the line came. A press of Play took it away:
  the film played, in the place of one that was never blocked.
- **338:** a film with DTS marked `ron` and AC-3 marked `rum` played at 880 Hz, the tone of its AC-3 track, after four seconds, and so did the
  reverse. `ffprobe` shows the codes as written. With the AC-3 track marked `eng` the film was silent and said that its sound is DTS.
- **355:** in [its outcome](briefs/done/355-a-film-goes-on-after-a-cut-reply.md).
- **The player's own browser test** (`apps/core/e2e/mediaPlayer.spec.ts`): its 16 runs pass.

## [2026-12-29] done | An open Terminal follows the desktop's mode

A Terminal that was open when the desktop went from light to dark kept its light text area, and the reverse. It read the page's colours before the
desktop had written the new ones. The page gets them where the setting changes now, before any part of the desktop is drawn again.
[Brief 340](briefs/done/340-an-open-terminal-follows-the-desktops-mode.md). Ready for deploy.

## [2026-12-29] done | What is typed fast in the palette and in Start counts

Enter right after the last letter opened a row of the command palette's older list. The palette knows which text its list belongs to now. When that is
another text, Enter searches at once and opens the first result, unless Escape or one more letter comes first. The code of Start and of the palette is
fetched when the desktop is idle after its start, and drawn in the moment of the first press, so the first letters land in the field.
[Brief 341](briefs/done/341-fast-typing-counts-in-palette-and-start.md). Ready for deploy.

## [2026-12-29] done | A window shows at once on a busy machine

A window and Start began fully transparent and waited for the animation code, which loads after the page. On a busy machine that took seconds. Until
the code is there they show at once now, without a fade. What is open when it comes stays as it is, and the next window fades in as before.
[Brief 345](briefs/done/345-a-new-window-shows-at-once.md). Ready for deploy.

## [2026-12-29] done | The browser run of briefs 340, 341 and 345

The desktop built from the three, in Chrome:

- **340,** at 1280x800 and 390x844. A Terminal with text stayed open while Settings went to Dark, to Light and to System, and while the device's colour
  scheme changed under System. After each change its ground and its text had the colours of a Terminal opened then: `#1c1613` and `#f6eadf` in dark,
  `#fbf3ea` and `#33241b` in light.
- **340, the first paint:** with dark saved, every frame of a load was dark in a browser that had shown the desktop before. In a new browser "Starting
  up" is light until the settings are read, since they are on the server. That part of the code didn't change.
- **341,** with 400 ms of delay and 200 KB a second. The sign-in screen asked for neither part. Four seconds after the desktop showed, both had been
  asked for with the pointer elsewhere. Letters typed right after a click on Start, and right after Ctrl+K, were all in the field. "calculator" and
  Enter at once opened Calculator, once, where the older list began with Sticky Notes.
- **345,** with the request for the animation code held back. Files opened a folder, Notepad took text, Calculator opened and closed, and Start opened,
  each at full opacity in its first frame. In the two seconds after the code was let through no window and no menu changed in any frame. The next
  window went from 0 to 1. With less motion no frame had a fade.

## [2026-12-29] done | Making an archive in a read-only folder says so

Files answered "Could not create" with the system's error when the folder was read-only. It says the sentence that Extract has now: 'The folder "…" is
read-only, so nothing could be put into it.', or "Your home folder …". The server asks the folder before it writes anything. A single compressed file
that is unpacked into a link to a read-only folder is refused by the link's name, as a zip and a tar are.
[Brief 343](briefs/done/343-compress-names-a-read-only-folder.md). Ready for deploy.

## [2026-12-30] done | An archive that can't be unpacked says so in the app's words

A zip that names one path as a file and as a folder was refused, but with many entries between the two the person read the system's error with a hidden
path in it. It is refused before anything is written now, always as "Corrupt or unreadable zip archive". A single file chosen from such a zip still comes
out. The files of a new `tar.gz` are counted line by line, so a list longer than 32 MB no longer ends a finished archive as a failure.
[Brief 361](briefs/done/361-an-archive-that-cant-be-unpacked-says-so.md). Ready for deploy.

## [2026-12-30] done | A restored file has the mode it had

A restore took the group's right to write away: a file of 664 came back as 644. Every file and folder has the mode of the backup now, a read-only folder
too. `tar -p` does that with GNU's program. busybox's, the image's, accepts the option and ignores it, so the restore sets those modes itself in its
staging folder. Extract in Files keeps to the umask, as `tar` in a shell does.
[Brief 347](briefs/done/347-a-restored-file-keeps-its-mode.md). Ready for deploy.

## [2026-12-30] done | The browser run of briefs 343 and 347

The desktop built from the two, in Chrome at 1280x800, with the server in the dev container and busybox's `tar`:

- **343:** a folder made read-only in a Terminal, and "Compress to .zip" on the file in it. The server answered 409, and the line in Files and the
  notification read 'Could not create plans.txt.zip: The folder "Locked" is read-only, so nothing could be put into it.' The folder was as before.
- **347:** a file of 664, a folder of 775 with a file of 660 in it, and the read-only folder of 555. A backup was downloaded in Settings, the first three
  got 600, 700 and 600, and the backup was restored. After the sign-in `ls -l` in the Terminal showed `-rw-rw-r--`, `drwxrwxr-x`, `-rw-rw----` and
  `dr-xr-xr-x`, as before the backup.

## [2026-12-30] done | A new version of an add-on's package rebuilds the desktop (brief 357)

The `package.json` of every add-on and of every folder in `packages/` is an input of the desktop's `build`, `typecheck` and `test`, so turbo no longer
hands out a build with an old package in it. A version that moves in the lockfile alone stays unseen: the lockfile is no input, because every commit
changes it. [Brief 357](briefs/done/357-an-add-ons-new-package-rebuilds-the-desktop.md).

## [2026-12-30] done | The licences folder has every text, and says when a file isn't there

The build adds `TAILWIND.txt` and `DOMPURIFY.txt` to the desktop's `licenses/`, out of the installed packages, and fails when one is gone. A missing
file under `/licenses/` or `/assets/` is a 404; it was 200 with the desktop's page.
[Brief 358](briefs/done/358-the-licences-folder-has-every-text.md). Ready for deploy.

## [2026-12-30] done | Two dots typed in the save dialog open the folder above

A typed path whose last part is `..` names a folder, worked out by the names, and at the top it stays at the top. The
dialog said that there was no folder "..", or gave the dots to the app as a file name.
[Brief 336](briefs/done/336-two-dots-in-the-save-dialog-go-up.md). Ready for deploy.

## [2026-12-30] done | Files says that a pasted name is taken, and an upload below a file is refused (brief 344)

A paste where the name is taken says `"a.txt" already exists here.`. A path through a plain file is refused by the files
routes (400 "Not a folder" or "Not a directory", 404 for a read or a delete), where it was a 500, and so do compress and
extract with a `dest` there. [Brief 344](briefs/done/344-files-says-that-a-pasted-name-is-taken.md). Ready for deploy.

## [2026-12-30] done | A note takes its first picture after a reload without a dialog

After a reload Notepad's window gets its leave to add pictures back also when `assets/` isn't there: never made, or removed
since. The first picture makes the folder, as it does before the reload. A link or a file in its place still gives nothing.
[Brief 339](briefs/done/339-a-notes-first-picture-needs-no-dialog.md). Ready for deploy.

## [2026-12-30] done | The server ends within seconds, and no request meets a closed database

A stop ends every open connection, in the middle of an answer and WebSockets too, and the database closes last, in NestJS's
`onApplicationShutdown`. Before, a page that kept asking kept the server alive for as long as it asked, and got a 500 each
time. A file that is being saved at that moment keeps its old text, and can leave a hidden `.part` file beside it.
[Brief 346](briefs/done/346-the-server-ends-within-seconds.md). Ready for deploy.

## [2026-12-30] done | The browser tests run side by side, and a reinstall is replayed to its end

Each run of the browser tests keeps its session in a temporary folder of its own, and `closeWindows` closes the front window
first, so it no longer hangs on a phone. The Marketplace's replay spec writes the app's manifest, and a reinstall from a URL
is replayed to its end and across a restart. Tests only, nothing to deploy.
[Brief 353](briefs/done/353-browser-tests-run-side-by-side.md).

## [2026-12-30] done | A signed-out page stops asking for its Linux windows (brief 348)

Behind the sign-in screen the page no longer tries its Linux windows socket, and the server's log stays quiet. The next
sign-in connects at once. A covered screen reconnects as before, so its Linux apps run on.
[Brief 348](briefs/done/348-signed-out-pages-stop-asking-for-linux-windows.md). Ready for deploy.

## [2026-12-30] done | Clear asks nothing, and a failed catalog install says why in words (brief 349)

Clear on a failed first install removes the failure and closes its log without a question; nothing was installed. When a
git command of an install fails, the row says it in the words an install from a URL already uses, and the log keeps the
command. A build step that fails keeps its command.
[Brief 349](briefs/done/349-clear-asks-nothing-a-failed-install-says-why.md). Ready for deploy.

## [2026-12-30] done | A full corpus page is split, a wrong sentence goes, and a function says what it writes (brief 354)

The Marketplace's decisions page has room again: apps from a URL moved to
[their own page](wiki/decisions-marketplace-url-apps.md). The page on sessions no longer says that Notepad's pictures had
stopped working. `writeToolkitSettings` is the new name of the function that writes the icon theme and the title bar
buttons. Nothing changes on the desktop.
[Brief 354](briefs/done/354-a-full-marketplace-page-gets-room-again.md).

## [2026-12-30] done | A maximised window keeps its own size over a reload (brief 356)

A window that was maximised or snapped when the page reloaded now goes back to its own place and size with Restore, or
when it is dragged off its half, not to a default in the middle. A Linux window does the same, also after its
connection drops. [Brief 356](briefs/done/356-a-reload-keeps-a-maximised-windows-own-size.md). Ready for deploy.

## [2026-12-30] done | A notification that its app took back leaves the bell (brief 359)

A Linux app's notification that the app closed while the page had no connection now leaves the bell when the page is
back. [Brief 359](briefs/done/359-a-notification-its-app-closed-leaves-the-bell.md). Ready for deploy.

## [2026-12-30] done | A Terminal comes back when the network does (brief 360)

After its first five tries a Terminal goes on every 30 seconds, and tries at once when the browser is online again or
the tab is shown. [Brief 360](briefs/done/360-a-terminal-comes-back-when-the-network-does.md). Ready for deploy.

## [2026-12-30] done | An app is in Start as soon as its install ends (brief 362)

A tab follows a running install by itself, with Settings closed too, and reads the list of apps again when it is shown. So
it learns what another tab installed or uninstalled, and closes the windows of apps that are gone. A window with unsaved
work asks first, and its app stays until the last window has closed. An install or an update elsewhere no longer starts
such a window afresh. [Brief 362](briefs/done/362-an-app-is-in-start-after-its-install.md). Ready for deploy.

## [2026-12-30] done | A restore stopped at its last step is finished at the next start (brief 363)

When the machine stops after the last move of a restore, the next start brings back what was made since the backup, closes
the read-only folders again and deletes the old files. Before, the newer files stayed in a hidden folder and only the
system log said so. The undo file is renamed at that point, not deleted, and the old files go before it. The desktop says
something only when a file could not go back. `verify-restore` has the rule `DoneMeansFinished` for it.
[Brief 363](briefs/done/363-a-restore-stopped-at-its-end-is-finished.md). Ready for deploy.

## [2026-12-30] done | A late undo starts with the newest restore, and keeps an older file put there since (brief 364)

When a start undoes two restores, the newest goes first, so the older one's files end where they belong. Before, the
owner's old folder could be deleted with the backup's files. A file that somebody put into the home with its old date,
after the machine stopped, now goes beside the old files too, because the undo file holds each entry's file number, size
and time. And a second undo has its line in the system log also when nobody had read the first one's notice.
[Brief 364](briefs/done/364-a-late-undo-starts-with-the-newest-restore.md). Ready for deploy.

## [2026-12-30] done | After a new sign-in the windows read again what they couldn't (brief 365)

When a sign-in ended while a window read something, its error stayed after the next sign-in. Now the reads that failed are
made again as soon as the person is signed in. What had been read stays. Files' "rows under the error" was the folder
tree. [Brief 365](briefs/done/365-windows-read-again-after-a-new-sign-in.md). Ready for deploy.

## [2026-12-30] done | A dialog in a low window can be scrolled to its end (brief 366)

The kit's `Dialog` cut what didn't fit under its greatest height, with no way to scroll to it. Its body now scrolls by
itself under the title band. It happened at ordinary sizes too: Keyboard shortcuts was cut at 1280x800. No prop
changed, so the kit's shared version stays 1. [Brief 366](briefs/done/366-a-dialog-in-a-low-window-scrolls.md). Ready
for deploy.

## [2026-12-30] done | Linux apps take every letter from their first second (brief 342)

The image sets `LANG=C.UTF-8`, so an xterm shows `ă`, `ș` and `€` instead of starting in the "C" locale. Text copied
before the first X11 app is offered to it as the old `STRING` type only when Latin-1 holds every letter.
[Brief 342](briefs/done/342-linux-apps-take-every-letter.md). Ready for deploy; the image and its walk are the owner's.

## [2026-12-30] done | The app groups move to the apps' newest commit (brief 367)

The Marketplace builds Office, Accessories, Developer and Games from imbatranim-apps `8406869` instead of `3d8f109`, so
an install gets the repairs since, most of them to what a Sheets save keeps. An older install updates with one button and
keeps its files. [Brief 367](briefs/done/367-the-app-groups-move-to-the-newest-commit.md). Ready for deploy.

## [2026-12-30] done | The host listens to what apps already say (brief 206)

A film in a Linux app keeps the laptop's or phone's screen on while its window can be seen, over https. A video whose app
says that it is one goes as a video stream from its third frame. An app that crops its picture shows the part it asked
for, and GStreamer's video window is sharp on a sharp screen.
[Brief 206](briefs/done/206-the-host-listens-to-what-apps-already-say.md). Ready for deploy; a real screen, Firefox and
Android are the owner's to try.

## [2026-12-31] done | A Linux app's picture keeps up with a dragged edge (brief 317)

The code came on 2026-12-27; now it is read, and closed with one bar open. On two shared CPUs the picture follows about
55 ms after the pointer stops, where it took about 65, and no drag takes over 80 ms. A 720p clip beside it still loses
more than one picture in twenty, also with no drag, since a step of the Wayland host lasts 33 ms and its own work. That
is for the rendering briefs. `scripts/bench/` has the script, and the owner reads the bar on the laptop.
[Brief 317](briefs/done/317-a-linux-apps-picture-keeps-up-with-a-dragged-edge.md).

## [2026-12-31] blocked | An MKV's lost frames at 4x didn't show here (brief 333)

On a two-CPU Linux machine the MKV and the MP4 drop alike: two in five each when the picture is drawn 60 times a second,
about one in a hundred or fewer without that limit. No cause is named, so the player is as it was. The measurement is
`scripts/bench/mkv-at-4x.mjs`, the numbers are on [how we measure](wiki/how-we-measure.md), and
[brief 333](briefs/todo/333-an-mkv-at-4x-drops-no-more-than-its-mp4.md) waits for a machine that shows the fault.

## [2026-12-31] incident | A start could delete folders by a file from an archive, and files that stayed behind went untold

An audit of the restore code found two faults. Each was reproduced before the change, and both are closed.

**A file from an archive could pass for a restore's own.** A start undoes a restore that was cut short, by a file in the
home. Unpacking checked where the entries went, but not whether one had such a name. So an archive unpacked into the top
folder, or one that gave its own folder such a name, could make the next start take the person's folders for a backup's and
delete them, the database's folder too. That was so since the undo file came. Now unpacking refuses these names there with a
400 that names the entry, before it writes anything: every format, a job, a selection, and the home under any spelling or
behind a link. As a second guard a start deletes only what its file describes exactly. An entry without a description goes
beside the old files, and so does `.imbatranim`, unless the old one is there to take its place and the number is the
backup's. Rejected: never deleting the backup's `.imbatranim`, because then every undone restore would leave a folder behind.

For a person this means: when a version before 1.907 began a restore and this one undoes it, the home is as it was, and what
that restore had moved in stays in the `.imbatranim-rollback-…` folder, under names that begin with `newer-`. Nothing is
deleted, and the Logs app names the folder at each start until somebody deletes it.

**The word about files that could not go back was lost, or replaced by its opposite.** It lived in memory, so a second start
before a desktop opened lost it. An unread "A restore was interrupted" from an earlier restore took its place, and came after
a finished one too. Now an empty file in the folder keeps the word until somebody was told, a restore that is done takes the
older notice away, and the words wait in a row, one for each folder. The same holds for a restore that failed and could not
put everything back, and for one that was stopped before its answer. No sentence changed.

Why the model didn't see it: `verify-restore` took "some files stayed behind" for "somebody was told", also after a stop, and
knew no earlier notice. It was corrected first and failed on the old code's behaviour. It has two new rules, `KeptWaits` and
`KeptTrue`, and three new configs. Tests: `archive.work-names.spec.ts`, `backup.undo-file.spec.ts` and
`backup.followed-restore.spec.ts`. Ready for deploy.

## [2026-12-31] bench | the graphics chip trial: its libvpx half read, the chip half still the owner's (brief 204)

The trial's script now runs outside its image too, and as user 1000 from the start. Its libvpx half was read with `dash`
on a machine with no graphics chip: 8.2 ms a 720p frame and 20 495 bytes at 5 000 kbit/s, within 20% of brief 89's row.
The image wasn't built (no Alpine there), and no chip ran it, so
[brief 204](briefs/todo/204-a-trial-of-video-encoding-on-the-graphics-chip.md) stays in `todo/`. Numbers on
[research-video-encoding-on-the-graphics-chip.md](wiki/research-video-encoding-on-the-graphics-chip.md).

Owner steps, from the repo root on a machine with an Intel graphics chip, then paste back the two printed blocks:

```bash
docker build -t imbatranim-gpu-trial scripts/bench/gpu-vp8
docker run --rm --network none --device /dev/dri imbatranim-gpu-trial --opens
docker run --rm --network none --user 1000 --device /dev/dri \
  --group-add "$(stat -c %g /dev/dri/renderD128)" imbatranim-gpu-trial
docker rmi imbatranim-gpu-trial
```

## [2026-12-31] incident | The system's own folder was open to an archive, and a stop could swallow a word

A second audit of the restore and the unpacking, after the entry "A start could delete folders by a file from an archive"
above, found three faults that were left. Each was reproduced before the change, and all are closed.

**An archive could bring the system's own files.** Unpacking refused the names that a restore works with, but not the folder
where the server keeps its files. So an archive unpacked into the top of the home could replace what the machine goes by, the
database too. That was older than the restore's work. Now unpacking refuses that folder with a 400 that names the entry,
before it writes anything: every format, a job, a selection, a destination in the folder itself, and the home under any
spelling or behind a link.

The whole `.imbatranim` is refused, and not the database's files alone. In the image it has the database (the owner, the
sign-ins, what each app may do, the settings, the list of installed apps), the builds of those apps, which the server runs,
the Browser's key, the drafts of unsaved text, the system log, which a start reads, and a backup's staging. A list of the
dangerous ones would have to grow with each new file, and nobody has a reason to unpack over a running system. When `DB_PATH`
leads elsewhere, the same goes for the database, SQLite's files beside it, the builds, the drafts and the key, where they
really lie, and for a link on the way there. The rest of that folder is the person's. Left alone on purpose: `.bashrc`,
`.config` and the like, because to unpack over a home means that everywhere.

For a person this means: an archive of a whole home unpacks into another folder as before, and into the top only without
that folder, by a choice of entries. A restore in Settings is the way to bring a whole home back.

**The Trash could put such a file back.** Its records are plain files in the home, so an archive could hold one too. Restore
now refuses the same places with a 400, and the item stays in the Trash. That is also so for what a person deleted there by
hand, a restore's leftover folder among it: a record that the Trash wrote is no different from one that came in an archive.
Rejected: a list of the real ones in the database, for something that rare. The files can be taken out of the Trash's own
folder by hand.

**A stop could swallow a word.** The file that says that somebody has to be told went just before the answer was sent. A stop
between the two, or a connection that was lost there, left nobody told. Now the file goes once the answer has left, for a
restore's own answer and for the desktop that asks, and after a lost answer the next desktop has the word. A stop right after
the answer can have it told twice, which is the better mistake.

The model of `verify-restore` had the answer and the end of the file as one step, so it couldn't see that. They are two now,
and a new config has the old order, which breaks `NoticeWaits`. Three lines of the entry above that no test held have one
each. Tests: `archive.work-names.spec.ts`, `trash.service.spec.ts`, `system-places.spec.ts`, `backup.followed-restore.spec.ts`
and `backup.undo-file.spec.ts`. Ready for deploy.

## [2026-12-31] todo | What the later briefs of 2026-12-30 left

What the builders of briefs 206, 317, 336, 339, 342, 344, 346, 348, 349, 353, 354, 356 to 360, 362 to 367 and two auditors
noticed and left is in [one todo](todos/what-the-later-briefs-of-2026-12-30-left.md). The first one there may matter most: a
film at 30 pictures a second loses about 28 in a hundred in a Linux window, because a step lasts 33 ms and its own work.
Briefs 201, 202, 203, 204, 221, 223, 227 and 333 are still in `todo/`: each needs the owner's own machine or phone first.

## [2026-12-31] decision | The performance briefs are measured in the cloud workspace, for any computer

The owner's words: "Do the performance one check on this cloud environment. The goal is to optimize it for any hardware not
only mine". So briefs 201, 202, 203, 221 and 223 no longer wait for a quiet hour on the laptop. What that means for a reading
is rule 8 of [how-we-measure.md](wiki/how-we-measure.md): before and after take turns on one machine, three caps stand for
three computers, and no speed is a constant.
[Brief 373](briefs/todo/373-a-step-of-the-frame-clock-lasts-33-ms.md) is new. It mends the frame clock that brief 317 found, and
comes right after 201, because it moves the numbers of the others. The order: 201, 373, 202, 203, 221, 223.

## [2026-12-31] incident | The Wayland host kept a picture's worth of memory for every video stream it ended

Found while taking brief 201's readings: the desktop's memory grew by about 100 MiB with every run of the clip, up to the cap of
1 GiB, and then it swapped. `csrc/vp8.c` asked libvpx to wrap a picture without giving it one. Then libvpx allocates the
picture itself, 1.5 bytes for each pixel, and nobody freed it: 1.3 MiB for each stream at 720p. Since 1.337.0 (video as VP8).

A stream ends whenever the moving part of a window changes its size, and on the generated clip that is about eleven times a
second. The host grew by about 600 MiB a minute of film. Now the encoder wraps our own pixels for each frame and allocates
nothing: after four minutes and 2,602 streams the host stands at 25 MiB. Both on Ubuntu (glibc), so this is what an install
without Docker had. In the image it was probably address space only, because musl maps each large block on its own and nothing
wrote to these. That was read and imitated, not measured there.

The encoded bytes are the same for 300 frames in five sizes. The test makes 400 streams and counts the process's memory: 132 MiB
stayed before, under 60 is the limit. The Opus encoder and the image encoders free what they make. Ready for deploy (`server`).

## [2026-12-31] done | Brief 201: where a Linux window's frame spends its time, on three speeds of computer

[Brief 201](briefs/done/201-where-a-linux-windows-frame-spends-its-time.md). The numbers are on
[research-rendering-measured.md](wiki/research-rendering-measured.md): on half a CPU the CPU runs out, on one and two the host's
clock is what holds a clip back, and the stages cost the same share at each. Three things weren't expected. The host leaked a
picture for every video stream (the entry above). It starts a new stream for 7 to 8 frames in 10 of the clip, since the video's
place is each frame's changed rectangle, and that costs nearly three times what the colour conversion does.
And the old key-to-frame reading left out late keys, so a slow computer looked better than it was.

The measuring runs on any Linux computer now, with or without a container, and compares two builds in turns. The five briefs
after this one are judged with it ([scripts/bench/README.md](../scripts/bench/README.md)).

## [2026-12-31] decision | The order of the rendering briefs, by what 201 measured

[Brief 374](briefs/todo/374-a-video-keeps-its-place-from-frame-to-frame.md) is new and goes first: on half a CPU the CPU runs out
and not the clock, so only less work per picture helps there. The order now: 374, 373, 203, 202, 221, 223. 202 comes after 203,
because its own bar is out of reach (the colour conversion is 8% of the host's work on the clip, and the bar asks for 20%).

## [2026-12-31] maintenance | mise.toml beside .nvmrc

`mise.toml` names Node 26.15.0 beside `.nvmrc`, because mise doesn't read that file by itself. `mise install` and
`nvm install` now give the same Node, and a change of the version changes both files.
