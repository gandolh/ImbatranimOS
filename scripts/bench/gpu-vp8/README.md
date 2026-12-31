# gpu-vp8: can a graphics chip encode the desktop's video?

A throwaway trial (brief 204). It encodes the 720p bench clip with libvpx, set as the Wayland host sets it, and with
VA-API on an Intel graphics chip, and prints CPU, bytes and quality for both. It builds nothing into the OS. The method,
the bar and the results are on
[research-video-encoding-on-the-graphics-chip.md](../../../corpus/wiki/research-video-encoding-on-the-graphics-chip.md).

You need Docker and this folder, on an x86-64 Linux machine with an Intel graphics chip and about 3 GB of free disk. The
build needs the network, the runs don't. From this folder:

```bash
docker build -t imbatranim-gpu-trial .
docker run --rm --network none --device /dev/dri imbatranim-gpu-trial --opens
docker run --rm --network none --user 1000 --device /dev/dri \
  --group-add "$(stat -c %g /dev/dri/renderD128)" imbatranim-gpu-trial
```

- **The first run** takes seconds. It starts as the container's root, with only the device, and says whether root and
  user 1000 can open it, and whether user 1000 can once the device's group is added inside that container.
- **The second run** is the trial, as user 1000 with the device and its group and nothing else.

Paste back both blocks, each from "copy from here" to "copy to here". They hold the CPU's model, versions and numbers,
and no machine name or address. Then remove the image:

```bash
docker rmi imbatranim-gpu-trial
```

- The trial takes under three minutes. A row that says "out of time" means the machine was too slow or too busy. Run it
  again when it is idle.
- With more than one graphics device, `renderD128` may not be the Intel one. Add `-e TRIAL_DEVICE=/dev/dri/renderD129`
  to both runs and read the group from that node.
- Without `--device` and `--group-add` only the libvpx half runs, on any machine.
- The working files stay inside the container and go with it. `trial.sh` also takes a folder as its argument and then
  writes only there.
- To use a clip you already have, mount it read-only: `-v <the file>:/clip/clip.rgba:ro`. It is raw 1280x720 RGBA, as
  `rendering.mjs --prepare --raw` of the folder above writes it. Without it the image decodes its own, made by the same
  recipe. The frames differ a little between ffmpeg versions, and both encoders get the same ones.

**Without Docker**, `sh trial.sh` runs with the `ffmpeg` and `ffprobe` it finds (and `vainfo`, for the chip), as the
user who starts it. `TRIAL_CLIP` names a raw clip and `TRIAL_WEBM` a WebM one. With neither it first makes the clip,
which takes a minute or more. It needs 2.3 GB free in `/tmp` for the raw frames.
