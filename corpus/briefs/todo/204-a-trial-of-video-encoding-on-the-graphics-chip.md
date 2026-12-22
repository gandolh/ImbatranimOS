# Brief 204: A trial of video encoding on the graphics chip

**Depends on:** none. A machine with an Intel graphics chip runs the trial; the owner starts it.

**Builder:** Sonnet: a small container and a script.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 from [the rendering plan](../../wiki/research-rendering-plan.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

A graphics chip can encode video with almost no CPU. Intel's driver encodes VP8, the codec our tab already decodes, on
the chips from Kaby Lake to Tiger Lake and on DG1 (`docs/media_features.md` in intel/media-driver, read at
`b8a56444`). So on such a machine the host could use it with nothing changed in the tab. Whether it is worth the 40 MiB
driver, and whether an ordinary user in a container may open the chip at all, isn't known. This brief finds out. It
builds nothing into the OS.

## Decisions

All settled. None is open.

- **A trial only.** Building it in would be a brief of its own, filed only if the bar is met and the owner agrees to give
  the container the chip.
- **The bar for that later brief, written first:** at most a third of libvpx's CPU time per 720p frame, at no more than
  1.2 times the bytes for the same SSIM, and it runs as user 1000 with no added rights beyond the device.
- **ffmpeg does the encoding** (planner). Alpine 3.24's build has VA-API, and ffmpeg has `vp8_vaapi`, so no code of ours
  is needed to learn the numbers.
- **The image is separate** and thrown away afterwards: Alpine 3.24, `ffmpeg`, `intel-media-driver`, `libva-utils`. The
  OS's image doesn't change.
- **The input is the RGBA clip** of
  [research-video-in-linux-windows.md](../../wiki/research-video-in-linux-windows.md), since that is what the host has:
  the upload and the colour conversion on the chip count.

## Files you OWN

- `scripts/bench/gpu-vp8/` (new): a `Dockerfile`, `trial.sh` and a short `README.md`
- `corpus/wiki/research-rendering-measured.md`, or `research-video-encoding-on-the-graphics-chip.md` if 201 isn't done

## Files you must NOT touch

- `infrastructure/`, `apps/`

## What to do

1. `trial.sh` prints whether the device opens, as root and as user 1000, and what `vainfo` lists for VP8 and H.264.
2. It encodes the clip with `libvpx` at the host's settings (`apps/wayland-host/csrc/vp8.c`) and with `vp8_vaapi` at the
   same bitrate and one step up and down. For each it prints CPU time per frame, bytes per frame, PSNR and SSIM.
3. It does the same for `h264_vaapi`, as a fact for later, since newer Intel chips no longer encode VP8.
4. With no device it says so in one line, still runs the CPU half, and exits 0. Test that half here.
5. It finishes within three minutes and leaves nothing running.
6. Move the ticket to Ready for test with the exact build and run commands for the owner, and what to paste back.

## Acceptance

- The CPU half runs on a machine with no graphics chip, and its libvpx numbers are within 20% of the wiki page's or the
  difference is explained.
- After the owner's run: a table on the wiki page, and a sentence that says whether the bar was met.
- No machine's name or address is in the repo.
- `npm run check` exits 0. Nothing to deploy.
