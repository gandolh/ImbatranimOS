---
summary: Whether an Intel graphics chip should encode the video of Linux windows (brief 204). The trial is built in scripts/bench/gpu-vp8/, and its libvpx half was tried on 2026-12-23 on a busy machine. The chip half waits for the owner's run, so whether the bar was met isn't known yet.
updated: 2026-12-23
---

# Research: video encoding on the graphics chip

**Not decided.** No chip has run the trial yet. [The rendering plan](research-rendering-plan.md) asked for it, and
nothing of it is built into the OS.

## The question and the bar

Intel's driver encodes VP8, which the tab already decodes, on the chips from Kaby Lake to Tiger Lake and on DG1
(`docs/media_features.md` in intel/media-driver, read at `b8a56444`). Building it in would be a brief of its own. It is
filed only if all three hold and the owner agrees to give the container the chip. Written before any run:

1. at most a third of libvpx's CPU time per 720p frame,
2. at no more than 1.2 times the bytes for the same SSIM,
3. as user 1000, with no added rights beyond the device.

## How the trial measures

`scripts/bench/gpu-vp8/` is a separate image, Alpine 3.24 with ffmpeg, `intel-media-driver` and `libva-utils`, and
[its README](../../scripts/bench/gpu-vp8/README.md) has the commands. ffmpeg does the encoding.

- **The frames** are the RGBA clip of [research-rendering-measured.md](research-rendering-measured.md), 600 frames.
- **libvpx** is set as `apps/wayland-host/csrc/vp8.c` sets it. One thing differs: ffmpeg picks the "optimal" buffer
  level itself, 833 ms where the host has 600.
- **The bitrates** are what the host asks for at 30 frames a second, 5 530 kbit/s, and 20% down and up. libvpx also runs
  at 5 000, the row of [brief 89's measurement](research-video-in-linux-windows.md).
- **CPU** is the whole ffmpeg process less the same run that only reads the frames, so it holds the colour conversion
  and the encoding, as the host's thread does. **Judge the first condition on that column.** With the chip the
  conversion runs on the chip, and what is left is handing the frames over.
- **PSNR** is over RGB and **SSIM** over luma. Judge the second condition on SSIM, between the two nearest rows.
- **A new stream for every frame** is measured too. The host starts a new stream often while a clip plays (brief 201's
  try-out), so what starting one costs counts. It is a new ffmpeg process for each of 30 frames, less the same process
  with no encoder.

## The libvpx half: tried on a busy machine

**These are not results to quote.** 2026-12-23, AMD Ryzen 7 7735U, one CPU (`--cpus 1`), with a load between 9 and 16.
libvpx 1.15.2, ffmpeg 8.1.4.

| kbit/s | Bytes a frame | CPU ms a frame | of it encoding | PSNR (dB) | SSIM |
|---|---|---|---|---|---|
| 4 424 | 18 129 | 13.62 | 11.37 | 35.35 | 0.9953 |
| 5 000 | 20 496 | 11.39 | 9.13 | 35.83 | 0.9965 |
| 5 530 | 22 658 | 15.29 | 13.04 | 36.16 | 0.9972 |
| 6 636 | 27 202 | 12.45 | 10.19 | 36.68 | 0.9981 |

A new stream cost 39.8 ms of CPU for the encoder's start and one keyframe.

Against brief 89's row at 5 000 kbit/s (9.73 ms, 20 731 bytes, 39.82 dB, SSIM 0.9954):

- **CPU** is 17% higher and **bytes** 1% lower, both within the 20% the brief allows. CPU is not steady under this load:
  the four rows don't even rise with the bitrate, and another try on the same day gave from 6.5 to 11.5 ms with no CPU
  cap.
- **PSNR** is 4 dB lower, and that is the scoring, not the encoder. Here the frames go to 4:2:0 and back through
  ffmpeg's conversion, and that round trip with no encoding at all gives 37.85 dB on the first 100 frames. So brief 89
  converted differently, and PSNR compares only between rows of one run.

**To take them again** on a quiet machine, from the repo root, in the same hour as brief 201's runs but not beside them:

```bash
docker build -qt imbatranim-gpu-trial scripts/bench/gpu-vp8 && docker run --rm --cpus 1 -v "$HOME/.cache/imbatranim-bench/clip.rgba:/clip/clip.rgba:ro" imbatranim-gpu-trial; docker rmi imbatranim-gpu-trial
```

## The chip half

Not run. It needs a machine with an Intel graphics chip, and the owner starts it. The script's chip branch was tried
only with stand-ins: a device that is no chip, and software encoders under the VA-API names. So an ffmpeg option that a
real chip refuses can still show up. The trial then prints ffmpeg's own error for that row and goes on.

| Encoder | kbit/s | Bytes a frame | CPU ms a frame | SSIM |
|---|---|---|---|---|
| `vp8_vaapi` | 4 424, 5 530, 6 636 | not measured yet | not measured yet | not measured yet |
| `h264_vaapi` | 4 424, 5 530, 6 636 | not measured yet | not measured yet | not measured yet |

H.264 is there as a fact for later, since newer Intel chips no longer encode VP8.

**Was the bar met?** Not known.

**The third condition depends on the host.** Docker passes a device node with the owner, group and mode it has outside.
Where the node is closed to everyone but root and its group, user 1000 needs that group as well as the device. The
trial prints which it is.
