# The throwaway image of the graphics chip trial (README.md). Not part of the OS.
FROM alpine:3.24
RUN apk add --no-cache ffmpeg intel-media-driver libva-utils
RUN adduser -D -u 1000 trial
COPY trial.sh /usr/local/bin/trial.sh
# The bench clip, made here, once, so that the trial itself only has to decode it.
RUN sh /usr/local/bin/trial.sh --make-clip /opt/clip.webm
ENTRYPOINT ["sh", "/usr/local/bin/trial.sh"]
