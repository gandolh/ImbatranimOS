import { BadRequestException, Controller, Delete, HttpCode, HttpStatus, Param, UseGuards } from "@nestjs/common";
import { UserOnlyGuard } from "../app-identity/calling-app";
import { isValidSessionId } from "../wayland/wayland.protocol";
import { DesktopSessions } from "./desktop-sessions.service";

@Controller("desktop-sessions")
@UseGuards(UserOnlyGuard)
export class DesktopSessionsController {
  constructor(private readonly desktops: DesktopSessions) {}

  /** Log off: the desktop's shells and Linux apps end. The same answer for one that runs nothing. */
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  end(@Param("id") id: string): void {
    if (!isValidSessionId(id)) throw new BadRequestException("That is not a desktop's id");
    this.desktops.end(id);
  }
}
