---
summary: Whether an Intel graphics chip should encode the video of Linux windows (brief 204). The trial is built in scripts/bench/gpu-vp8/, and its libvpx half was read on 2026-12-31 at 8.2 ms a 720p frame, within 20% of brief 89's row. The chip half waits for the owner's run, so whether the bar was met isn't known yet.
updated: 2026-12-31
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
[its README](../../scripts/bench/gpu-vp8/README.md) has the commands. ffmpeg does the encoding. The script also runs
outside the image, with the ffmpeg of the system it is on.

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

## The libvpx half

2026-12-31, a rented virtual machine (Intel Xeon at 2.10 GHz, 2 threads, no graphics chip), `trial.sh` run with `dash`
on Ubuntu 24.04, not in the image: ffmpeg 6.1.1, libvpx 1.14.0. The load was 1.1 before the first run and 2.0 before
the second. The clip's WebM was made there by the script (600 frames, raw sha256 starts `eaa8cc6898261bc4`). Two runs;
CPU is from both, the rest was the same in both.

| kbit/s | Bytes a frame | CPU ms a frame | of it encoding | PSNR (dB) | SSIM |
|---|---|---|---|---|---|
| 4 424 | 18 125 | 7.15, 7.66 | 4.77, 5.35 | 37.14 | 0.9952 |
| 5 000 | 20 495 | 8.27, 8.14 | 5.89, 5.83 | 38.00 | 0.9965 |
| 5 530 | 22 655 | 7.50, 7.39 | 5.12, 5.08 | 38.63 | 0.9972 |
| 6 636 | 27 200 | 7.15, 7.05 | 4.77, 4.74 | 39.70 | 0.9982 |

A new stream cost 18.7 ms of CPU for the encoder's start and one keyframe, in both runs.

Against [brief 89's row](research-video-in-linux-windows.md) at 5 000 kbit/s (9.73 ms, 20 731 bytes, 39.82 dB, SSIM
0.9954), all four are within the 20% the brief allows:

- **CPU** is 15 to 16% lower, on another processor. Of the 1.5 ms difference, about 0.9 is colour conversion: ffmpeg's took
  2.3 to 2.4 ms here, and the host's own took 3.3 ms there. The rest, about 0.5 ms, is in the encoding, where the
  processor, the libvpx build (1.14.0 here, 1.15.2 there) and the way it is called all differ and weren't separated.
- **Bytes** are 1% lower and **SSIM** 0.001 higher.
- **PSNR** is 1.8 dB lower. Turning the frames into 4:2:0 and back with no encoding gives 41.6 dB here, so that is not
  what holds it down. The clip was made and converted by other ffmpeg versions; which of these it is wasn't measured.
  Compare PSNR only between rows of one run.

A first try on 2026-12-23 ran in the image (ffmpeg 8.1.4, libvpx 1.15.2) on a laptop with a load of 9 to 16, so its
times aren't quoted.

## The chip half

Not run. It needs a machine with an Intel graphics chip, and the owner starts it. The script's chip branch was tried
only with stand-ins: a device that is no chip, and software encoders under the VA-API names. So an ffmpeg option that a
real chip refuses can still show up. The trial then prints ffmpeg's own error for that row and goes on.

**The image wasn't built again** after the change of 2026-12-31 (it now copies the script first and makes the clip with
it): the machine of that day can't pull Alpine.

From the repo root, on the machine with the chip:

```bash
docker build -t imbatranim-gpu-trial scripts/bench/gpu-vp8
docker run --rm --network none --device /dev/dri imbatranim-gpu-trial --opens
docker run --rm --network none --user 1000 --device /dev/dri \
  --group-add "$(stat -c %g /dev/dri/renderD128)" imbatranim-gpu-trial
docker rmi imbatranim-gpu-trial
```

Paste back the two blocks, each from "copy from here" to "copy to here".

| Encoder | kbit/s | Bytes a frame | CPU ms a frame | SSIM |
|---|---|---|---|---|
| `vp8_vaapi` | 4 424, 5 530, 6 636 | not measured yet | not measured yet | not measured yet |
| `h264_vaapi` | 4 424, 5 530, 6 636 | not measured yet | not measured yet | not measured yet |

H.264 is there as a fact for later, since newer Intel chips no longer encode VP8.

**Was the bar met?** Not known.

**The third condition depends on the host.** Docker passes a device node with the owner, group and mode it has outside.
Where the node is closed to everyone but root and its group, user 1000 needs that group as well as the device. The
first run says which it is.
