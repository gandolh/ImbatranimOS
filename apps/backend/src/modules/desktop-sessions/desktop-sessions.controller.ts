import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  PayloadTooLargeException,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { IsBoolean, IsOptional, IsString, Matches, ValidateIf } from "class-validator";
import { UserOnlyGuard } from "../app-identity/calling-app";
import { isValidSessionId } from "../wayland/wayland.protocol";
import { DesktopLayouts, MAX_LAYOUT_BYTES, type LeftDesktop } from "./desktop-layouts.service";
import { DesktopSessions } from "./desktop-sessions.service";

const PAGE = /^[A-Za-z0-9_-]{16,64}$/;

export class TakeLeftDto {
  /** The page that asks, by an id it made when it loaded. */
  @IsString()
  @Matches(PAGE)
  tab!: string;
}

export class SaveLayoutDto extends TakeLeftDto {
  /** The desktop's windows, in the shell's own JSON; null when nothing is open. */
  @ValidateIf((dto: SaveLayoutDto) => dto.layout !== null)
  @IsString()
  layout!: string | null;

  /** The page is going away. */
  @IsOptional()
  @IsBoolean()
  leaving?: boolean;
}

/**
 * `/api/desktop-sessions`: the desktops that outlive their tab. Only the owner's own shell calls it, never an app.
 *
 * - `POST left` `{ tab }` → `{ desktop: { id, layout } }`, the desktop that was left last, which is this page's now;
 *   null when none was;
 * - `PUT :id` `{ tab, layout, leaving? }` → 204, 409 when another tab has the desktop, 413 over 256 KiB;
 * - `DELETE :id` → 204, and the desktop has ended.
 */
@Controller("desktop-sessions")
@UseGuards(UserOnlyGuard)
export class DesktopSessionsController {
  constructor(
    private readonly desktops: DesktopSessions,
    private readonly layouts: DesktopLayouts,
  ) {}

  @Post("left")
  @HttpCode(HttpStatus.OK)
  takeLeft(@Body() { tab }: TakeLeftDto): { desktop: LeftDesktop | null } {
    return { desktop: this.layouts.takeLeft(tab) };
  }

  @Put(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  save(@Param("id") id: string, @Body() { tab, layout, leaving }: SaveLayoutDto): void {
    needsDesktopId(id);
    if (layout !== null && Buffer.byteLength(layout) > MAX_LAYOUT_BYTES) {
      throw new PayloadTooLargeException("A desktop's windows take 256 KiB at most");
    }
    if (!this.layouts.save(id, tab, layout, leaving === true)) {
      throw new ConflictException("Another tab has this desktop");
    }
  }

  /** Log off: the desktop's shells and Linux apps end. The same answer for one that runs nothing. */
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  end(@Param("id") id: string): void {
    needsDesktopId(id);
    this.desktops.end(id);
  }
}

function needsDesktopId(id: string): void {
  if (!isValidSessionId(id)) throw new BadRequestException("That is not a desktop's id");
}
