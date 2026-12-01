import { Button } from "./Button";
import { Dialog } from "./Dialog";

export type FileConflictDialogProps = {
  open: boolean;
  name: string;
  busy?: boolean;
  onOverwrite: () => void;
  onReload: () => void;
  onCancel: () => void;
};

export function FileConflictDialog({
  open,
  name,
  busy = false,
  onOverwrite,
  onReload,
  onCancel,
}: FileConflictDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onCancel()} title={name}>
      <p className="text-on-surface mb-4 max-w-[420px]">
        <span className="font-semibold">{name}</span> changed on disk since you opened it. Saving now replaces those
        changes with yours.
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="destructive" size="sm" disabled={busy} onClick={onOverwrite}>
          Overwrite
        </Button>
        <Button variant="default" size="sm" disabled={busy} onClick={onReload}>
          Reload from disk
        </Button>
        <Button variant="primary" size="sm" autoFocus disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </Dialog>
  );
}
