# ImbatranimOS kiosk-ISO build image.
#
# An Alpine 3.22 toolbox that produces the bootable kiosk ISO with the
# official aports `mkimage.sh` pipeline. Everything runs UNPRIVILEGED as the
# `build` user (abuild group) via fakeroot — no chroot / loop mounts — which
# is what lets it work in ordinary Docker on WSL2. (Privileged Docker is the
# known-good fallback if a host ever rejects the fakeroot path.)
#
# Pinned to alpine:3.22 so the ISO's runtime packages (nodejs-current,
# chromium, cage, seatd…) and the native node addons we compile here share one
# ABI. nodejs-current on v3.22 is Node 23.11.1 (Alpine's index, 2026-12-12),
# with no support and below the engines floor in the root package.json; Alpine
# 3.24 has Node 26.13.1, and the ISO moves there before anyone builds it again
# (corpus/todos/the-kiosk-iso-moves-to-alpine-3-24.md).
FROM alpine:3.22

RUN apk add --no-cache \
      alpine-sdk alpine-conf apk-tools \
      xorriso syslinux grub grub-efi mtools dosfstools \
      squashfs-tools fakeroot \
      bash sudo \
      nodejs-current npm python3 make g++

RUN adduser -D build && addgroup build abuild
RUN echo 'build ALL=(ALL) NOPASSWD: ALL' >> /etc/sudoers

USER build
WORKDIR /work
RUN abuild-keygen -a -i -n

ENTRYPOINT ["/bin/bash"]
