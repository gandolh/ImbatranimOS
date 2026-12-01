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
# ABI. nodejs-current is the Node 24 series on v3.22 (see the apk add below).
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
