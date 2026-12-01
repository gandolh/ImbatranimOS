import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { api } from "../../lib/axios";
import { Button } from "@imbatranim/ui";
import { formatUptime } from "../../lib/formatUptime";

export type AboutInfo = {
  hostname: string;
  kernel: string;
  platform: string;
  arch: string;
  uptimeSeconds: number;
  imageVersion: string;
};

async function fetchAbout(): Promise<AboutInfo> {
  const res = await api.get<AboutInfo>("/system/about");
  return res.data;
}

const READ_FAILED = "Could not read this machine\u2019s details.";

export function AboutMachine({ onVersion }: { onVersion?: (version: string) => void }) {
  const [info, setInfo] = useState<AboutInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const onVersionRef = useRef(onVersion);
  useEffect(() => {
    onVersionRef.current = onVersion;
  }, [onVersion]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchAbout();
        if (cancelled) return;
        setInfo(data);
        setError(null);
        onVersionRef.current?.(data.imageVersion);
      } catch {
        if (cancelled) return;
        setInfo(null);
        setError(READ_FAILED);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const retry = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await fetchAbout();
      setInfo(data);
      onVersionRef.current?.(data.imageVersion);
    } catch {
      setError(READ_FAILED);
    } finally {
      setLoading(false);
    }
  }, []);

  const rows: { label: string; value: string }[] = info
    ? [
        { label: "Hostname", value: info.hostname },
        { label: "Kernel", value: info.kernel },
        { label: "Platform", value: `${info.platform} · ${info.arch}` },
        { label: "Uptime", value: formatUptime(info.uptimeSeconds) },
        { label: "Image version", value: info.imageVersion },
      ]
    : [];

  return (
    <div className="grid gap-2">
      {loading && (
        <div className="rounded-control border-outline-variant bg-surface-container-low text-on-surface-variant text-control flex items-center gap-2 border px-3 py-2.5">
          <Loader2 size={13} className="motion-safe:animate-spin" />
          Reading this machine…
        </div>
      )}

      {error && !loading && (
        <div className="rounded-control border-outline-variant bg-surface-container-low flex items-center justify-between gap-3 border px-3 py-2.5">
          <span className="text-error font-content text-control">{error}</span>
          <Button variant="default" size="sm" className="flex items-center gap-1" onClick={() => void retry()}>
            <RefreshCw size={11} />
            Retry
          </Button>
        </div>
      )}

      {rows.map((item) => (
        <div
          key={item.label}
          className="rounded-control border-outline-variant bg-surface-container-low flex items-center justify-between gap-3 border px-3 py-2.5"
        >
          <span className="text-on-surface-variant text-label font-semibold">{item.label}</span>
          <span className="font-ui text-on-surface text-body truncate font-semibold">{item.value}</span>
        </div>
      ))}
    </div>
  );
}
