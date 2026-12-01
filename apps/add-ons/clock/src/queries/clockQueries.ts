import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, useSystem } from "@imbatranim/ui";
import {
  createAlarm,
  createWorldClock,
  deleteAlarm,
  deleteWorldClock,
  fetchAlarms,
  fetchWorldClocks,
  patchAlarm,
} from "../api/clockApi";
import type { Alarm, AlarmPatch, WorldClock } from "../types";

export const WORLD_CLOCKS_KEY = ["clock", "world-clocks"] as const;
export const ALARMS_KEY = ["clock", "alarms"] as const;

export function peekAlarms(): Alarm[] {
  return queryClient.getQueryData<Alarm[]>(ALARMS_KEY) ?? [];
}

export function invalidateAlarms(): void {
  void queryClient.invalidateQueries({ queryKey: ALARMS_KEY });
}

export function applyAlarmPatchLocally(id: number, patch: AlarmPatch): void {
  queryClient.setQueryData<Alarm[]>(ALARMS_KEY, (old) => old?.map((a) => (a.id === id ? { ...a, ...patch } : a)));
}

export function useWorldClocksQuery() {
  const system = useSystem();
  return useQuery({ queryKey: WORLD_CLOCKS_KEY, queryFn: () => fetchWorldClocks(system.http) });
}

export function useCreateWorldClockMutation() {
  const system = useSystem();
  return useMutation({
    mutationFn: ({ label, timeZone }: { label: string; timeZone: string }) =>
      createWorldClock(system.http, label, timeZone),
    onSettled: () => queryClient.invalidateQueries({ queryKey: WORLD_CLOCKS_KEY }),
  });
}

export function useDeleteWorldClockMutation() {
  const system = useSystem();
  return useMutation({
    mutationFn: (id: number) => deleteWorldClock(system.http, id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: WORLD_CLOCKS_KEY });
      const previous = queryClient.getQueryData<WorldClock[]>(WORLD_CLOCKS_KEY);
      queryClient.setQueryData<WorldClock[]>(WORLD_CLOCKS_KEY, (old) => old?.filter((w) => w.id !== id));
      return { previous };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(WORLD_CLOCKS_KEY, ctx.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: WORLD_CLOCKS_KEY }),
  });
}

export function useAlarmsQuery(options?: { refetchIntervalMs?: number }) {
  const system = useSystem();
  return useQuery({
    queryKey: ALARMS_KEY,
    queryFn: () => fetchAlarms(system.http),
    refetchInterval: options?.refetchIntervalMs,
    refetchIntervalInBackground: options?.refetchIntervalMs !== undefined,
  });
}

export function useCreateAlarmMutation() {
  const system = useSystem();
  return useMutation({
    mutationFn: ({ label, time, days }: { label: string; time: string; days: string }) =>
      createAlarm(system.http, label, time, days),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ALARMS_KEY }),
  });
}

export function usePatchAlarmMutation() {
  const system = useSystem();
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: AlarmPatch }) => patchAlarm(system.http, id, patch),
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: ALARMS_KEY });
      const previous = queryClient.getQueryData<Alarm[]>(ALARMS_KEY);
      queryClient.setQueryData<Alarm[]>(ALARMS_KEY, (old) => old?.map((a) => (a.id === id ? { ...a, ...patch } : a)));
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(ALARMS_KEY, ctx.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ALARMS_KEY }),
  });
}

export function useDeleteAlarmMutation() {
  const system = useSystem();
  return useMutation({
    mutationFn: (id: number) => deleteAlarm(system.http, id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ALARMS_KEY });
      const previous = queryClient.getQueryData<Alarm[]>(ALARMS_KEY);
      queryClient.setQueryData<Alarm[]>(ALARMS_KEY, (old) => old?.filter((a) => a.id !== id));
      return { previous };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(ALARMS_KEY, ctx.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ALARMS_KEY }),
  });
}
