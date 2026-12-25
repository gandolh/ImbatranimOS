import type { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { desktopSessionId } from "@imbatranim/ui";
import {
  ICON_SET_IDS,
  ICON_THEMES,
  hasIconTheme,
  useAppearanceStore,
  type IconSetId,
} from "../../shared/store/appearanceStore";
import { api } from "../../lib/axios";
import { isShellSuspended } from "../auth/store/authStore";

type IconThemeId = Exclude<IconSetId, "imbatranimos">;

/** The backend's job, as far as a theme's download reads it. */
type Job = { id: number; state: "running" | "done" | "failed"; log: string; error: string | null };

type IconDownload = {
  /** The theme that is on its way, one at a time. */
  downloading: IconThemeId | null;
  /** The last line of its job's log. */
  progress: string | null;
  /** Why the last download failed, until the next choice or until Settings, having shown it, closes. */
  failure: string | null;
};

const POLL_MS = 1000;
const NO_REPLY = "No reply from the server. Try again.";

/** The running download belongs to the tab, not to Settings, so that it is applied with Settings closed too. */
export const useIconDownload = create<IconDownload>(() => ({ downloading: null, progress: null, failure: null }));

export const iconThemesQuery = {
  queryKey: ["linux-apps", "icon-themes"],
  queryFn: async () => (await api.get<{ id: string }[]>("/linux-apps/icon-themes")).data,
};

/** The Linux apps job, which Linux apps and Updates read by the same key. */
export const linuxAppsJobQuery = {
  queryKey: ["linux-apps", "job"],
  queryFn: async () => (await api.get<{ job: Job | null }>("/linux-apps/job")).data.job,
};

/** The themes Settings offers that the backend's list of installed themes holds. */
export function installedThemes(list: unknown): IconThemeId[] {
  return Array.isArray(list)
    ? ICON_SET_IDS.filter(
        (id): id is IconThemeId => id !== "imbatranimos" && hasIconTheme(id, list as { id: string }[]),
      )
    : [];
}

function errorMessage(err: unknown): string {
  const data = (err as { response?: { data?: { message?: unknown } } }).response?.data;
  return typeof data?.message === "string" ? data.message : NO_REPLY;
}

function logLines(job: Job): string[] {
  return job.log
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

/** Why a download failed: nix's last `error:` line, or how its command ended. */
function failureReason(job: Job | null): string {
  if (!job) return NO_REPLY;
  const errors = logLines(job)
    .filter((line) => line.startsWith("error:"))
    .map((line) => line.slice("error:".length).trim())
    .filter((line) => line !== "");
  return errors.at(-1) ?? job.error ?? "The download stopped.";
}

function notDownloaded(id: IconThemeId, reason: string): string {
  return `${ICON_THEMES[id].name} was not downloaded: ${reason}`;
}

/**
 * Downloads a theme from the pinned package list, through the job that installs a Linux app, and chooses it when it
 * is here. A download that fails leaves the choice as it was and says why in `failure`.
 */
export async function downloadIconTheme(id: IconThemeId, qc: QueryClient): Promise<void> {
  let started: Job;
  try {
    const { data } = await api.post<Job>("/linux-apps/install", {
      attr: ICON_THEMES[id].attr,
      session: desktopSessionId(),
    });
    started = data;
  } catch (err) {
    useIconDownload.setState({ failure: notDownloaded(id, errorMessage(err)) });
    return;
  }
  qc.setQueryData(linuxAppsJobQuery.queryKey, started);
  useIconDownload.setState({ downloading: id, progress: null });

  const { ended, themes } = await jobEnd(started, qc);
  void qc.invalidateQueries({ queryKey: ["linux-apps", "installed"] });
  void qc.invalidateQueries({ queryKey: ["linux-apps", "store"] });
  const arrived = installedThemes(themes).includes(id);
  useIconDownload.setState({
    downloading: null,
    progress: null,
    ...(arrived ? {} : { failure: notDownloaded(id, failureReason(ended)) }),
  });
  if (arrived) useAppearanceStore.getState().setIcons(id);
}

/**
 * Waits for the job's end, and reads the installed themes after it. `ended` is null when the backend no longer knows
 * the job. A request that gets no answer is sent again at the next look, so a lost connection isn't a failed download.
 */
async function jobEnd(started: Job, qc: QueryClient): Promise<{ ended: Job | null; themes: unknown }> {
  let job: Job | null | undefined = started;
  for (;;) {
    if (job !== undefined) {
      const ours: Job | null = job?.id === started.id ? job : null;
      if (ours?.state === "running") {
        useIconDownload.setState({ progress: logLines(ours).at(-1) ?? null });
      } else {
        // A list that was asked for before the job's end may not hold the theme yet.
        await qc.cancelQueries({ queryKey: iconThemesQuery.queryKey });
        const themes = await qc.fetchQuery({ ...iconThemesQuery, staleTime: 0 }).catch(() => undefined);
        if (themes !== undefined) return { ended: ours, themes };
      }
    }
    do await new Promise((next) => setTimeout(next, POLL_MS));
    while (isShellSuspended());
    job = await qc.fetchQuery({ ...linuxAppsJobQuery, staleTime: 0 }).catch(() => undefined);
  }
}
