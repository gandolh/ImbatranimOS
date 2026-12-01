import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { UserOnlyGuard } from "../app-identity/calling-app";
import { ArchiveService } from "./archive.service";
import { CompressDto, ExtractDto, ListDto } from "./dto/archive.dto";

@Controller("archive")
@UseGuards(UserOnlyGuard)
export class ArchiveController {
  constructor(private readonly archive: ArchiveService) {}

  @Get("list")
  list(@Query() q: ListDto) {
    return this.archive.list(q.root, q.path);
  }

  @Post("extract")
  extract(@Body() dto: ExtractDto) {
    return this.archive.extract(dto.root, dto.path, dto.dest, dto.entries);
  }

  @Post("extract-job")
  extractJob(@Body() dto: ExtractDto) {
    return this.archive.startExtractJob(dto.root, dto.path, dto.dest, dto.entries);
  }

  @Get("job/:id")
  job(@Param("id") id: string) {
    return this.archive.getJob(id);
  }

  @Post("compress")
  compress(@Body() dto: CompressDto) {
    return this.archive.compress(dto.root, dto.paths, dto.dest, dto.format);
  }
}
