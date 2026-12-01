import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from "class-validator";

export const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const DAY_MASK = /^[01]{7}$/;

const MAX_LABEL = 120;

export function isKnownTimeZone(value: unknown): boolean {
  if (typeof value !== "string" || value.length === 0 || value.length > 100) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function IsTimeZone(options?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: "isTimeZone",
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) => isKnownTimeZone(value),
        defaultMessage: (args: ValidationArguments) => `${args.property} must be an IANA time zone this system knows`,
      },
    });
  };
}

export class CreateWorldClockDto {
  @IsString()
  @MaxLength(MAX_LABEL)
  label: string;

  @IsTimeZone()
  timeZone: string;
}

export class CreateAlarmDto {
  @IsString()
  @MaxLength(MAX_LABEL)
  @IsOptional()
  label?: string;

  @Matches(HH_MM, { message: "time must be 24-hour HH:mm" })
  time: string;

  @Matches(DAY_MASK, {
    message: "days must be 7 characters of 0/1, Monday-first",
  })
  @IsOptional()
  days?: string;
}

export class UpdateAlarmDto {
  @IsString()
  @MaxLength(MAX_LABEL)
  @IsOptional()
  label?: string;

  @Matches(HH_MM, { message: "time must be 24-hour HH:mm" })
  @IsOptional()
  time?: string;

  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @Matches(DAY_MASK, {
    message: "days must be 7 characters of 0/1, Monday-first",
  })
  @IsOptional()
  days?: string;

  @IsString()
  @MaxLength(64)
  @IsOptional()
  lastFiredAt?: string | null;

  @IsInt()
  @Min(0)
  @IsOptional()
  snoozedUntil?: number | null;
}

export class ImportAlarmDto {
  @IsString()
  @MaxLength(MAX_LABEL)
  @IsOptional()
  label?: string;

  @Matches(HH_MM, { message: "time must be 24-hour HH:mm" })
  time: string;

  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @Matches(DAY_MASK)
  @IsOptional()
  days?: string;
}

export class ImportWorldClockDto {
  @IsString()
  @MaxLength(MAX_LABEL)
  label: string;

  @IsTimeZone()
  timeZone: string;
}

export class ImportClockStateDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ImportWorldClockDto)
  @IsOptional()
  worldClocks?: ImportWorldClockDto[];

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ImportAlarmDto)
  @IsOptional()
  alarms?: ImportAlarmDto[];
}
