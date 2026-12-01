import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSystem } from "@imbatranim/ui";
import { fetchAbout, fetchProcesses, fetchStats, killProcess } from "../api/systemApi";

const POLL_MS = 1500;

export const systemStatsKey = ["system-monitor", "stats"] as const;
export const systemProcessesKey = ["system-monitor", "processes"] as const;
export const systemAboutKey = ["system-monitor", "about"] as const;

export function useSystemStats(enabled = true) {
  const system = useSystem();
  return useQuery({
    queryKey: systemStatsKey,
    queryFn: () => fetchStats(system.http),
    refetchInterval: enabled ? POLL_MS : false,
    enabled,
  });
}

export function useSystemProcesses(enabled = true) {
  const system = useSystem();
  return useQuery({
    queryKey: systemProcessesKey,
    queryFn: () => fetchProcesses(system.http),
    refetchInterval: enabled ? POLL_MS : false,
    enabled,
  });
}

export function useSystemAbout() {
  const system = useSystem();
  return useQuery({
    queryKey: systemAboutKey,
    queryFn: () => fetchAbout(system.http),
    staleTime: Infinity,
  });
}

export function useKillProcessMutation() {
  const system = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ pid, signal }: { pid: number; signal?: string }) => killProcess(system.http, pid, signal),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: systemProcessesKey });
    },
  });
}
