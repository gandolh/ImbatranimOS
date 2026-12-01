import { IsBoolean, IsOptional, IsString, MaxLength } from "class-validator";

export class InspectUrlDto {
  @IsString()
  @MaxLength(2000)
  url!: string;
}

export class InstallUrlDto {
  @IsString()
  @MaxLength(100)
  pending!: string;

  @IsOptional()
  @IsBoolean()
  trust?: boolean;
}
