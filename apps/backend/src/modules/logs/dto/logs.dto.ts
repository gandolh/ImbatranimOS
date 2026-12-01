import { Transform } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";

export const LOG_LEVELS = ["info", "warn", "error"] as const;

export class LogQueryDto {
  @IsOptional()
  @IsIn(LOG_LEVELS)
  level?: (typeof LOG_LEVELS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  @Min(1)
  @Max(2000)
  limit?: number;
}

export class ClientErrorDto {
  @IsString()
  @MaxLength(64)
  appId!: string;

  @IsString()
  @MaxLength(300)
  message!: string;
}
