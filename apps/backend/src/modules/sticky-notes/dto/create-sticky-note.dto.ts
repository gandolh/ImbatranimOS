import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";

export const MAX_CONTENT = 10_000;

export const COLORS = ["blue", "green", "amber", "red", "purple", "slate"] as const;

export const MIN_SIZE = 120;
export const MAX_SIZE = 1200;

export class CreateStickyNoteDto {
  @IsString()
  @MaxLength(MAX_CONTENT)
  @IsOptional()
  content?: string;

  @IsInt()
  @IsOptional()
  x?: number;

  @IsInt()
  @IsOptional()
  y?: number;

  @IsInt()
  @Min(MIN_SIZE)
  @Max(MAX_SIZE)
  @IsOptional()
  width?: number;

  @IsInt()
  @Min(MIN_SIZE)
  @Max(MAX_SIZE)
  @IsOptional()
  height?: number;

  @IsIn(COLORS)
  @IsOptional()
  color?: (typeof COLORS)[number] | null;

  @IsBoolean()
  @IsOptional()
  onDesktop?: boolean;
}
