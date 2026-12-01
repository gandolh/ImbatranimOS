export type FsEntry = {
  name: string;
  path: string;
  type: "file" | "directory";
  size: number;
  modifiedAt: string;
  createdAt?: string;
  mode?: string;
  isSymlink?: boolean;
};

export type FsRoot = {
  id: string;
  label: string;
};

export const FS_ROOTS: FsRoot[] = [
  { id: "home", label: "Home" },
  { id: "notes", label: "Notes" },
];

export type ArchiveEntry = {
  name: string;
  size: number | null;
  compressedSize: number | null;
  directory: boolean;
  modified: string | null;
  nameRepaired: boolean;
};

export type ArchiveListing = {
  format: string;
  entries: ArchiveEntry[];
  refused: { name: string; reason: string }[];
  encrypted: boolean;
  truncated: boolean;
};

export type ExtractResult = {
  dest: string;
  entries: number;
  totalBytes: number;
};

export type CompressResult = {
  dest: string;
  entries: number;
  bytes: number;
};

export type ArchiveJob = {
  id: string;
  state: "running" | "done" | "failed";
  percent: number;
  entriesDone: number;
  entriesTotal: number;
  result?: ExtractResult;
  error?: string;
};
