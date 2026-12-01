import { Music, Video, ListMusic, History } from "lucide-react";
import { ScrollArea, Tooltip, cn } from "@imbatranim/ui";
import type { Track } from "../api/listDir";
import { formatTime } from "../lib/formatTime";
import { resumeKey } from "../lib/resume";

type PlaylistProps = {
  tracks: Track[];
  activePath: string | null;
  durations: Record<string, number>;
  resume: Record<string, number>;
  root: string;
  onSelect: (path: string) => void;
};

export function Playlist({ tracks, activePath, durations, resume, root, onSelect }: PlaylistProps) {
  return (
    <div className="border-outline-variant bg-surface-container-low flex h-full w-52 shrink-0 flex-col border-l">
      <div className="border-outline-variant flex items-center gap-1.5 border-b px-2 py-1.5">
        <ListMusic size={12} className="text-on-surface-variant shrink-0" />
        <span className="font-ui text-on-surface-variant text-label font-semibold tracking-wide uppercase">
          Queue · {tracks.length}
        </span>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <ul className="flex flex-col px-(--k-list-inset)">
          {tracks.map((track) => {
            const active = track.path === activePath;
            const Icon = track.kind === "video" ? Video : Music;
            return (
              <li key={track.path}>
                <button
                  type="button"
                  onClick={() => onSelect(track.path)}
                  className={cn(
                    "focus-visible:ring-primary font-ui border-outline-variant rounded-item apricot:border-transparent text-label flex w-full cursor-pointer items-center gap-1.5 border-b px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset",
                    active
                      ? "bg-primary-container text-on-primary-container"
                      : "text-on-surface hover:bg-surface-container-high",
                  )}
                >
                  <Icon size={12} className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{track.name}</span>
                  {resume[resumeKey(root, track.path)] !== undefined && (
                    <Tooltip content={`Resumes at ${formatTime(resume[resumeKey(root, track.path)])}`}>
                      <History size={11} className="shrink-0 opacity-70" />
                    </Tooltip>
                  )}
                  {durations[track.path] > 0 && (
                    <span className="text-tiny shrink-0 tabular-nums opacity-70">
                      {formatTime(durations[track.path])}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </ScrollArea>
    </div>
  );
}
