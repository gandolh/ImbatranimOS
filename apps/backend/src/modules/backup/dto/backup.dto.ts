import { Equals, IsString, IsUUID } from "class-validator";

export interface BackupManifest {
  product: "ImbatranimOS";
  manifestVersion: 1;
  createdAt: string;
  imageVersion: string;
  home: string;
  database: string;
  excluded: string[];
}

export interface BackupInfo {
  homeBytes: number;
  homeBytesTruncated: boolean;
  databaseBytes: number;
  freeBytes: number;
  excluded: string[];
  suggestedFilename: string;
}

export interface RestoreEntry {
  name: string;
  directory: boolean;
  replacesExisting: boolean;
}

export interface RestorePreview {
  id: string;
  manifest: BackupManifest;
  entries: RestoreEntry[];
  fileCount: number;
  totalBytes: number;
  freeBytes: number;
  fits: boolean;
}

export class RestoreApplyDto {
  @IsUUID("4", { message: "Unknown or expired upload" })
  id!: string;

  @IsString()
  @Equals("RESTORE", {
    message: "Type RESTORE to confirm — this replaces your home directory",
  })
  confirm!: string;
}
