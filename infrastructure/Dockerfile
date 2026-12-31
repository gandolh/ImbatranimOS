# syntax=docker/dockerfile:1.28.0

ARG RUNTIME_BASE=runtime-base
ARG WAYLAND_HOST=wayland-host-bin
ARG BUILD_DEPS=deps
ARG PROD_DEPS=proddeps-bin

FROM node:26.15.0-alpine3.24 AS manifests
WORKDIR /m
COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/
COPY apps/core/package.json ./apps/core/
COPY --parents apps/add-ons/*/package.json ./
# Shared workspace packages (e.g. @imbatranim/ui, the kit every add-on and
# core's manifest pull in). Without these manifests npm ci never links the
# packages/* workspaces and the desktop's turbo build fails on the dangling dep.
COPY --parents packages/*/package.json ./
# The lockfile's `domutils` is a link to this folder package. Without the folder
# npm ci still exits 0 and leaves the link leading nowhere, in deps and in
# proddeps alike: the backend's proxy package lists domutils.
COPY vendor/domutils-compat ./vendor/domutils-compat
# apps/docs (the documentation site) is DELIBERATELY absent: .dockerignore
# excludes it from the whole build context. npm ci tolerates the missing
# workspace dir, and the builder's `turbo build` must never discover it — its
# Astro deps are not installed here, so copying its manifest in with `COPY
# apps ./apps` would break the image build (it did, silently, from the day the
# site landed until the containerized dev pipeline work simulated a fresh-clone install).
COPY scripts/normalise-manifests.mjs /tmp/
RUN node /tmp/normalise-manifests.mjs /m

FROM node:26.15.0-alpine3.24 AS deps
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY --from=manifests /m/ ./
RUN --mount=type=cache,target=/root/.npm,sharing=locked npm ci

FROM ${BUILD_DEPS} AS builder
COPY package.json package-lock.json turbo.json ./
COPY --exclude=wayland-host apps ./apps
COPY packages ./packages
ARG VITE_BASE=/
ARG VITE_API_URL=/api
RUN --mount=type=cache,target=/app/.turbo/cache,sharing=locked \
    VITE_BASE=$VITE_BASE VITE_API_URL=$VITE_API_URL npx turbo build

FROM rust:1.97-alpine3.24 AS wayland-host
RUN apk add --no-cache musl-dev libxkbcommon-dev pkgconf cmake make libvpx-dev
WORKDIR /src
COPY apps/wayland-host/Cargo.toml apps/wayland-host/Cargo.lock apps/wayland-host/build.rs ./
COPY apps/wayland-host/csrc ./csrc
COPY apps/wayland-host/src ./src
COPY apps/wayland-host/vendor ./vendor
ENV RUSTFLAGS="-C target-feature=-crt-static"
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/src/target,id=imbatranim-wayland-host-target,sharing=locked \
    cargo build --release --locked \
 && mkdir -p /out && cp target/release/imbatranim-wayland-host /out/

# The app icons as Linux icon themes, one per look, so programs outside the desktop can draw them. The generator reads
# one file of drawings, the only thing .dockerignore lets out of design/.
FROM node:26.15.0-alpine3.24 AS icon-themes
WORKDIR /src
COPY scripts/icon-themes.mjs ./scripts/
COPY design/icon-pack/tools/pack.mjs ./design/icon-pack/tools/
RUN node scripts/icon-themes.mjs /out

FROM node:26.15.0-alpine3.24 AS proddeps
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY --from=manifests /m/ ./
RUN --mount=type=cache,target=/root/.npm,sharing=locked npm ci --omit=dev --workspace=backend
# Strip native build intermediates now that the .node binaries are compiled:
# object files, gyp obj.target dirs, and the C sources for node-pty +
# better-sqlite3 (~60MB). Hoisting puts everything in /app/node_modules.
# Each native module's build/ keeps only the binary the runtime loads.
# better-sqlite3 (13 on) ships its binaries in prebuilds/ and has no build/
# unless someone compiles it. node-pty has no Linux prebuilds, so it always
# compiles and always left its makefiles. A build/ without its binary fails
# the build here rather than at run time.
# Also drop:
#   - what no runtime reads, 23 of the tree's 49 MB and 4,800 of its 10,000
#     files, the layer 57 to 30 MB (2026-11-23): type
#     declarations and the TypeScript sources packages ship beside their
#     JavaScript (no package's main or exports names one to run), source maps
#     (the backend runs without --enable-source-maps), Markdown and .github.
#     Licences stay.
#   - typescript: backend's devDep leaks in via the workspace tree (~23MB) even
#     with --omit=dev; the runtime never needs the compiler. rm -rf is a no-op
#     when it is absent, so this is self-guarding.
#   - foreign-arch prebuilds (win32-*, darwin-*): ~58MB of dead weight
#     on Linux/musl. Keep only node-pty's linux-x64 (the musl build lives there
#     too) and better-sqlite3's linuxmusl-x64.node, a file, not a folder.
RUN cd node_modules \
 && find . -name '*.o' -delete \
 && find . -type d -name obj.target -prune -exec rm -rf {} + \
 && rm -rf better-sqlite3/deps better-sqlite3/src node-pty/src node-pty/deps \
 && for keep in better-sqlite3/build/Release/better_sqlite3.node node-pty/build/Release/pty.node; do \
      build="${keep%%/Release/*}"; \
      [ -d "$build" ] || continue; \
      mv "$keep" /tmp/keep.node && rm -rf "$build" && mkdir -p "$(dirname "$keep")" \
        && mv /tmp/keep.node "$keep" || exit 1; \
    done \
 && rm -rf typescript \
 && find . -type d -name prebuilds | while read -r pb; do \
      for d in "$pb"/*; do \
        case "$(basename "$d")" in \
          linux-x64|linux-x64-musl|linuxmusl-x64.node) : ;; \
          *) rm -rf "$d" ;; \
        esac; \
      done; \
    done \
 && find . -type f \( -name '*.ts' -o -name '*.mts' -o -name '*.cts' -o -name '*.map' \
      -o -name '*.md' -o -name '*.markdown' \) -delete \
 && find . -type d -name .github -prune -exec rm -rf {} + \
 && mkdir -p /app/apps/backend/node_modules

FROM node:26.15.0-alpine3.24 AS runtime-base
RUN apk add --no-cache git libxkbcommon libvpx tini dbus shared-mime-info bash vips-tools \
    && rm -f /usr/libexec/dbus-daemon-launch-helper
RUN deluser node 2>/dev/null || true; delgroup node 2>/dev/null || true; \
    addgroup -g 1000 imbatranim && adduser -D -s /bin/bash -u 1000 -G imbatranim imbatranim
COPY infrastructure/bash/ /etc/bash/
ENV NIX_STATE_HOME=/nix/var/imbatranim/state \
    NIX_CACHE_HOME=/nix/var/imbatranim/cache \
    NIX_CONFIG_HOME=/nix/var/imbatranim/config \
    NIX_DATA_HOME=/nix/var/imbatranim/data \
    XDG_RUNTIME_DIR=/run/user/1000 \
    FONTCONFIG_FILE=/etc/fonts/nix-apps.conf \
    NIXPKGS_ALLOW_UNFREE=1
ENV LOCALE_ARCHIVE=$NIX_STATE_HOME/profiles/imbatranim-base/lib/locale/locale-archive \
    XDG_DATA_DIRS=$NIX_STATE_HOME/profile/share:$NIX_STATE_HOME/profiles/imbatranim-base/share:/usr/local/share:/usr/share
COPY infrastructure/nix /tmp/nix-setup
RUN sh /tmp/nix-setup/setup-image.sh && rm -rf /tmp/nix-setup
# Text is UTF-8 for every program. LANG and not LC_ALL, so a shell or one app can set its own.
ENV LANG=C.UTF-8

FROM scratch AS wayland-host-bin
COPY --from=wayland-host /out/imbatranim-wayland-host /out/imbatranim-wayland-host
FROM scratch AS proddeps-bin
COPY --from=proddeps /app/node_modules /app/node_modules
COPY --from=proddeps /app/apps/backend/node_modules /app/apps/backend/node_modules

FROM ${WAYLAND_HOST} AS wayland-host-out
FROM ${PROD_DEPS} AS proddeps-out

FROM ${RUNTIME_BASE} AS prod
LABEL org.opencontainers.image.title="ImbatranimOS" \
      org.opencontainers.image.version="1.918.0"
WORKDIR /app
COPY --chown=imbatranim:imbatranim --from=proddeps-out /app/node_modules ./node_modules
COPY --chown=imbatranim:imbatranim --from=proddeps-out /app/apps/backend/node_modules ./apps/backend/node_modules
# node_modules/domutils came over as a link to this folder. Nothing the backend
# runs loads it today; the folder is here so the link leads somewhere.
COPY --chown=imbatranim:imbatranim vendor/domutils-compat ./vendor/domutils-compat
COPY --chown=imbatranim:imbatranim --from=builder /app/apps/backend/dist ./apps/backend/dist
COPY --chown=imbatranim:imbatranim --from=builder /app/apps/core/dist ./public
COPY --from=wayland-host-out /out/imbatranim-wayland-host /usr/local/bin/imbatranim-wayland-host
COPY --from=icon-themes /out /usr/local/share/icons
COPY --chown=imbatranim:imbatranim package.json ./
COPY --chown=imbatranim:imbatranim apps/backend/package.json ./apps/backend/
COPY marketplace ./marketplace
COPY infrastructure/entrypoint.sh /entrypoint.sh
RUN chmod 0755 /entrypoint.sh \
 && mkdir -p /home/imbatranim \
 && chown -R imbatranim:imbatranim /home/imbatranim
USER imbatranim
# LISTEN_ADDRESS: the server listens on 127.0.0.1 unless told otherwise, which
# in a container nobody outside it reaches. Which of the machine's addresses
# the published ports answer on is Docker's to say (docker-compose.yml).
ENV NODE_ENV=production \
    PORT=8080 \
    LISTEN_ADDRESS=* \
    STATIC_ROOT=/app/public \
    FRONTEND_URL=http://localhost:8080 \
    DB_PATH=/home/imbatranim/.imbatranim/db.sqlite \
    NOTES_DIR=/home/imbatranim/notes \
    CONFIGS_DIR=/home/imbatranim/.imbatranim/configs \
    MARKETPLACE_DIR=/app/marketplace \
    IMAGE_VERSION=1.918.0
VOLUME /home/imbatranim
VOLUME /nix
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8080/health || exit 1
ENTRYPOINT ["/sbin/tini", "--", "/entrypoint.sh"]
# A young generation of 2 MiB semi-spaces (V8's default here grows to tens of
# MiB under load and keeps them): after 18,000 requests the backend held
# 118 MiB instead of 159, with the same CPU per request, per Terminal flood
# and per Linux window frame (measured 2026-11-23). On the command line, not
# in NODE_OPTIONS: a Terminal's shell inherits the backend's environment, and
# the owner's own Node programs keep V8's defaults.
CMD ["node", "--max-semi-space-size=2", "apps/backend/dist/main"]

FROM runtime-base AS dev
RUN apk add --no-cache python3 make g++ foot font-dejavu gtk+3.0-demo
WORKDIR /app
COPY --from=deps /app ./
COPY --from=wayland-host /out/imbatranim-wayland-host /usr/local/bin/imbatranim-wayland-host
COPY --from=icon-themes /out /usr/local/share/icons
COPY infrastructure/entrypoint.sh /entrypoint.sh
RUN chmod 0755 /entrypoint.sh \
 && install -d -o imbatranim -g imbatranim /home/imbatranim /app/.turbo \
      /app/apps/core/node_modules/.vite /app/apps/core/node_modules/.vite-temp \
 && chown imbatranim:imbatranim /app/apps/backend
COPY --chown=imbatranim:imbatranim package.json package-lock.json turbo.json ./
COPY --chown=imbatranim:imbatranim apps ./apps
# The shared workspace packages are SOURCE the dev server compiles (the
# @imbatranim/ui SDK lives here since the system-handle seam) — without them `turbo dev`
# fails on every dangling workspace dep. The old bind-mount dev flow never
# mounted them either, which is how host edits to packages/* silently did
# nothing in the container.
COPY --chown=imbatranim:imbatranim packages ./packages
COPY --chown=imbatranim:imbatranim marketplace ./marketplace
# The kit's test compares its icons with these drawings.
COPY --chown=imbatranim:imbatranim design/icon-pack/tools/pack.mjs ./design/icon-pack/tools/
USER imbatranim
ENV PORT=3001 \
    LISTEN_ADDRESS=* \
    FRONTEND_URL=http://localhost:5173 \
    DB_PATH=/home/imbatranim/.imbatranim/db.sqlite \
    NOTES_DIR=/home/imbatranim/notes \
    CONFIGS_DIR=/home/imbatranim/.imbatranim/configs \
    MARKETPLACE_DIR=/app/marketplace
EXPOSE 3001 5173
ENTRYPOINT ["/sbin/tini", "--", "/entrypoint.sh"]
CMD ["npx", "turbo", "dev"]
