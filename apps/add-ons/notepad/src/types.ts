export type NoteEntry = {
  name: string;
  path: string;
  type: "file" | "directory";
  version?: string;
};

export type NoteFile = {
  path: string;
  content: string;
  version: string | null;
};
