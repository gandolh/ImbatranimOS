---
title: The kiosk ISO moves to Alpine 3.24
created: 2026-12-14
status: dropped
tags: [iso, dependencies]
---

# The kiosk ISO moves to Alpine 3.24

Dropped 2026-12-15: the owner no longer supports the kiosk, and no ISO is planned; imbatranimOS is a server on a
host OS ([decisions-estate-era.md](../wiki/decisions-estate-era.md)).

The kiosk ISO (`iso/`) still builds on Alpine 3.22, and its notes used to call 3.22's `nodejs-current` "the Node 24
series". Read from Alpine's index on 2026-12-12, it is Node 23.11.1, a version with no support, below the root
`package.json` engines floor (`node >=26` since Brief 171) and behind the image's `node:26.15.0-alpine3.24`. Its
Chromium is 142. Alpine 3.24 has Node 26.13.1 and Chromium 158.

Nobody builds the ISO now, so Brief 171 corrected the notes and left the move here. It has to happen before anyone
builds the ISO again: an ISO built on 3.22 compiles the native addons for, and boots, a Node the repo doesn't support.

The pins that move together: `FROM alpine:3.22` in `iso/Dockerfile`, `ISO_APORTS_REF` (`3.22-stable`) and
`ALPINE_BRANCH` (`v3.22`) in `iso/scripts/run-mkimage.sh`, an `ISO_APORTS_SHA` if a build sets one, and the Alpine 3.22
lines in `iso/README.md`. Check that `nodejs-current` on the new branch is a Node 26, that the native addons
(`better-sqlite3`, `node-pty`) build in the toolbox, and that the payload strip in `iso/scripts/build-payload.sh` still
keeps their binaries. Then build the ISO and boot it once.
