import { queryClient } from "../../lib/queryClient";
import { isShellSuspended } from "../../modules/auth/store/authStore";
import { loadMarketplace, type MarketplaceListing } from "./marketplace";

const LOOK_MS = 2000;

let following = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let asked = 0;

/**
 * The list of apps, for whoever shows it. Every reading goes through here, so whoever asked, the list says whether the
 * tab looks again. `always`: the server may be on this machine, which a browser without a network calls offline.
 */
export const marketplaceQuery = {
  queryKey: ["marketplace"],
  queryFn: readList,
  retry: false,
  networkMode: "always" as const,
};

function hasRunningJob(listing: MarketplaceListing): boolean {
  return listing.apps.some((a) => a.job && a.job.state !== "failed");
}

/** Only the request that was made last decides: one from before an install was pressed doesn't know of it. */
async function readList(): Promise<MarketplaceListing> {
  const turn = ++asked;
  let again = true;
  try {
    const listing = await loadMarketplace();
    again = hasRunningJob(listing);
    return listing;
  } finally {
    if (turn === asked) lookLater(again);
  }
}

function lookLater(again: boolean): void {
  clearTimeout(timer);
  if (again && following) timer = setTimeout(look, LOOK_MS);
}

function look(): void {
  if (isShellSuspended()) lookLater(true);
  else queryClient.fetchQuery({ ...marketplaceQuery, staleTime: 0 }).catch(() => undefined);
}

/** Reads the list now, with a request of its own: one that is on its way may be from before what just happened. */
export async function readApps(): Promise<MarketplaceListing> {
  await queryClient.cancelQueries({ queryKey: marketplaceQuery.queryKey });
  return queryClient.fetchQuery({ ...marketplaceQuery, staleTime: 0 });
}

/**
 * Keeps Start and the desktop in step with the server's apps until the returned function is called. While an install
 * waits or runs, and after a list that couldn't be read, the tab asks for the list every two seconds, whatever windows
 * are open. A tab that is shown asks once, which is how it learns what another tab installed or uninstalled. Nothing is
 * asked under the cover screen; what is due then comes after it.
 */
export function followInstalls(): () => void {
  following = true;
  const onVisibility = () => {
    if (document.visibilityState === "visible") look();
  };
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    following = false;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
