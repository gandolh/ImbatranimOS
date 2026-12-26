import type { FileChoice } from "@imbatranim/ui";
import { requestFiles } from "../../system/filePortal";

/** What a Linux app asks the desktop's file dialog for. */
export type FileDialogAsk = {
  mode: "open" | "save" | "directory";
  title: string;
  multiple: boolean;
  extensions?: string[];
  suggestedName?: string;
  startIn?: FileChoice;
};

type Send = (message: object) => void;

/**
 * The files Linux apps ask for over the session's bus (the FileChooser portal, answered by the backend), chosen in the
 * desktop's own file dialog, which covers the app's window meanwhile. Each request gets one answer, an empty one when
 * the dialog is closed. One that is taken away gets none: its app is gone, or was told already.
 */
export class LinuxFileDialogs {
  private readonly open = new Map<number, AbortController>();
  private readonly send: Send;

  constructor(send: Send) {
    this.send = send;
  }

  show(id: number, ask: FileDialogAsk): void {
    const gone = new AbortController();
    this.open.set(id, gone);
    void requestFiles(ask, gone.signal).then((choices) => {
      if (this.open.get(id) !== gone) return;
      this.open.delete(id);
      this.send({ type: "file_dialog_answer", id, choices: choices ?? [] });
    });
  }

  takeAway(id: number): void {
    const gone = this.open.get(id);
    this.open.delete(id);
    gone?.abort();
  }

  /** The socket is gone, and the backend has told every app so. */
  takeAllAway(): void {
    for (const id of [...this.open.keys()]) this.takeAway(id);
  }
}
