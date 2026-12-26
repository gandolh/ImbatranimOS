import { useCallback, useEffect, useRef, useState } from "react";
import { AxiosError } from "axios";
import { AlertTriangle, Download, Loader2, RotateCcw, Upload } from "lucide-react";
import { api } from "../../lib/axios";
import { Button, Input } from "../../shared/components/ui";
import { formatBytes } from "../../lib/formatBytes";
import { notify } from "../../shared/store/notificationStore";

type BackupInfo = {
  homeBytes: number;
  homeBytesTruncated: boolean;
  databaseBytes: number;
  freeBytes: number;
  excluded: string[];
  suggestedFilename: string;
};

type RestoreEntry = { name: string; directory: boolean; replacesExisting: boolean };

type RestorePreview = {
  id: string;
  manifest: { createdAt: string; imageVersion: string; excluded: string[] };
  entries: RestoreEntry[];
  fileCount: number;
  totalBytes: number;
  neededBytes: number;
  freeBytes: number;
  fits: boolean;
};

type RestoreAnswer = { keptIn?: string };

type RestoreState =
  { state: "running" } | { state: "done"; result: RestoreAnswer } | { state: "failed"; message: string; retry?: true };

/** What a question about a restore gets: its state, an error of the server that isn't thrown, or anything else. */
type FollowAnswer =
  (RestoreState & { statusCode?: undefined }) | { statusCode?: number; state?: undefined } | undefined;

const CONFIRM_WORD = "RESTORE";
const ASK_EVERY_MS = 2000;
/** A deploy starts the server anew in less time. */
const SILENT_FOR_MS = 5 * 60_000;
const SILENT = "The server doesn't answer. Reload this page to see what became of the restore.";

/** Every error of the server has a `statusCode`. Without one, no answer came, or something in between gave its own. */
function isFromServer(err: unknown): err is AxiosError {
  return err instanceof AxiosError && typeof err.response?.data?.statusCode === "number";
}

class RestoreFailed extends Error {
  readonly retry: boolean;

  constructor(message: string, retry = false) {
    super(message);
    this.retry = retry;
  }
}

/**
 * Follow a restore whose request was cut to its end. A restore ends every session on its way, once the backup's
 * database is in, so the server's 401 says that it is done. When a later step fails all the same, the next desktop
 * tells. That 401 isn't an error here: as one it would cover the desktop with the sign-in before the person reads
 * what happened. A proxy with a sign-in of its own answers 401 too, and says nothing about the restore.
 *
 * A server that is silent for {@link SILENT_FOR_MS} ends it. One that says "running" never does: a large home takes
 * its time.
 */
async function followRestore(id: string, attempt: number): Promise<RestoreAnswer> {
  let heardAt = performance.now();
  for (;;) {
    await new Promise((resolve) => window.setTimeout(resolve, ASK_EVERY_MS));
    try {
      const { status, data } = await api.get<FollowAnswer>(`/backup/restore/${id}`, {
        params: { attempt },
        // A question that hangs ends with the silence. One that comes late, after a laptop slept, still gets its time.
        timeout: Math.max(heardAt + SILENT_FOR_MS - performance.now(), ASK_EVERY_MS),
        validateStatus: (code) => code === 401 || (code >= 200 && code < 300),
      });
      if (status === 401 && data?.statusCode === 401) return {};
      if (data?.state === "done") return data.result;
      if (data?.state === "failed") throw new RestoreFailed(data.message, data.retry);
      if (data?.state === "running") heardAt = performance.now();
    } catch (err) {
      if (err instanceof RestoreFailed) throw err;
      if (isFromServer(err)) {
        // It could not undo the restore when it started, and answers nothing else until somebody helps.
        if (err.response?.status === 503) throw err;
        // It was started anew and knows of no restore, or this request never got there. After a start, the notice
        // at the next sign-in has the rest.
        if (err.response?.status === 404) throw new RestoreFailed("The restore failed", mayRetry(err));
        heardAt = performance.now();
      }
    }
    if (performance.now() - heardAt >= SILENT_FOR_MS) throw new RestoreFailed(SILENT);
  }
}

/**
 * Restore the upload `id`. Something in between may cut the one request that takes as long as the restore. The number
 * of the try keeps the end of an earlier one from being read as the end of this one.
 */
async function runRestore(id: string, attempt: number): Promise<RestoreAnswer> {
  try {
    const body = { id, confirm: CONFIRM_WORD };
    return (await api.post<RestoreAnswer>("/backup/restore/apply", body, { params: { attempt } })).data;
  } catch (err) {
    if (isFromServer(err)) throw err;
    return followRestore(id, attempt);
  }
}

/** Whether the server still has the uploaded backup, so that another try needs no upload. */
function mayRetry(err: unknown): boolean {
  if (err instanceof RestoreFailed) return err.retry;
  return isFromServer(err) && (err.response?.data as { retry?: unknown }).retry === true;
}

function errMessage(err: unknown, fallback: string): string {
  if (err instanceof RestoreFailed) return err.message;
  if (err instanceof AxiosError) {
    const m = err.response?.data?.message as string | string[] | undefined;
    return Array.isArray(m) ? m.join(", ") : (m ?? fallback);
  }
  return fallback;
}

/**
 * Settings → Backup.
 *
 * The only backup the product used to offer was a `docker run` in the README —
 * useless to anyone who reaches the OS only through a browser or handed a running instance, which is to
 * say useless to two of its own audiences.
 *
 * **The download is a plain browser navigation, not a fetch.** Reading the
 * archive through `fetch` to draw our own byte counter would mean holding the
 * entire home volume in the tab's heap before writing a single byte to disk —
 * the exact failure the streaming backend exists to avoid. The browser's own
 * download UI already shows progress, and it streams. What this panel adds
 * instead is the number the browser cannot know: how big the backup will be, and
 * what is deliberately left out of it.
 */
export function BackupSettings() {
  const [info, setInfo] = useState<BackupInfo | null>(null);
  const [downloading, setDownloading] = useState(false);

  const [preview, setPreview] = useState<RestorePreview | null>(null);
  const [uploading, setUploading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const attempts = useRef(0);

  useEffect(() => {
    let cancelled = false;
    void api
      .get<BackupInfo>("/backup/info")
      .then((r) => {
        if (!cancelled) setInfo(r.data);
      })
      .catch(() => {
        if (!cancelled) setInfo(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const download = useCallback(() => {
    if (!info) return;
    setDownloading(true);
    const base = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
    const frame = document.createElement("iframe");
    frame.style.display = "none";
    frame.src = `${base}/backup`;
    document.body.appendChild(frame);
    window.setTimeout(() => {
      frame.remove();
      setDownloading(false);
    }, 4000);
    notify({
      title: "Backup started",
      body: "Your browser is downloading the archive. Large volumes take a while.",
      level: "info",
      appId: "settings",
    });
  }, [info]);

  const chooseFile = useCallback(async (file: File) => {
    setError(null);
    setPreview(null);
    setConfirmText("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api.post<RestorePreview>("/backup/restore/inspect", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setPreview(res.data);
    } catch (err) {
      const message = errMessage(err, "That file could not be read as a backup");
      setError(message);
      notify({ title: "Cannot restore", body: message, level: "error", appId: "settings" });
    } finally {
      setUploading(false);
    }
  }, []);

  const applyRestore = useCallback(async () => {
    if (!preview || confirmText !== CONFIRM_WORD) return;
    setApplying(true);
    setError(null);
    try {
      attempts.current += 1;
      const { keptIn } = await runRestore(preview.id, attempts.current);
      notify({
        title: "Restore complete",
        body: `The folders from the backup are back in place. The desktop reloads; sign in with the password the backup was taken with.${
          keptIn ? ` Some newer files could not go back. They are in ${keptIn}, in your home folder.` : ""
        }`,
        level: keptIn ? "warning" : "success",
        appId: "settings",
      });
      window.setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      const message = errMessage(err, "The restore failed");
      setError(message);
      notify({ title: "Restore failed", body: message, level: "error", appId: "settings" });
      if (!mayRetry(err)) setPreview(null);
    } finally {
      setApplying(false);
      setConfirmText("");
    }
  }, [preview, confirmText]);

  return (
    <div className="space-y-8">
      <div>
        <p className="font-ui text-on-surface-variant text-label mb-3 font-semibold">Back up</p>
        <p className="text-on-surface-variant text-control mb-4 max-w-prose">
          Everything that makes this machine yours: your files, notes, settings and app data, in one{" "}
          <span className="font-mono">.tar.gz</span> you can download and keep. No host shell required.
        </p>

        {info && (
          <dl className="rounded-control border-outline-variant bg-surface-container-lowest text-control mb-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 border p-3">
            <dt className="text-on-surface-variant">Home directory</dt>
            <dd className="tabular-nums">
              {formatBytes(info.homeBytes)}
              {info.homeBytesTruncated && <span className="text-on-surface-variant"> or more</span>}{" "}
              <span className="text-on-surface-variant">before compression</span>
            </dd>
            <dt className="text-on-surface-variant">Database</dt>
            <dd className="tabular-nums">
              {formatBytes(info.databaseBytes)}{" "}
              <span className="text-on-surface-variant">snapshotted, not copied while open</span>
            </dd>
            <dt className="text-on-surface-variant">Left out</dt>
            <dd className="text-label font-mono">{info.excluded.join(", ")}</dd>
          </dl>
        )}

        <Button variant="primary" onClick={download} disabled={!info || downloading}>
          {downloading ? (
            <Loader2 size={14} className="motion-safe:animate-spin" />
          ) : (
            <Download size={14} strokeWidth={1.75} />
          )}
          Download backup
        </Button>
      </div>

      <div>
        <p className="font-ui text-on-surface-variant text-label mb-3 font-semibold">Restore</p>
        <p className="text-on-surface-variant text-control mb-4 max-w-prose">
          Files the backup contains go back to how they were. Files you have created since stay. The desktop reloads
          afterwards, and you sign in again with the password from the backup.
        </p>

        <input
          ref={fileRef}
          type="file"
          accept=".gz,.tgz,application/gzip,application/x-gzip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void chooseFile(file);
          }}
        />
        <Button variant="default" onClick={() => fileRef.current?.click()} disabled={uploading || applying}>
          {uploading ? (
            <Loader2 size={14} className="motion-safe:animate-spin" />
          ) : (
            <Upload size={14} strokeWidth={1.75} />
          )}
          Choose a backup file…
        </Button>

        {error && (
          <div className="bg-error-container text-on-error-container text-control mt-4 flex items-start gap-2 p-2">
            <AlertTriangle size={14} className="mt-px shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {preview && (
          <div className="rounded-control border-outline-variant mt-4 border p-3">
            <p className="text-control font-semibold">
              Backup from {new Date(preview.manifest.createdAt).toLocaleString()}
            </p>
            <p className="text-on-surface-variant text-label mt-0.5">
              ImbatranimOS {preview.manifest.imageVersion} · {preview.fileCount} files ·{" "}
              {formatBytes(preview.totalBytes)} once extracted
            </p>
            <p className="text-control mt-2">
              A backup brings its own settings and the files that programs start with. Restore only one you made
              yourself, or one from somebody you trust.
            </p>

            <p className="font-ui text-on-surface-variant text-label mt-3 mb-1.5 font-semibold">
              These will be replaced
            </p>
            <ul className="text-control max-h-40 overflow-auto">
              {preview.entries.map((entry) => (
                <li key={entry.name} className="flex items-center gap-2 py-0.5">
                  <span className="font-mono">{entry.name}</span>
                  <span className="text-on-surface-variant text-label">
                    {entry.replacesExisting ? "replaces what is there now" : "new"}
                  </span>
                </li>
              ))}
            </ul>

            {!preview.fits && (
              <div className="bg-error-container text-on-error-container text-control mt-3 flex items-start gap-2 p-2">
                <AlertTriangle size={14} className="mt-px shrink-0" />
                <span>
                  This backup needs {formatBytes(preview.neededBytes)} but only {formatBytes(preview.freeBytes)} is
                  free. Free some space first. The restore will refuse rather than fill the volume.
                </span>
              </div>
            )}

            <div className="border-outline-variant mt-3 border-t pt-3">
              <label htmlFor="restore-confirm" className="text-on-surface-variant text-control mb-1.5 block">
                Type <span className="text-on-surface font-mono">{CONFIRM_WORD}</span> to replace your home directory.
              </label>
              <div className="flex items-center gap-2">
                <Input
                  id="restore-confirm"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={CONFIRM_WORD}
                  autoComplete="off"
                  className="max-w-[180px]"
                />
                <Button
                  variant="primary"
                  onClick={() => void applyRestore()}
                  disabled={confirmText !== CONFIRM_WORD || applying}
                >
                  {applying ? (
                    <Loader2 size={14} className="motion-safe:animate-spin" />
                  ) : (
                    <RotateCcw size={14} strokeWidth={1.75} />
                  )}
                  Restore and reload
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setPreview(null);
                    setConfirmText("");
                  }}
                  disabled={applying}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
