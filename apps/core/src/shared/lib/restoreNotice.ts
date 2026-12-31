import { api } from "../../lib/axios";
import { notify } from "../store/notificationStore";

interface Claimed {
  notice: { title: string; body: string } | null;
  /** Something else waits to be told. */
  more?: true;
}

/** At a sign-in: tell what the machine's last start did about a restore. The server hands each word to one desktop, once. */
export async function tellAboutRestore(): Promise<void> {
  try {
    let claimed: Claimed;
    do {
      ({ data: claimed } = await api.post<Claimed>("/backup/notice/claim"));
      if (claimed.notice) notify({ ...claimed.notice, level: "warning" });
    } while (claimed.more);
  } catch {
    // The Logs app has it too.
  }
}
