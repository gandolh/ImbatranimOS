import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSystem } from "@imbatranim/ui";
import { fetchStats } from "./api/systemApi";
import { systemStatsKey } from "./queries/systemQueries";
import { Sparkline } from "./components/Sparkline";
import { pushSample } from "./lib/history";

const WIDGET_POLL_MS = 5000;

export function StatsWidget() {
  const system = useSystem();
  const statsQuery = useQuery({
    queryKey: systemStatsKey,
    queryFn: () => fetchStats(system.http),
    refetchInterval: WIDGET_POLL_MS,
  });
  const stats = statsQuery.data;
  const updatedAt = statsQuery.dataUpdatedAt;
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);
  const lastRecordedAt = useRef(0);

  useEffect(() => {
    if (!stats || !updatedAt || updatedAt === lastRecordedAt.current) return;
    lastRecordedAt.current = updatedAt;
    setCpuHistory((prev) => pushSample(prev, stats.cpu.percent));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updatedAt]);

  const cpuPercent = stats?.cpu.percent;
  const memPercent = stats?.memory.percent;

  return (
    <div className="flex h-full w-full flex-col gap-1 px-2.5 py-1.5">
      <button
        type="button"
        onClick={() => system.intents.openApp("system-monitor")}
        className="font-ui text-on-surface-variant hover:text-on-surface focus-visible:ring-primary text-micro flex w-full items-baseline justify-between text-left font-semibold tracking-widest uppercase outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <span>CPU</span>
        <span className="text-on-surface text-label font-mono normal-case tabular-nums">
          {cpuPercent !== undefined ? `${Math.round(cpuPercent)}%` : "—"}
        </span>
      </button>
      <Sparkline history={cpuHistory} label="CPU usage history" />
      <div className="font-ui text-on-surface-variant text-micro flex items-baseline justify-between font-semibold tracking-widest uppercase">
        <span>RAM</span>
        <span className="text-on-surface text-label font-mono normal-case tabular-nums">
          {memPercent !== undefined ? `${Math.round(memPercent)}%` : "—"}
        </span>
      </div>
      <div className="rounded-control border-outline-variant bg-surface-container-lowest h-2 overflow-hidden border">
        <div
          className="bg-primary h-full w-full origin-left transition-transform motion-reduce:transition-none"
          style={{ transform: `scaleX(${Math.min(100, Math.max(0, memPercent ?? 0)) / 100})` }}
        />
      </div>
    </div>
  );
}
