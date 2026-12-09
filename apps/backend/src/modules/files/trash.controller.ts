import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import { UserOnlyGuard } from "../app-identity/calling-app";
import { TrashIdDto } from "./dto/files.dto";
import { TrashService, type TrashEntry } from "./trash.service";

/**
 * Trash routes.
 *
 * No `@Public()` anywhere: these read and move the user's files, so they sit
 * behind the same global session guard as the rest of the files surface. The
 * Trash holds whatever was deleted, so only the user (Files) may look in it,
 * bring things back or empty it; an app's call is refused.
 *
 * An entry's id is the trashed file's name, so a trashed dotfile's id starts with a dot, and the proxy refuses a URL
 * path with a dot segment. The id therefore travels in a JSON body, never in the path.
 */
@Controller("files/trash")
@UseGuards(UserOnlyGuard)
export class TrashController {
  constructor(private readonly trash: TrashService) {}

  @Get()
  list(): Promise<TrashEntry[]> {
    return this.trash.list();
  }

  @Post("restore")
  restore(@Body() dto: TrashIdDto): Promise<{ path: string }> {
    return this.trash.restore(dto.id);
  }

  @Post("remove")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Body() dto: TrashIdDto): Promise<void> {
    await this.trash.remove(dto.id);
  }

  @Delete()
  empty(): Promise<{ removed: number }> {
    return this.trash.empty();
  }
}
