import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Download, Music, RotateCcw, X } from "lucide-react";
import {
  Button,
  cn,
  fileName,
  useDocumentedShortcuts,
  useSystem,
  useSystemSound,
  useTopWindowKeydown,
} from "@imbatranim/ui";
import type { MediaKind } from "../api/listDir";
import { isRewrappedAfter, isRewrappedFirst } from "../lib/filmWay";
import { lacksHevcReport, mediaErrorReport, type MediaReport } from "../lib/mediaError";
import { TransportBar } from "./TransportBar";
import {
  ARROW_SKIP_SECONDS,
  COARSE_SKIP_SECONDS,
  VOLUME_STEP,
  bufferedRanges,
  clampSeek,
  elementLoudness,
} from "../lib/transport";
import { readSubtitles } from "../lib/readSubtitles";
import { parseSubtitles, stripSsaOverrides } from "../lib/subtitles";
import { firstSecond } from "../lib/resume";
import type { RepeatMode } from "../lib/queueOrder";
import { formatTime } from "../lib/formatTime";

/** How much of a film is played before the word about its missing sound goes by itself. */
const SOUND_NOTE_SECONDS = 10;
const BLOCKED = "Playback was blocked by the browser. Press play to start.";

type TrackStageProps = {
  /** In a narrow window the stage is then as high as its film or its name, and the queue under it has the rest. */
  hasQueue: boolean;
  root: string;
  path: string;
  kind: MediaKind;
  initialVolume: number;
  initialMuted: boolean;
  initialRate: number;
  autoPlay: boolean;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onEnded: () => void;
  onVolumeChange: (volume: number, muted: boolean) => void;
  onRateChange: (rate: number) => void;
  repeat: RepeatMode;
  onCycleRepeat: () => void;
  shuffle: boolean;
  onToggleShuffle: () => void;
  subtitlePath: string | null;
  resumeAt: number | null;
  /** Where the track starts whatever {@link resumeAt} says, with no word about it; null to go by that. */
  startAt: number | null;
  onSecond: (second: number) => void;
  onProgress: (position: number, duration: number) => void;
  onStartOver: () => void;
};

export function TrackStage({
  hasQueue,
  root,
  path,
  kind,
  initialVolume,
  initialMuted,
  initialRate,
  autoPlay,
  canPrev,
  canNext,
  onPrev,
  onNext,
  onEnded,
  onVolumeChange,
  onRateChange,
  repeat,
  onCycleRepeat,
  shuffle,
  onToggleShuffle,
  subtitlePath,
  resumeAt,
  startAt,
  onSecond,
  onProgress,
  onStartOver,
}: TrackStageProps) {
  const system = useSystem();
  const os = useSystemSound();
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(initialVolume);
  const [muted, setMuted] = useState(initialMuted);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorHint, setErrorHint] = useState("");
  /** The browser refused to start the track without a press of Play. Over once it plays, whatever started it. */
  const [isBlocked, setIsBlocked] = useState(false);
  const [buffered, setBuffered] = useState<[number, number][]>([]);
  const [playbackRate, setPlaybackRate] = useState(initialRate);
  const [subtitlesOn, setSubtitlesOn] = useState<boolean | null>(null);
  const [resumedFrom, setResumedFrom] = useState<number | null>(null);
  /** What is said of a film whose sound can't be played, until enough of it was played or it is closed. */
  const [soundNote, setSoundNote] = useState<string | null>(null);
  const [isFilmFirst] = useState(() => isRewrappedFirst(path, kind));
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const textTrackRef = useRef<TextTrack | null>(null);
  /** A film on its way to the element, and whether it is to play then; null at any other time. */
  const openingRef = useRef<{ play: boolean } | null>(null);
  const liveRef = useRef({ resumeAt, startAt, onSecond, onProgress, repeat });
  useEffect(() => {
    liveRef.current = { resumeAt, startAt, onSecond, onProgress, repeat };
  });
  const src = system.fs.downloadUrl(root, path);

  useEffect(() => {
    const found = mediaRef.current;
    if (!found) return;
    const el = found;
    const closing = new AbortController();
    const name = fileName(path, "this file");
    let isRewrapped = isFilmFirst;

    function handleLoadedMetadata() {
      setDuration(el.duration || 0);
      const { second, isResumed } = firstSecond(liveRef.current, el.duration);
      if (second > 0) el.currentTime = second;
      if (isResumed) setResumedFrom(second);
    }
    let lastReported = 0;
    let lastSecond = 0;
    function handleTimeUpdate() {
      // A film that failed is emptied, which puts the element back to 0. Its window keeps the second it had come to.
      if (closing.signal.aborted) return;
      setCurrentTime(el.currentTime);
      if (secondsPlayed(el) >= SOUND_NOTE_SECONDS) setSoundNote(null);
      const second = Math.floor(el.currentTime);
      if (second !== lastSecond) liveRef.current.onSecond(second);
      lastSecond = second;
      if (Math.abs(el.currentTime - lastReported) < 5) return;
      lastReported = el.currentTime;
      liveRef.current.onProgress(el.currentTime, el.duration);
    }
    function handlePlay() {
      // An element that a failure left empty says it plays too, and then waits for ever.
      if (closing.signal.aborted) return;
      setIsPlaying(true);
      setIsBlocked(false);
    }
    function handlePause() {
      setIsPlaying(false);
    }
    function handleEnded() {
      setIsPlaying(false);
      liveRef.current.onProgress(0, el.duration);
      if (liveRef.current.repeat === "one") {
        el.currentTime = 0;
        void el.play().catch(() => undefined);
        return;
      }
      onEnded();
    }
    function handleError() {
      if (openingRef.current) return;
      const report = mediaErrorReport(el.error, path, name);
      if (!isRewrapped && isRewrappedAfter(el.error, kind)) void openRewrapped(!el.paused, report);
      else fail(report);
    }
    function fail(report: MediaReport) {
      closing.abort();
      setIsPlaying(false);
      setErrorMsg(report.message);
      setErrorHint(report.hint);
      system.notify({
        title: "Cannot play this file",
        body: report.hint ? `${report.message} ${report.hint}` : report.message,
        level: "error",
      });
    }

    /** `refusal` is what the browser's own player said of the file; null for one it wasn't asked about. */
    async function openRewrapped(isWanted: boolean, refusal: MediaReport | null) {
      const opening = { play: isWanted };
      openingRef.current = opening;
      isRewrapped = true;
      setIsPlaying(false);
      setErrorMsg(null);
      setIsBlocked(false);
      const start = await import("../film/openFilm")
        .then(({ openFilm }) =>
          openFilm(el as HTMLVideoElement, src, {
            signal: closing.signal,
            from: (length) => firstSecond(liveRef.current, length).second,
            onFailed: (cause) => {
              const code = cause === "network" ? MediaError.MEDIA_ERR_NETWORK : MediaError.MEDIA_ERR_DECODE;
              fail(mediaErrorReport({ code }, path, name));
            },
            onSilent: (sound) => setSoundNote(silentFilmNote(sound)),
          }),
        )
        .catch(() => "not this way" as const);
      if (closing.signal.aborted) return;
      openingRef.current = null;
      if (start !== "playing" && refusal) return fail(refusal);
      if (start === "no HEVC") return fail(lacksHevcReport(name));
      if (start === "not this way") el.src = src;
      if (opening.play) play(el);
    }

    const handleProgress = () => setBuffered(bufferedRanges(el));
    el.addEventListener("loadedmetadata", handleLoadedMetadata);
    el.addEventListener("timeupdate", handleTimeUpdate);
    el.addEventListener("progress", handleProgress);
    el.addEventListener("play", handlePlay);
    el.addEventListener("pause", handlePause);
    el.addEventListener("ended", handleEnded);
    el.addEventListener("error", handleError);

    // A short or kept file can be known before this effect runs, and its event is gone by then.
    if (el.readyState >= HTMLMediaElement.HAVE_METADATA) handleLoadedMetadata();

    // The default too: a new address on the element puts its speed back to that.
    el.defaultPlaybackRate = initialRate;
    el.playbackRate = initialRate;
    if (isFilmFirst) void openRewrapped(autoPlay, null);
    else if (autoPlay) play(el);

    return () => {
      closing.abort();
      openingRef.current = null;
      el.removeEventListener("loadedmetadata", handleLoadedMetadata);
      el.removeEventListener("timeupdate", handleTimeUpdate);
      el.removeEventListener("progress", handleProgress);
      el.removeEventListener("play", handlePlay);
      el.removeEventListener("pause", handlePause);
      el.removeEventListener("ended", handleEnded);
      el.removeEventListener("error", handleError);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-once for this track; see the comment above the effect.
  }, []);

  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    const out = elementLoudness({ volume, muted }, os);
    el.volume = out.volume;
    el.muted = out.muted;
  }, [volume, muted, os]);

  function setMediaRef(el: HTMLVideoElement | HTMLAudioElement | null) {
    mediaRef.current = el;
  }

  useEffect(() => {
    const el = mediaRef.current;
    if (!el || !subtitlePath) return;
    let cancelled = false;
    void (async () => {
      try {
        const text = await readSubtitles(system, root, subtitlePath);
        if (cancelled) return;
        const cues = parseSubtitles(text);
        if (cues.length === 0) return;
        const track = el.addTextTrack("subtitles", fileName(subtitlePath, "Subtitles"), "und");
        for (const cue of cues) {
          try {
            track.addCue(new VTTCue(cue.start, cue.end, stripSsaOverrides(cue.text)));
          } catch {
            // One cue the platform rejects must not lose the other nine hundred.
          }
        }
        track.mode = "showing";
        textTrackRef.current = track;
        setSubtitlesOn(true);
      } catch (err) {
        // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
        console.error("[media-player] failed to load subtitles", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [subtitlePath, root, system]);

  const toggleSubtitles = useCallback(() => {
    const track = textTrackRef.current;
    if (!track) return;
    const next = track.mode !== "showing";
    track.mode = next ? "showing" : "hidden";
    setSubtitlesOn(next);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.requestFullscreen().catch(() => undefined);
  }, []);

  const startOver = useCallback(() => {
    const el = mediaRef.current;
    if (el) el.currentTime = 0;
    setResumedFrom(null);
    onStartOver();
  }, [onStartOver]);

  /** Any other refusal is no block: a pause or an emptied element ends a start too, and a failure has its own event. */
  function play(el: HTMLMediaElement) {
    el.play().catch((err: unknown) => {
      if (openingRef.current) return;
      if (err instanceof DOMException && err.name === "NotAllowedError") setIsBlocked(true);
    });
  }

  function togglePlay() {
    const el = mediaRef.current;
    if (!el) return;
    if (openingRef.current) {
      openingRef.current.play = !openingRef.current.play;
      return;
    }
    if (el.paused || el.ended) {
      play(el);
    } else {
      el.pause();
    }
  }

  function seek(time: number) {
    const el = mediaRef.current;
    if (!el) return;
    const next = clampSeek(time, el.duration);
    if (next !== null) el.currentTime = next;
  }

  function skip(seconds: number) {
    const el = mediaRef.current;
    if (!el) return;
    const next = clampSeek(el.currentTime + seconds, el.duration);
    if (next !== null) el.currentTime = next;
  }

  useDocumentedShortcuts([
    { id: "media.playpause", keys: "space", description: "Play / pause", scope: "Editing" },
    {
      id: "media.back",
      keys: "left",
      description: `Back ${ARROW_SKIP_SECONDS}s`,
      scope: "Editing",
    },
    {
      id: "media.forward",
      keys: "right",
      description: `Forward ${ARROW_SKIP_SECONDS}s`,
      scope: "Editing",
    },
    {
      id: "media.back.coarse",
      keys: "shift+left",
      description: `Back ${COARSE_SKIP_SECONDS}s`,
      scope: "Editing",
    },
    {
      id: "media.forward.coarse",
      keys: "shift+right",
      description: `Forward ${COARSE_SKIP_SECONDS}s`,
      scope: "Editing",
    },
    { id: "media.mute", keys: "m", description: "Mute / unmute", scope: "Editing" },
    { id: "media.volume.up", keys: "up", description: "Volume up", scope: "Editing" },
    { id: "media.volume.down", keys: "down", description: "Volume down", scope: "Editing" },
    { id: "media.fullscreen", keys: "f", description: "Fullscreen (video)", scope: "Editing" },
  ]);

  useTopWindowKeydown((e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      skip(e.shiftKey ? -COARSE_SKIP_SECONDS : -ARROW_SKIP_SECONDS);
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      skip(e.shiftKey ? COARSE_SKIP_SECONDS : ARROW_SKIP_SECONDS);
      return;
    }
    if (e.shiftKey) return;
    const k = e.key.toLowerCase();
    if (e.key === " ") {
      e.preventDefault();
      togglePlay();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      nudgeVolume(VOLUME_STEP);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      nudgeVolume(-VOLUME_STEP);
    } else if (k === "m") {
      e.preventDefault();
      toggleMute();
    } else if (k === "f") {
      e.preventDefault();
      toggleFullscreen();
    }
  });

  function changeRate(rate: number) {
    const el = mediaRef.current;
    if (!el) return;
    el.defaultPlaybackRate = rate;
    el.playbackRate = rate;
    setPlaybackRate(rate);
    onRateChange(rate);
  }

  function setPlayerVolume(nextVolume: number, nextMuted: boolean) {
    setVolume(nextVolume);
    setMuted(nextMuted);
    onVolumeChange(nextVolume, nextMuted);
  }

  function nudgeVolume(delta: number) {
    const next = Math.min(1, Math.max(0, volume + delta));
    setPlayerVolume(next, next > 0 ? false : muted);
  }

  function changeVolume(next: number) {
    setPlayerVolume(next, next > 0 ? false : muted);
  }

  function toggleMute() {
    setPlayerVolume(volume, !muted);
  }

  function triggerDownload() {
    const url = system.fs.downloadUrl(root, path);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName(path, "media");
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /** The message about it takes the place of the film or the name, and in a narrow window the height it needs. */
  const message = errorMsg ?? (isBlocked ? BLOCKED : null);
  const isFailed = message !== null;
  const shownNote = isFailed ? null : soundNote;

  return (
    <div className={cn("flex min-w-0 flex-col", hasQueue ? "@lg:flex-1" : "min-h-0 flex-1")}>
      <div
        ref={stageRef}
        className={cn(
          "bg-surface-dim relative flex min-h-0 flex-1 flex-col items-center justify-center",
          hasQueue && isFailed && "@max-lg:py-2",
          hasQueue && !isFailed && kind === "video" && "@max-lg:max-h-[50cqh]",
          hasQueue && !isFailed && kind === "audio" && "@max-lg:py-6",
          hasQueue && !isFailed && kind === "audio" && resumedFrom !== null && "@max-lg:pt-12",
        )}
      >
        {kind === "video" ? (
          <video
            ref={setMediaRef}
            src={isFilmFirst ? undefined : src}
            preload="metadata"
            className={cn(
              "max-h-full max-w-full object-contain",
              hasQueue && "@max-lg:aspect-[auto_16/9] @max-lg:min-h-0 @max-lg:w-full @max-lg:[:fullscreen_&]:w-auto",
              hasQueue && isFailed && "@max-lg:hidden",
            )}
          />
        ) : (
          <>
            <audio ref={setMediaRef} src={src} preload="metadata" hidden />
            <div
              className={cn(
                "text-on-surface-variant flex flex-col items-center gap-2 px-6 text-center",
                hasQueue && isFailed && "@max-lg:hidden",
              )}
            >
              <Music size={48} strokeWidth={1} />
              <span className="font-ui text-on-surface text-control max-w-[280px] truncate">
                {fileName(path, "audio")}
              </span>
            </div>
          </>
        )}

        <div className="pointer-events-none absolute inset-x-2 top-2 flex flex-col items-center gap-1 *:pointer-events-auto">
          {resumedFrom !== null && (
            <div className="rounded-control border-outline-variant bg-surface-container-low flex items-center gap-2 border px-2 py-1">
              <span className="font-ui text-on-surface-variant text-label">Resumed at {formatTime(resumedFrom)}</span>
              <button
                type="button"
                onClick={startOver}
                className="font-ui text-primary focus-visible:ring-primary text-label flex items-center gap-1 underline outline-none focus-visible:ring-2 focus-visible:ring-inset"
              >
                <RotateCcw size={11} />
                Start over
              </button>
            </div>
          )}
          {kind === "video" && (
            <div
              className={cn(
                "flex items-center gap-1",
                shownNote &&
                  "rounded-control border-outline-variant bg-surface-container-low border py-0.5 pr-0.5 pl-2",
              )}
            >
              {/* It is here before it has a word to say: a screen reader reads what comes into a status, not a new one. */}
              <span role="status" className="font-ui text-on-surface-variant text-label">
                {shownNote}
              </span>
              {shownNote && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 shrink-0 justify-center p-0"
                  aria-label="Close"
                  onClick={() => setSoundNote(null)}
                >
                  <X size={12} />
                </Button>
              )}
            </div>
          )}
        </div>

        {message && (
          <div
            className={cn(
              "bg-surface-dim/95 absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center",
              hasQueue && "@max-lg:static",
            )}
          >
            <AlertTriangle size={32} className="text-error" strokeWidth={1.5} />
            <span className="font-ui text-error text-control">{message}</span>
            {errorHint && <span className="font-ui text-on-surface-variant text-label max-w-[380px]">{errorHint}</span>}
            <Button variant="default" size="sm" className="flex items-center gap-1" onClick={triggerDownload}>
              <Download size={12} />
              Download instead
            </Button>
          </div>
        )}
      </div>

      <TransportBar
        buffered={buffered}
        playbackRate={playbackRate}
        onRateChange={changeRate}
        onSkip={skip}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        muted={muted}
        canPrev={canPrev}
        canNext={canNext}
        disabled={false}
        onTogglePlay={togglePlay}
        onSeek={seek}
        onVolumeChange={changeVolume}
        onToggleMute={toggleMute}
        onPrev={onPrev}
        onNext={onNext}
        repeat={repeat}
        onCycleRepeat={onCycleRepeat}
        shuffle={shuffle}
        onToggleShuffle={onToggleShuffle}
        onFullscreen={kind === "video" ? toggleFullscreen : null}
        subtitlesOn={subtitlesOn}
        onToggleSubtitles={toggleSubtitles}
      />
    </div>
  );
}

function silentFilmNote(sound: string | null): string {
  return sound
    ? `This film's sound is ${sound}, which this browser can't play.`
    : "This browser can't play this film's sound.";
}

/** What was played, without the parts that were jumped over. A second that was played twice counts once. */
function secondsPlayed({ played }: HTMLMediaElement): number {
  let seconds = 0;
  for (let i = 0; i < played.length; i += 1) seconds += played.end(i) - played.start(i);
  return seconds;
}
