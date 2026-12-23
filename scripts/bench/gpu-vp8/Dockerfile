# The throwaway image of the graphics chip trial (README.md). Not part of the OS.
FROM alpine:3.24
RUN apk add --no-cache ffmpeg intel-media-driver libva-utils
RUN adduser -D -u 1000 trial
# The bench clip, by the recipe of corpus/wiki/research-rendering-measured.md. Made here, once, so that the
# trial itself only has to decode it.
RUN ffmpeg -hide_banner -loglevel error -f lavfi -i testsrc2=size=1280x720:rate=30 -t 20 -c:v libvpx-vp9 \
      -crf 15 -b:v 0 -deadline good -cpu-used 2 -row-mt 1 -threads 4 -pix_fmt yuv420p -an -fflags +bitexact /opt/clip.webm
COPY trial.sh /usr/local/bin/trial.sh
ENTRYPOINT ["sh", "/usr/local/bin/trial.sh"]
