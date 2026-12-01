import { IsIn, IsInt, IsString, MaxLength, Min } from "class-validator";

export const SCHEDULE_DOMAINS = ["clock", "calendar", "todo"] as const;
export type ScheduleDomain = (typeof SCHEDULE_DOMAINS)[number];

export class ClaimDto {
  @IsIn(SCHEDULE_DOMAINS)
  domain!: ScheduleDomain;

  @IsString()
  @MaxLength(128)
  itemId!: string;

  @IsInt()
  @Min(0)
  occurrenceMs!: number;
}
