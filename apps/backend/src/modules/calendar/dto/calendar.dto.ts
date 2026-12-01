import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const FREQUENCIES = ["daily", "weekly", "monthly", "yearly"] as const;
export const COLORS = ["blue", "green", "amber", "red", "purple", "slate"] as const;

const MAX_TITLE = 300;
const MAX_NOTES = 10_000;

const MAX_EXCEPTIONS = 500;

export class RecurrenceDto {
  @IsIn(FREQUENCIES)
  freq: (typeof FREQUENCIES)[number];

  @IsInt()
  @Min(1)
  @Max(365)
  interval: number;

  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  @IsOptional()
  byWeekday?: number[];

  @Matches(ISO_DATE, { message: "until must be YYYY-MM-DD" })
  @IsOptional()
  until?: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  count?: number;
}

export class CreateEventDto {
  @IsString()
  @MaxLength(MAX_TITLE)
  title: string;

  @IsInt()
  start: number;

  @IsInt()
  end: number;

  @IsBoolean()
  @IsOptional()
  allDay?: boolean;

  @IsString()
  @MaxLength(MAX_NOTES)
  @IsOptional()
  notes?: string | null;

  @IsIn(COLORS)
  @IsOptional()
  color?: (typeof COLORS)[number] | null;

  @IsInt()
  @Min(1)
  @Max(40_320)
  @IsOptional()
  reminderMinutes?: number | null;

  @ValidateNested()
  @Type(() => RecurrenceDto)
  @IsOptional()
  recurrence?: RecurrenceDto | null;

  @IsArray()
  @ArrayMaxSize(MAX_EXCEPTIONS)
  @Matches(ISO_DATE, { each: true, message: "exceptions must be YYYY-MM-DD" })
  @IsOptional()
  exceptions?: string[];
}

export class UpdateEventDto {
  @IsString()
  @MaxLength(MAX_TITLE)
  @IsOptional()
  title?: string;

  @IsInt()
  @IsOptional()
  start?: number;

  @IsInt()
  @IsOptional()
  end?: number;

  @IsBoolean()
  @IsOptional()
  allDay?: boolean;

  @IsString()
  @MaxLength(MAX_NOTES)
  @IsOptional()
  notes?: string | null;

  @IsIn(COLORS)
  @IsOptional()
  color?: (typeof COLORS)[number] | null;

  @IsInt()
  @Min(1)
  @Max(40_320)
  @IsOptional()
  reminderMinutes?: number | null;

  @ValidateNested()
  @Type(() => RecurrenceDto)
  @IsOptional()
  recurrence?: RecurrenceDto | null;

  @IsArray()
  @ArrayMaxSize(MAX_EXCEPTIONS)
  @Matches(ISO_DATE, { each: true, message: "exceptions must be YYYY-MM-DD" })
  @IsOptional()
  exceptions?: string[];
}

export class ImportEventsDto {
  @IsArray()
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => CreateEventDto)
  events: CreateEventDto[];

  @IsBoolean()
  @IsOptional()
  onlyIfEmpty?: boolean;
}
