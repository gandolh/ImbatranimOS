# gpu-vp8: can a graphics chip encode the desktop's video?

A throwaway trial (brief 204). It encodes the 720p bench clip with libvpx, set as the Wayland host sets it, and with
VA-API on an Intel graphics chip, and prints CPU, bytes and quality for both. It builds nothing into the OS. The method,
the bar and the results are on
[research-video-encoding-on-the-graphics-chip.md](../../../corpus/wiki/research-video-encoding-on-the-graphics-chip.md).

You need Docker and this folder, on an x86-64 Linux machine with about 3 GB of free disk. The build needs the network,
the trial doesn't. From this folder:

```bash
docker build -t imbatranim-gpu-trial .
docker run --rm --device /dev/dri/renderD128 imbatranim-gpu-trial
```

Paste back everything between "copy from here" and "copy to here". It holds the CPU's model, versions and numbers, and
no machine name or address. Then remove the image:

```bash
docker rmi imbatranim-gpu-trial
```

- A run takes under three minutes. A row that says "out of time" means the machine was too slow or too busy. Run it
  again when it is idle.
- Without `--device` only the libvpx half runs, on any machine.
- Give the device and nothing else. If user 1000 can't open it, the trial says so, adds the device's group inside its
  own container and says that it did.
- The working files stay inside the container and go with it. `trial.sh` also takes a folder as its argument and then
  writes only there.
- To use a clip you already have, mount it read-only: `-v <the file>:/clip/clip.rgba:ro`. It is raw 1280x720 RGBA, as
  `rendering.mjs --prepare --raw` of the folder above writes it. Without it the image decodes its own, made by the same
  recipe. The frames differ a little between ffmpeg versions, and both encoders get the same ones.
