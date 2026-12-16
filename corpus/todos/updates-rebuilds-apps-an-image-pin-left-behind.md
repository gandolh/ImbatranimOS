---
title: Updates rebuilds the apps a newer image pin left behind
created: 2026-12-14
status: promoted
tags: [linux-apps, nix, updates]
---

# Updates rebuilds the apps a newer image pin left behind

Promoted 2026-12-15 to [brief 173](../briefs/done/173-updates-rebuilds-the-apps-a-newer-image-pin-left-behind.md).

Brief 170 moved the image's nixpkgs pin from NixOS 26.05 to 26.11 and found a gap. When a new image's pin is newer
than the one the installed apps were built from, the image's pin wins at the next start, but boot never downloads, so
the installed apps stay on the old commit. Settings → Updates then offers nothing: an offer exists only for a
snapshot newer than the current pin (`linux-app-updates.service.ts`, `newer()`), and the offer compares the two pins'
package lists (`offer()`, `rowsFor(from.commit)` against `rowsFor(to.commit)`), not what is installed. On the
2026-12-14 walk, an image pin of 26.11.2099 over 26.05-built apps read "3 rebuilt, no changes" while Firefox went from
159 to 162. After a deploy that moves the pin, a desktop can keep an unsupported Firefox with nothing in the UI saying
so.

For the 26.11 move the owner works around it once: close the Linux apps, then Settings → Updates → Check → Upgrade
before deploying, and Free space after.

The fix: when the installed apps were built from an older commit than the current pin, Updates offers a rebuild onto
the current pin, with the versions that change, read from what is installed. Under the 1 GiB production cap, Nix
peaked at 754 MiB during the rebuild, so the offer asks for the Linux apps to be closed first. Don't run the rebuild
at boot.

Nearby, in the same pane:

- A snapshot found by a Check on 26.05 stays in the Upgrade slot after the image reaches 26.11, until the next Check.
- `infrastructure/README.md`'s Updates paragraph still says Check looks at "26.05, then 26.11".
