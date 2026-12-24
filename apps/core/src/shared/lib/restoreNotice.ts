import { api } from "../../lib/axios";
import { notify } from "../store/notificationStore";

/** At a sign-in: tell what the machine's last start did about a restore. The server hands it to one desktop, once. */
export async function tellAboutRestore(): Promise<void> {
  try {
    const { data } = await api.post<{ notice: { title: string; body: string } | null }>("/backup/notice/claim");
    if (data.notice) notify({ ...data.notice, level: "warning" });
  } catch {
    // The Logs app has it too.
  }
}
