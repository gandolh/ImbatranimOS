import type { SystemHttp } from "@imbatranim/ui";

export type CpuStats = {
  percent: number;
  cores: number;
  perCore: number[];
};

export type LoadAverage = { one: number; five: number; fifteen: number };

export type SwapStats = {
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  percent: number;
};

export type NetStats = {
  rxBytes: number;
  txBytes: number;
  rxPerSec: number;
  txPerSec: number;
};

export type MemoryStats = {
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  percent: number;
};

export type DiskStats = {
  path: string;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  percent: number;
};

export type SystemStats = {
  cpu: CpuStats;
  memory: MemoryStats;
  disk: DiskStats;
  swap: SwapStats;
  loadAvg: LoadAverage;
  net: NetStats;
  uptimeSeconds: number;
};

export type ProcessInfo = {
  pid: number;
  uid: number;
  name: string;
  cpuPercent: number | null;
  memPercent: number;
  memBytes: number;
};

export type AboutInfo = {
  hostname: string;
  kernel: string;
  platform: string;
  arch: string;
  uptimeSeconds: number;
  imageVersion: string;
  serverPid: number;
};

export type KillResult = {
  pid: number;
  signaled: boolean;
};

export async function fetchStats(http: SystemHttp): Promise<SystemStats> {
  const res = await http.get<SystemStats>("/system/stats");
  return res.data;
}

export async function fetchProcesses(http: SystemHttp): Promise<ProcessInfo[]> {
  const res = await http.get<ProcessInfo[]>("/system/processes");
  return res.data;
}

export async function fetchAbout(http: SystemHttp): Promise<AboutInfo> {
  const res = await http.get<AboutInfo>("/system/about");
  return res.data;
}

export async function killProcess(http: SystemHttp, pid: number, signal?: string): Promise<KillResult> {
  const res = await http.post<KillResult>(`/system/processes/${pid}/kill`, signal ? { signal } : {});
  return res.data;
}
