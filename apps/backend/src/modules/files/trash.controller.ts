import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from "@nestjs/common";
import { UserOnlyGuard } from "../app-identity/calling-app";
import { TrashService, type TrashEntry } from "./trash.service";

@Controller("files/trash")
@UseGuards(UserOnlyGuard)
export class TrashController {
  constructor(private readonly trash: TrashService) {}

  @Get()
  list(): Promise<TrashEntry[]> {
    return this.trash.list();
  }

  @Post(":id/restore")
  restore(@Param("id") id: string): Promise<{ path: string }> {
    return this.trash.restore(id);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param("id") id: string): Promise<void> {
    await this.trash.remove(id);
  }

  @Delete()
  empty(): Promise<{ removed: number }> {
    return this.trash.empty();
  }
}
