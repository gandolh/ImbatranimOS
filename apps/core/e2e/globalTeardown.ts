import { readFileSync, rmSync } from "node:fs";
import { request, type FullConfig } from "@playwright/test";
import { LOOK_FILE, STATE_FILE } from "../playwright.config";
import { APPEARANCE_KEY } from "./desktop";

export default async function globalTeardown(config: FullConfig) {
  try {
    const saved = JSON.parse(readFileSync(LOOK_FILE, "utf8")) as { value: string | null };
    const baseURL = config.projects[0]?.use.baseURL ?? "http://localhost:5173";
    const api = await request.newContext({ baseURL, storageState: STATE_FILE });
    if (saved.value === null) await api.delete(`/api/prefs/${encodeURIComponent(APPEARANCE_KEY)}`);
    else await api.put("/api/prefs", { data: { entries: [{ key: APPEARANCE_KEY, value: saved.value }] } });
    await api.dispose();
  } finally {
    // The session and the kept look go with a folder that this run made; its results stay, for a look at a failure.
    if (process.env.OS_E2E_DIR_MADE) for (const file of [STATE_FILE, LOOK_FILE]) rmSync(file, { force: true });
  }
}
