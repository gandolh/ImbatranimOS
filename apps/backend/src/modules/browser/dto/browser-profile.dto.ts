import { IsString, MaxLength } from "class-validator";

import { MAX_JAR_BYTES } from "../browser-profile.service";

export class PutBrowserProfileDto {
  @IsString()
  @MaxLength(MAX_JAR_BYTES)
  jar!: string;
}
