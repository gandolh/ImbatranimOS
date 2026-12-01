import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";

export class ExtractDto {
  @IsString()
  @IsNotEmpty()
  root: string;

  @IsString()
  @IsNotEmpty()
  path: string;

  @IsOptional()
  @IsString()
  dest?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(10_000)
  entries?: string[];
}

export class ListDto {
  @IsString()
  @IsNotEmpty()
  root: string;

  @IsString()
  @IsNotEmpty()
  path: string;
}

export interface ArchiveJob {
  id: string;
  state: "running" | "done" | "failed";
  percent: number;
  entriesDone: number;
  entriesTotal: number;
  result?: { dest: string; entries: number; totalBytes: number };
  error?: string;
}

export interface ArchiveEntry {
  name: string;
  size: number | null;
  compressedSize: number | null;
  directory: boolean;
  modified: string | null;
  nameRepaired: boolean;
}

export interface ArchiveListing {
  format: string;
  entries: ArchiveEntry[];
  refused: { name: string; reason: string }[];
  encrypted: boolean;
  truncated: boolean;
}

export type ArchiveFormat = "zip" | "targz";

export type TarFlavour = "tar" | "targz" | "tarbz2" | "tarxz";

export type LoneFlavour = "gz" | "xz" | "bz2";

export class CompressDto {
  @IsString()
  @IsNotEmpty()
  root: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  paths: string[];

  @IsString()
  @IsNotEmpty()
  dest: string;

  @IsIn(["zip", "targz"])
  format: ArchiveFormat;
}
