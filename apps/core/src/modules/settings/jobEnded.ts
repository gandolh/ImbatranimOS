import { useEffect, useRef } from "react";

type LinuxAppsJob = { id: number; state: "running" | "done" | "failed" };

/**
 * Calls `onEnded` once for each Linux apps job that ended while the pane is open, so that the pane reads again what
 * the job may have changed. A job counts when it was seen running, and also when its number is not the last one seen:
 * a job can end before anyone saw it run, and another tab can start one. What the first answer holds doesn't count,
 * because the pane reads its lists at that same moment.
 */
export function useJobEnded<T extends LinuxAppsJob>(job: T | null | undefined, onEnded: (job: T) => void): void {
  const seen = useRef<{ id: number | null; running: boolean } | null>(null);
  useEffect(() => {
    if (job === undefined) return;
    const last = seen.current;
    seen.current = { id: job?.id ?? null, running: job?.state === "running" };
    if (job === null || job.state === "running" || last === null) return;
    if (last.running || last.id !== job.id) onEnded(job);
  }, [job, onEnded]);
}
