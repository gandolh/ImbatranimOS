import {
  BadRequestException,
  Controller,
  Delete,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { UserOnlyGuard } from "../app-identity/calling-app";
import { isValidSessionId } from "../wayland/wayland.protocol";
import { isShellToken } from "./pty.constants";
import { PtyGateway } from "./pty.gateway";

/**
 * `DELETE /api/pty/shells/:desktop/:token`: the person closed the Terminal window of this shell while its page had no
 * connection, and the page says so now. Only the owner's own shell calls it, never an app.
 *
 * 204 whatever became of the shell, since the page has nothing left to do: it ended, a tab that answers keeps it, or
 * there is none by these names. 401 when the page's sign-in ended while the server asked the tab.
 */
@Controller("pty/shells")
@UseGuards(UserOnlyGuard)
export class ClosedShellsController {
  constructor(private readonly terminals: PtyGateway) {}

  @Delete(":desktop/:token")
  @HttpCode(HttpStatus.NO_CONTENT)
  async end(
    @Param("desktop") desktop: string,
    @Param("token") token: string,
    @Headers("cookie") cookie: string | undefined,
  ): Promise<void> {
    if (!isValidSessionId(desktop) || !isShellToken(token)) throw new BadRequestException("That names no shell");
    if (!(await this.terminals.endClosed(desktop, token, cookie))) throw new UnauthorizedException();
  }
}
