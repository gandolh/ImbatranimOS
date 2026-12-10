import { sparklinePoints } from "../lib/history";

export function Sparkline({ history, label }: { history: number[]; label: string }) {
  const W = 200;
  const H = 28;
  const points = sparklinePoints(history, W, H);

  if (!points) {
    return (
      <div className="rounded-control border-outline-variant bg-surface-container-lowest text-on-surface-variant text-label flex h-[28px] items-center justify-center overflow-hidden border font-mono">
        collecting…
      </div>
    );
  }

  const latest = history[history.length - 1];
  const peak = Math.max(...history);

  return (
    <div className="rounded-control border-outline-variant bg-surface-container-lowest relative overflow-hidden border">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block h-[28px] w-full"
        role="img"
        aria-label={`${label} over the last ${history.length} samples: now ${latest.toFixed(0)} percent, peak ${peak.toFixed(0)} percent`}
      >
        <line
          x1="0"
          y1={H / 2}
          x2={W}
          y2={H / 2}
          className="stroke-outline-variant"
          strokeWidth="0.5"
          strokeDasharray="2 3"
          vectorEffect="non-scaling-stroke"
        />
        <polyline
          points={points}
          fill="none"
          className="stroke-primary"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="text-on-surface-variant text-label absolute top-0.5 right-1 font-mono">
        peak {peak.toFixed(0)}%
      </span>
    </div>
  );
}
