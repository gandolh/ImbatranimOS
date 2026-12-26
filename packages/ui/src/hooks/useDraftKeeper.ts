import { useEffect, useState } from "react";
import { createDraftKeeper, type DraftKeeper } from "../lib/draftKeeper";
import { useSystem } from "../systemContext";

/** The window's {@link DraftKeeper}. It also writes when the page is hidden, and stops when the window's app goes. */
export function useDraftKeeper(): DraftKeeper {
  const system = useSystem();
  const [keeper] = useState(() => createDraftKeeper(system.drafts));
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") keeper.flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", keeper.flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", keeper.flush);
      keeper.stop();
    };
  }, [keeper]);
  return keeper;
}
