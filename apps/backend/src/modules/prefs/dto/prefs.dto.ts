import { Type } from "class-transformer";
import { IsArray, IsString, MaxLength, MinLength, ValidateNested } from "class-validator";

export const MAX_PREF_BYTES = 256 * 1024;
export const MAX_PREF_KEYS = 32;

export class PrefEntryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  key!: string;

  @IsString()
  @MaxLength(MAX_PREF_BYTES)
  value!: string;
}

export class PutPrefsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PrefEntryDto)
  entries!: PrefEntryDto[];
}

export type PrefsMap = Record<string, string>;
