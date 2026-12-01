import { Transform, Type } from "class-transformer";
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";

class RepoRefDto {
  @IsString()
  @IsNotEmpty()
  root: string;

  @IsOptional()
  @IsString()
  path?: string;
}

export class StatusQueryDto extends RepoRefDto {}

export class LogQueryDto extends RepoRefDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

export class DiffQueryDto extends RepoRefDto {
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true" || value === "1")
  @IsBoolean()
  staged?: boolean;

  @IsOptional()
  @IsString()
  file?: string;
}

export class ShowQueryDto extends RepoRefDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  file: string;
}

export class PathsBodyDto extends RepoRefDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  paths: string[];
}

export class CommitBodyDto extends RepoRefDto {
  @IsString()
  @IsNotEmpty()
  message: string;
}

export class BranchesQueryDto extends RepoRefDto {}

export class BranchBodyDto extends RepoRefDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;
}

export class DiscardBodyDto extends PathsBodyDto {}

export class StashPushBodyDto extends RepoRefDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
}

export class StashPopBodyDto extends RepoRefDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  index?: number;
}

export class AmendBodyDto extends CommitBodyDto {}

export class ApplyPatchBodyDto extends RepoRefDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1024 * 1024)
  patch: string;

  @IsOptional()
  @IsBoolean()
  reverse?: boolean;
}
