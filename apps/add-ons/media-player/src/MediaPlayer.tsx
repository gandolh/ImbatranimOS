import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PlayCircle } from "lucide-react";
import { Button, keepWindowState, readWindowState, useFileDialog, useOpenIntent, useSystem } from "@imbatranim/ui";
import { listFolder, MEDIA_EXTENSIONS, mediaKind } from "./api/listDir";
import { TrackStage } from "./components/TrackStage";
import { Playlist } from "./components/Playlist";
import { advance, canAdvance, nextRepeatMode, shuffledOrder } from "./lib/queueOrder";
import { findSubtitle } from "./lib/subtitles";
import { playStateFrom } from "./lib/playState";
import { resumeKey } from "./lib/resume";
import { useMediaPrefs } from "./store/mediaPrefsStore";
import { useTrackDurations } from "./hooks/useTrackDurations";

export function MediaPlayer({ windowId: _windowId }: { windowId: string }) {
  const system = useSystem();

  const opened = useOpenIntent();
  /** The track the window had before a reload. */
  const [kept] = useState(() => playStateFrom(readWindowState(system.window)));
  const source = opened ?? kept;

  const { openFile } = useFileDialog();
  const pickFile = () => void openFile({ extensions: MEDIA_EXTENSIONS });

  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const { prefs, update, rememberProgress, clearProgress } = useMediaPrefs();

  const folderQuery = useQuery({
    queryKey: ["media-player", "folder", source?.root, source?.path],
    queryFn: async () => {
      if (!source) throw new Error("there is no folder to list");
      if (source === kept) await system.fs.reopenRecent(source.root, source.path);
      return listFolder(system.http, source.root, source.path);
    },
    enabled: !!source,
  });
  const tracks = useMemo(() => folderQuery.data?.tracks ?? [], [folderQuery.data]);
  const siblings = useMemo(() => folderQuery.data?.siblings ?? [], [folderQuery.data]);

  const activePath = selectedPath ?? source?.path ?? null;
  const autoPlay = selectedPath !== null;
  /** The second a track comes back at after a reload, paused; null for one opened now. */
  const startAt = kept !== null && source === kept && selectedPath === null ? kept.second : null;

  const keepSecond = useCallback(
    (second: number) => {
      if (source && activePath) keepWindowState(system.window, { root: source.root, path: activePath, second });
    },
    [system, source, activePath],
  );
  useEffect(() => keepSecond(startAt ?? 0), [keepSecond, startAt]);

  const [shuffleSeed, setShuffleSeed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const paths = useMemo(() => tracks.map((t) => t.path), [tracks]);
  const order = useMemo(
    () => (prefs.shuffle ? shuffledOrder(paths, shuffleSeed) : paths),
    [paths, prefs.shuffle, shuffleSeed],
  );

  const canPrev = canAdvance(order, activePath, -1, prefs.repeat);
  const canNext = canAdvance(order, activePath, 1, prefs.repeat);

  const queueRef = useRef<{
    order: string[];
    activePath: string | null;
    repeat: typeof prefs.repeat;
  }>({ order: [], activePath: null, repeat: "off" });
  useEffect(() => {
    queueRef.current = { order, activePath, repeat: prefs.repeat };
  });

  const selectTrack = useCallback((path: string) => {
    setSelectedPath(path);
  }, []);

  const step = useCallback(
    (direction: 1 | -1, reason: "ended" | "manual") => {
      const queue = queueRef.current;
      const next = advance(queue.order, queue.activePath, direction, queue.repeat, reason);
      if (next === null) return;
      if (next === queue.activePath) return;
      selectTrack(next);
    },
    [selectTrack],
  );

  const onPrev = useCallback(() => step(-1, "manual"), [step]);
  const onNext = useCallback(() => step(1, "manual"), [step]);
  const onEnded = useCallback(() => step(1, "ended"), [step]);

  const handleVolumeChange = useCallback((volume: number, muted: boolean) => update({ volume, muted }), [update]);
  const handleRateChange = useCallback((rate: number) => update({ rate }), [update]);

  const toggleShuffle = useCallback(() => {
    setShuffleSeed(Math.floor(Math.random() * 2 ** 31));
    update({ shuffle: !prefs.shuffle });
  }, [prefs.shuffle, update]);

  const cycleRepeat = useCallback(() => update({ repeat: nextRepeatMode(prefs.repeat) }), [prefs.repeat, update]);

  const handleProgress = useCallback(
    (position: number, duration: number) => {
      if (!source || !activePath) return;
      rememberProgress(source.root, activePath, position, duration);
    },
    [activePath, rememberProgress, source],
  );

  const handleStartOver = useCallback(() => {
    if (!source || !activePath) return;
    clearProgress(source.root, activePath);
  }, [activePath, clearProgress, source]);

  const showQueue = tracks.length > 1;
  const durations = useTrackDurations(source?.root ?? "", tracks, showQueue);

  if (!source) {
    return (
      <div className="bg-surface-container-lowest text-on-surface-variant flex h-full flex-col items-center justify-center gap-2 text-center">
        <PlayCircle size={40} strokeWidth={1} />
        <span className="font-ui text-control">Nothing open</span>
        <Button size="sm" variant="primary" onClick={pickFile}>
          Open media
        </Button>
      </div>
    );
  }

  const kind = activePath ? mediaKind(activePath) : null;
  const subtitlePath = activePath && kind === "video" ? findSubtitle(siblings, activePath) : null;
  const storedPosition = activePath ? prefs.resume[resumeKey(source.root, activePath)] : undefined;
  const resumeAt = storedPosition ?? null;

  return (
    <div className="bg-surface-container-lowest [container-type:size] flex h-full flex-col">
      {/* One queue for both layouts, moved by CSS: its scroll and its focus survive a turn of the phone. */}
      <div className="flex min-h-0 flex-1 flex-col @lg:flex-row">
        {kind && activePath ? (
          <TrackStage
            key={activePath}
            hasQueue={showQueue}
            root={source.root}
            path={activePath}
            kind={kind}
            initialVolume={prefs.volume}
            initialMuted={prefs.muted}
            initialRate={prefs.rate}
            autoPlay={autoPlay}
            canPrev={canPrev}
            canNext={canNext}
            onPrev={onPrev}
            onNext={onNext}
            onEnded={onEnded}
            onVolumeChange={handleVolumeChange}
            onRateChange={handleRateChange}
            repeat={prefs.repeat}
            onCycleRepeat={cycleRepeat}
            shuffle={prefs.shuffle}
            onToggleShuffle={toggleShuffle}
            subtitlePath={subtitlePath}
            resumeAt={resumeAt}
            startAt={startAt}
            onSecond={keepSecond}
            onProgress={handleProgress}
            onStartOver={handleStartOver}
          />
        ) : (
          <div className="text-on-surface-variant flex flex-1 items-center justify-center">
            <span className="font-ui text-control">Unsupported file type</span>
          </div>
        )}

        {showQueue && (
          <Playlist
            tracks={tracks}
            activePath={activePath}
            durations={durations}
            resume={prefs.resume}
            root={source.root}
            onSelect={selectTrack}
          />
        )}
      </div>
    </div>
  );
}
