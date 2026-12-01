import type { SystemHttp } from "@imbatranim/ui";
import { fetchJob, startExtractJob } from "../api/archiveApi";
import type { ExtractResult } from "../types";

export const POLL_MS = 400;

export type ExtractRequest = {
  root: string;
  path: string;
  dest?: string;
  entries?: string[];
};

export async function runExtractJob(
  http: SystemHttp,
  req: ExtractRequest,
  onProgress: (percent: number) => void,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<ExtractResult> {
  const { id } = await startExtractJob(http, req.root, req.path, req.dest, req.entries);
  for (;;) {
    await wait(POLL_MS);
    const job = await fetchJob(http, id);
    onProgress(job.percent);
    if (job.state === "running") continue;
    if (job.state === "failed" || !job.result) throw new Error(job.error ?? "Extraction failed");
    return job.result;
  }
}
