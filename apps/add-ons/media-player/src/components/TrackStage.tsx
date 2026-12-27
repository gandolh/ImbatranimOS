import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Download, Music, RotateCcw } from "lucide-react";
import {
  Button,
  fileName,
  useDocumentedShortcuts,
  useSystem,
  useSystemSound,
  useTopWindowKeydown,
} from "@imbatranim/ui";
import type { MediaKind } from "../api/listDir";
import { mediaErrorReport } from "../lib/mediaError";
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
import { shouldResume } from "../lib/resume";
import type { RepeatMode } from "../lib/queueOrder";
import { formatTime } from "../lib/formatTime";

type TrackStageProps = {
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
  const [buffered, setBuffered] = useState<[number, number][]>([]);
  const [playbackRate, setPlaybackRate] = useState(initialRate);
  const [subtitlesOn, setSubtitlesOn] = useState<boolean | null>(null);
  const [resumedFrom, setResumedFrom] = useState<number | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const textTrackRef = useRef<TextTrack | null>(null);
  const liveRef = useRef({ resumeAt, startAt, onSecond, onProgress, repeat });
  useEffect(() => {
    liveRef.current = { resumeAt, startAt, onSecond, onProgress, repeat };
  });

  useEffect(() => {
    const found = mediaRef.current;
    if (!found) return;
    const el = found;

    function handleLoadedMetadata() {
      setDuration(el.duration || 0);
      const { resumeAt: target, startAt: from } = liveRef.current;
      if (from !== null) {
        const seekTo = clampSeek(from, el.duration);
        if (seekTo !== null) el.currentTime = seekTo;
        return;
      }
      if (target !== null && shouldResume(target, el.duration)) {
        const seekTo = clampSeek(target, el.duration);
        if (seekTo !== null) {
          el.currentTime = seekTo;
          setResumedFrom(seekTo);
        }
      }
    }
    let lastReported = 0;
    let lastSecond = 0;
    function handleTimeUpdate() {
      setCurrentTime(el.currentTime);
      const second = Math.floor(el.currentTime);
      if (second !== lastSecond) liveRef.current.onSecond(second);
      lastSecond = second;
      if (Math.abs(el.currentTime - lastReported) < 5) return;
      lastReported = el.currentTime;
      liveRef.current.onProgress(el.currentTime, el.duration);
    }
    function handlePlay() {
      setIsPlaying(true);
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
      setIsPlaying(false);
      const report = mediaErrorReport(el.error, path, fileName(path, "this file"));
      setErrorMsg(report.message);
      setErrorHint(report.hint);
      system.notify({
        title: "Cannot play this file",
        body: report.hint ? `${report.message} ${report.hint}` : report.message,
        level: "error",
      });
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

    el.playbackRate = initialRate;
    if (autoPlay) {
      el.play().catch(() => {
        setErrorMsg("Playback was blocked by the browser. Press play to start.");
      });
    }

    return () => {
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

  function togglePlay() {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused || el.ended) {
      el.play().catch(() => {
        setErrorMsg("Playback was blocked by the browser. Press play to start.");
      });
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

  const src = system.fs.downloadUrl(root, path);

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div ref={stageRef} className="bg-surface-dim relative flex min-h-0 flex-1 flex-col items-center justify-center">
        {kind === "video" ? (
          <video ref={setMediaRef} src={src} preload="metadata" className="max-h-full max-w-full object-contain" />
        ) : (
          <>
            <audio ref={setMediaRef} src={src} preload="metadata" hidden />
            <div className="text-on-surface-variant flex flex-col items-center gap-2 px-6 text-center">
              <Music size={48} strokeWidth={1} />
              <span className="font-ui text-on-surface text-control max-w-[280px] truncate">
                {fileName(path, "audio")}
              </span>
            </div>
          </>
        )}

        {resumedFrom !== null && (
          <div className="rounded-control border-outline-variant bg-surface-container-low absolute top-2 left-1/2 flex -translate-x-1/2 items-center gap-2 border px-2 py-1">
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

        {errorMsg && (
          <div className="bg-surface-dim/95 absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertTriangle size={32} className="text-error" strokeWidth={1.5} />
            <span className="font-ui text-error text-control">{errorMsg}</span>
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
