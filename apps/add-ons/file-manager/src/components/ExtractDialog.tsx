import { useState } from "react";
import { Button, Dialog, useSystem } from "@imbatranim/ui";

export type ExtractPrompt = {
  archiveName: string;
  what: string;
  beside?: string;
};

export function ExtractDialog({
  request,
  root,
  archivePath,
  onExtract,
  onClose,
}: {
  request: ExtractPrompt;
  root: string;
  archivePath: string;
  onExtract: (dest: string | undefined) => void;
  onClose: () => void;
}) {
  const { fs } = useSystem();
  const [dest, setDest] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  async function choose() {
    setError(null);
    const slash = archivePath.lastIndexOf("/");
    const picked = await fs.pickDirectory({
      title: "Extract to",
      startIn: { root, path: slash === -1 ? "" : archivePath.slice(0, slash) },
    });
    if (!picked) return;
    if (picked.root !== root) {
      setError("Pick a folder in the same place as the archive.");
      return;
    }
    setDest(picked.path);
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Extract"
      description={`${request.what} from ${request.archiveName}`}
    >
      <div className="flex flex-col gap-3">
        <div className="font-ui text-control" data-testid="extract-dest">
          {dest === undefined && request.beside !== undefined ? (
            <>
              Beside it, as <span className="font-semibold">{request.beside}</span>.
              <span className="text-on-surface-variant">
                {" "}
                A taken name gets a number; nothing existing is replaced.
              </span>
            </>
          ) : dest === undefined ? (
            <>
              Into a new folder named after the archive, beside it.
              <span className="text-on-surface-variant"> Nothing existing is replaced.</span>
            </>
          ) : (
            <>
              Into <span className="font-semibold">{dest === "" ? "the top folder" : dest}</span>
            </>
          )}
        </div>
        {error && <div className="text-error font-ui text-control">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="default" size="sm" onClick={() => void choose()}>
            Choose folder…
          </Button>
          <Button variant="default" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              onExtract(dest);
              onClose();
            }}
          >
            Extract
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
