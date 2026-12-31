#!/bin/sh
# Can this machine's graphics chip encode the desktop's video? Made to run in the image of the Dockerfile beside
# it, as README.md says, and runs in any Linux with ffmpeg too. It prints one block of text with no machine name
# or address. It writes only in the folder it is given (the first argument, /tmp/trial when there is none).
# "--opens" only says who can open the device, and "--make-clip <file>" only makes the bench clip.

DEVICE=${TRIAL_DEVICE:-/dev/dri/renderD128}
GIVEN=${TRIAL_CLIP:-/clip/clip.rgba}
WEBM=${TRIAL_WEBM:-/opt/clip.webm}
FRAME_BYTES=3686400
# What the host asks libvpx for at 1280x720 and 30 frames a second is 0.2 bits a pixel: 5530 kbit/s
# (apps/wayland-host/src/video.rs). One step is 20% down and up. 5000 is the row on the wiki page.
LOW=4424
HOST=5530
HIGH=6636
WIKI=5000
# The whole trial has to end within three minutes.
BUDGET=170

left() { echo $((DEADLINE - $(date +%s))); }

# run <log> <ffmpeg arguments…>: fails when there is no time left, or when ffmpeg does.
run() {
  log=$1
  shift
  [ "$(left)" -gt 0 ] || { echo "out of time" >"$log"; return 1; }
  timeout "$(left)" ffmpeg -hide_banner -nostdin -nostats -benchmark -filter_threads 1 -y "$@" >"$log" 2>&1
}

why() { grep -vE '^bench:|^ ' "$1" | tail -n 2 | sed 's/^/    /'; }

# The user and system CPU of a run, and the time it took, in milliseconds.
cpu_ms() { sed -n 's/^bench: utime=\([0-9.]*\)s stime=\([0-9.]*\)s.*/\1 \2/p' "$1" | awk '{ print ($1 + $2) * 1000 }'; }
elapsed_ms() { sed -n 's/^bench: utime=.* rtime=\([0-9.]*\)s.*/\1/p' "$1" | awk '{ print $1 * 1000 }'; }

raw_input() { echo "-f rawvideo -pix_fmt rgba -s 1280x720 -r 30 -i $1"; }

# How the host calls libvpx (apps/wayland-host/csrc/vp8.c), in ffmpeg's words. ffmpeg sets the "optimal"
# buffer level itself, to 833 ms where the host has 600.
libvpx_args() {
  echo "-c:v libvpx -b:v $1k -minrate $1k -maxrate $1k -bufsize $1k -rc_init_occupancy $(($1 / 2))k" \
    "-qmin 2 -qmax 56 -undershoot-pct 100 -overshoot-pct 15 -deadline realtime -cpu-used -16 -threads 1" \
    "-lag-in-frames 0 -auto-alt-ref 0 -noise-sensitivity 0 -static-thresh 1 -max-intra-rate 300" \
    "-drop-threshold 0 -g 600 -keyint_min 600"
}

# The chip gets the RGBA frame as it is, and converts it to NV12 itself, with libvpx's matrix and range.
UPLOAD="format=rgba,hwupload,scale_vaapi=format=nv12:out_color_matrix=bt601:out_range=limited"

# chip_args <codec> <kbit/s> <low_power>
chip_args() {
  extra=""
  [ "$1" = h264 ] && extra="-bf 0"
  echo "-c:v $1_vaapi -low_power $3 -rc_mode CBR -b:v $2k -maxrate $2k -bufsize $2k -g 600 $extra"
}

# Prints "<PSNR over RGB> <SSIM over luma>" of an encoded file against the frames it came from.
score() {
  run "$WORK/score.log" -r 30 -f "$2" -i "$1" $(raw_input "$CLIP") -lavfi \
    "[0:v]setpts=N/30/TB,split[d1][d2];[1:v]setpts=N/30/TB,split[s1][s2];\
[d1]scale=in_color_matrix=bt601:in_range=limited,format=rgb24[dr];[s1]format=rgb24[sr];[dr][sr]psnr;\
[d2]format=yuv420p[dy];[s2]scale=out_color_matrix=bt601:out_range=limited,format=yuv420p[sy];[dy][sy]ssim" \
    -f null - || { echo "- -"; return; }
  psnr=$(sed -n 's/.*PSNR.* average:\([0-9.a-z]*\).*/\1/p' "$WORK/score.log")
  ssim=$(sed -n 's/.*SSIM Y:\([0-9.]*\).*/\1/p' "$WORK/score.log")
  awk -v p="${psnr:--}" -v s="${ssim:--}" 'BEGIN { print (p ~ /^[0-9]/ ? sprintf("%.2f", p) : p), (s == "-" ? s : sprintf("%.4f", s)) }'
}

row() { printf '  %-11s %6s %8s %7s %7s %8s %6s %7s %4s\n' "$@"; }

# a_frame <ms over the whole clip> <ms to take off it, or "-">: ms a frame.
a_frame() { awk -v t="$1" -v off="$2" -v f="$FRAMES" 'BEGIN { print (t == "-" || off == "-") ? "-" : sprintf("%.2f", (t - off) / f) }'; }

# encode <name> <format> <kbit/s> <CPU with no encoder, ms> <filter> <encoder arguments>
encode() {
  out="$WORK/out.$2"
  # shellcheck disable=SC2086
  if ! run "$WORK/enc.log" $DEVICE_ARGS $(raw_input "$CLIP") -vf "$5" $6 -f "$2" "$out"; then
    echo "  $1 at $3 kbit/s failed:"
    why "$WORK/enc.log"
    return 1
  fi
  ffprobe -v error -show_entries packet=size,flags -of csv=p=0 "$out" >"$WORK/packets"
  stats=$(awk -F, '{ bytes += $1; frames++; if ($2 ~ /K/) keys++ } END { print frames + 0, bytes + 0, keys + 0 }' \
    "$WORK/packets")
  set -- "$1" "$2" "$3" "$4" $stats "$(cpu_ms "$WORK/enc.log")" "$(elapsed_ms "$WORK/enc.log")"
  [ "$5" -gt 0 ] || { echo "  $1 at $3 kbit/s wrote no frame"; return 1; }
  # shellcheck disable=SC2046,SC2086
  row "$1" "$3" $(($6 / $5)) "$(a_frame "$8" "$READ")" "$(a_frame "$8" "$4")" "$(a_frame "$9" 0)" \
    $(score "$out" "$2") "$7"
  [ "$5" -eq "$FRAMES" ] || echo "    (only $5 of $FRAMES frames came out)"
  rm -f "$out"
}

# baseline <filter>: the CPU of reading the whole clip through a filter, with no encoder. "-" when it fails.
baseline() {
  # shellcheck disable=SC2086
  run "$WORK/base.log" $DEVICE_ARGS $(raw_input "$CLIP") -vf "$1" -c:v wrapped_avframe -f null - || { echo -; return; }
  cpu_ms "$WORK/base.log"
}

# fresh <name> <format> <filter> <encoder arguments>: a new process, so a new stream and a new encoder, for
# each of 30 frames, less the same process with no encoder. What is left is starting an encoder and one
# keyframe.
fresh() {
  with=0
  without=0
  n=0
  for frame in "$WORK"/frame-*.rgba; do
    # shellcheck disable=SC2086
    run "$WORK/one.log" $DEVICE_ARGS $(raw_input "$frame") -vf "$3" $4 -f "$2" "$WORK/one.$2" &&
      run "$WORK/none.log" $DEVICE_ARGS $(raw_input "$frame") -vf "$3" -c:v wrapped_avframe -f null - || {
      echo "  $1: stopped after $n streams"
      why "$WORK/one.log"
      break
    }
    with=$(awk -v a="$with" -v b="$(cpu_ms "$WORK/one.log")" 'BEGIN { print a + b }')
    without=$(awk -v a="$without" -v b="$(cpu_ms "$WORK/none.log")" 'BEGIN { print a + b }')
    n=$((n + 1))
  done
  [ "$n" -gt 0 ] && awk -v name="$1" -v w="$with" -v o="$without" -v n="$n" 'BEGIN {
    printf "  %-11s %.2f ms of CPU for each new stream (%d streams)\n", name, (w - o) / n, n }'
}

# The part that runs as the user who encodes: trial.sh --encode <work folder> <deadline>
encode_all() {
  WORK=$1
  DEADLINE=$2
  CLIP=$(cat "$WORK/clip-path")
  FRAMES=$(($(stat -c %s "$CLIP") / FRAME_BYTES))
  i=0
  while [ $((i * 20)) -lt "$FRAMES" ]; do
    dd if="$CLIP" of="$WORK/frame-$i.rgba" bs=$FRAME_BYTES skip=$((i * 20)) count=1 2>/dev/null
    i=$((i + 1))
    [ "$i" -lt 30 ] || break
  done

  echo
  echo "One stream over the whole clip. All times are ms a frame. \"CPU\" is the ffmpeg process less what only"
  echo "reading the frames costs: converting its colours (on the chip, for the _vaapi rows) and encoding."
  echo "\"enc\" also takes off the converting. Elapsed is time passed. PSNR over RGB, SSIM over luma."
  row encoder kbit/s bytes/fr CPU enc elapsed PSNR SSIM keys

  DEVICE_ARGS=""
  READ=$(baseline null)
  converted=$(baseline format=yuv420p)
  status=0
  for k in $LOW $WIKI $HOST $HIGH; do
    encode libvpx ivf "$k" "$converted" format=yuv420p "$(libvpx_args "$k")" || status=1
  done
  echo "  (libvpx $(sed -n 's/^\[libvpx @ [^]]*\] \(v[0-9][^ ]*\).*/\1/p' "$WORK/enc.log" | head -n 1))"
  echo "  (only reading the frames: $(a_frame "$READ" 0); ffmpeg's colour conversion: $(a_frame "$converted" "$READ"))"

  chip=""
  if opens_here; then
    DEVICE_ARGS="-vaapi_device $DEVICE"
    uploaded=$(baseline "$UPLOAD")
    if [ "$uploaded" = - ]; then
      echo "  The chip doesn't take the frames:"
      why "$WORK/base.log"
    else
      echo "  (the CPU of handing a frame to the chip to convert: $(a_frame "$uploaded" "$READ"))"
    fi
    for codec in vp8 h264; do
      format=ivf
      [ "$codec" = h264 ] && format=h264
      # Some chips encode only in "low power" mode. One frame tells which mode works.
      mode=""
      for low in 0 1; do
        # shellcheck disable=SC2046
        if run "$WORK/probe.log" $DEVICE_ARGS $(raw_input "$WORK/frame-0.rgba") -vf "$UPLOAD" \
          $(chip_args $codec $HOST $low) -f $format "$WORK/probe.$format"; then
          mode=$low
          break
        fi
      done
      if [ -z "$mode" ]; then
        echo "  ${codec}_vaapi doesn't encode:"
        why "$WORK/probe.log"
        continue
      fi
      [ "$mode" = 1 ] && echo "  (${codec}_vaapi works only in low-power mode)"
      [ "$codec" = vp8 ] && chip=$mode
      for k in $LOW $HOST $HIGH; do
        encode "${codec}_vaapi" $format "$k" "$uploaded" "$UPLOAD" "$(chip_args $codec "$k" "$mode")"
      done
    done
  fi

  echo
  echo "A new stream for every frame, at $HOST kbit/s: starting the encoder and one keyframe."
  DEVICE_ARGS=""
  fresh libvpx ivf format=yuv420p "$(libvpx_args $HOST)"
  if [ -n "$chip" ]; then
    DEVICE_ARGS="-vaapi_device $DEVICE"
    fresh vp8_vaapi ivf "$UPLOAD" "$(chip_args vp8 $HOST "$chip")"
  fi
  return $status
}

# The recipe of the clip on corpus/wiki/research-rendering-measured.md.
make_clip() {
  ffmpeg -hide_banner -nostdin -loglevel error -y -f lavfi -i testsrc2=size=1280x720:rate=30 -t 20 \
    -c:v libvpx-vp9 -crf 15 -b:v 0 -deadline good -cpu-used 2 -row-mt 1 -threads 4 -pix_fmt yuv420p -an \
    -fflags +bitexact "$1"
}

open_command() { echo 'exec 3<>'"$DEVICE"; }
opens_here() { sh -c "$(open_command)" 2>/dev/null; }
as_trial() { su -s /bin/sh trial -c "$1"; }

# Root in the image can drop to its user 1000. Anywhere else the trial runs as whoever started it.
can_switch() { [ "$(id -u)" = 0 ] && id trial >/dev/null 2>&1; }

# says_opens <who> <command…>: whether the command, which opens the device, works.
says_opens() {
  who=$1
  shift
  message=$("$@" 2>&1) && answer=yes || answer="no (${message##*: })"
  echo "  opens as $who: $answer"
}

report_device() {
  if [ ! -e "$DEVICE" ]; then
    echo "No graphics device at $DEVICE: only the CPU half runs."
    return
  fi
  echo "Device: mode $(stat -c '%a, owner %u, group %g' "$DEVICE")"
  if can_switch; then
    says_opens "root, with only the device" sh -c "$(open_command)"
    says_opens "user 1000, with only the device" as_trial "$(open_command)"
  else
    says_opens "uid $(id -u), with groups $(id -G | tr ' ' ',')" sh -c "$(open_command)"
  fi
}

# Gives user 1000 the group that owns the device, and leaves its number in $gid.
add_device_group() {
  gid=$(stat -c %g "$DEVICE")
  group=$(awk -F: -v g="$gid" '$3 == g { print $1 }' /etc/group)
  [ -n "$group" ] || { group=chip; addgroup -g "$gid" "$group"; }
  addgroup trial "$group"
}

case "${1:-}" in
--encode)
  encode_all "$2" "$3"
  exit
  ;;
--make-clip)
  make_clip "$2"
  exit
  ;;
--opens)
  echo "----- imbatranim graphics chip trial: copy from here -----"
  report_device
  # The group is the one right the trial may have to add to the device.
  if [ -e "$DEVICE" ] && can_switch && ! as_trial "$(open_command)" 2>/dev/null; then
    add_device_group
    says_opens "user 1000, with the device's group ($gid) added" as_trial "$(open_command)"
  fi
  echo "----- copy to here -----"
  exit 0
  ;;
esac

start=$(date +%s)
DEADLINE=$((start + BUDGET))
folder=${1:-/tmp/trial}
mkdir -p "$folder" || exit 1
WORK=$(mktemp -d "$folder/work.XXXXXX") || exit 1
trap 'rm -rf "$WORK"' EXIT
trap 'exit 130' INT TERM
chmod 755 "$WORK"
if can_switch; then chown trial "$WORK"; fi

if [ -f /etc/alpine-release ]; then
  system="Alpine $(cat /etc/alpine-release)"
  packages=", $(apk list -I libvpx intel-media-driver 2>/dev/null | awk '{ print $1 }' | sort | tr '\n' ' ')"
else
  system=$(sed -n 's/^PRETTY_NAME="\{0,1\}\([^"]*\).*/\1/p' /etc/os-release)
  packages=""
fi

echo "----- imbatranim graphics chip trial: copy from here -----"
echo "CPU: $(sed -n 's/^model name[^:]*: //p' /proc/cpuinfo | head -n 1), $(nproc) threads, $(uname -m)"
echo "Runs on: $system, $(ffmpeg -version | sed -n '1s/^\(ffmpeg version [^ ]*\).*/\1/p')$packages"
echo "Load when it began: $(cut -d' ' -f1-3 /proc/loadavg)"

report_device

# Encode as user 1000 where that user can, since the OS runs as it. Where it can't, say what it would take.
USER_1000=no
if can_switch; then USER_1000=yes; fi
if [ "$USER_1000" = yes ] && [ -e "$DEVICE" ] && ! as_trial "$(open_command)" 2>/dev/null; then
  add_device_group
  if as_trial "$(open_command)" 2>/dev/null; then
    echo "  opens as user 1000 with the device's group ($gid) added: yes (a right beyond the device)"
    echo "  Encoding below runs as user 1000 with that group."
  else
    echo "  opens as user 1000 with the device's group ($gid) added: no"
    echo "  Encoding below runs as root."
    USER_1000=no
  fi
fi

if [ -e "$DEVICE" ] && ! can_switch && ! opens_here; then
  echo "The device doesn't open, so only the CPU half runs."
fi

if [ -e "$DEVICE" ] && opens_here; then
  echo "vainfo, VP8 and H.264:"
  if timeout 20 vainfo --display drm --device "$DEVICE" >"$WORK/vainfo" 2>&1; then
    grep -E 'Driver version|VAProfileVP8|VAProfileH264|rror|fail' "$WORK/vainfo" | sed 's/^ */  /'
    grep -qE 'VAProfileVP8.*Enc' "$WORK/vainfo" || echo "  (no VP8 encoder listed)"
  else
    echo "  vainfo failed:"
    tail -n 2 "$WORK/vainfo" | sed 's/^/    /'
  fi
fi

if [ -f "$GIVEN" ]; then
  CLIP=$GIVEN
  from="a raw file that was given"
else
  CLIP=$WORK/clip.rgba
  from="decoded here from the clip's WebM"
  if [ ! -f "$WEBM" ]; then
    echo "Making the clip first. That time isn't part of the three minutes."
    WEBM=$WORK/clip.webm
    make_clip "$WEBM" || exit 1
    DEADLINE=$(($(date +%s) + BUDGET))
  fi
  if ! run "$WORK/clip.log" -i "$WEBM" -f rawvideo -pix_fmt rgba "$CLIP"; then
    echo "The clip can't be decoded (it needs 2.3 GB of free disk):"
    why "$WORK/clip.log"
    exit 1
  fi
  chmod 644 "$CLIP"
fi
echo "$CLIP" >"$WORK/clip-path"
echo "Clip: $from, $(($(stat -c %s "$CLIP") / FRAME_BYTES)) frames of 1280x720 RGBA, sha256 $(sha256sum "$CLIP" | cut -c1-16)…"

if [ "$USER_1000" = yes ]; then
  as_trial "sh '$0' --encode '$WORK' $DEADLINE"
else
  sh "$0" --encode "$WORK" "$DEADLINE"
fi
status=$?

echo
echo "Took $(($(date +%s) - start)) s. Load at the end: $(cut -d' ' -f1-3 /proc/loadavg)"
echo "----- copy to here -----"
exit $status
