import { IsIn, IsOptional, IsString, Length, Matches } from "class-validator";

const SESSION = /^[A-Za-z0-9_-]{16,64}$/;

export class SessionDto {
  @IsString()
  @Matches(SESSION)
  session!: string;
}

export class InstallDto extends SessionDto {
  @IsString()
  @Length(1, 200)
  attr!: string;
}

export class RemoveDto extends SessionDto {
  @IsString()
  @Length(1, 200)
  name!: string;
}

export class MoveDto extends SessionDto {
  @IsIn(["update", "upgrade"])
  kind!: "update" | "upgrade";

  @IsString()
  @Matches(/^[0-9a-f]{40}$/)
  commit!: string;
}

export class LaunchDto extends SessionDto {
  @IsOptional()
  @IsString()
  @Length(1, 4096)
  path?: string;

  @IsOptional()
  @IsIn(["home", "notes"])
  root?: "home" | "notes";
}
