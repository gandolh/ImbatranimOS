import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from "@nestjs/common";
import { LogService } from "./log.service";
import { ClientErrorDto, LogQueryDto } from "./dto/logs.dto";

@Controller("logs")
export class LogsController {
  constructor(private readonly logs: LogService) {}

  @Get()
  tail(@Query() q: LogQueryDto) {
    return this.logs.tail({ level: q.level, q: q.q, limit: q.limit });
  }

  @Post("client-error")
  @HttpCode(HttpStatus.OK)
  clientError(@Body() dto: ClientErrorDto) {
    const recorded = this.logs.recordFromClient("app.crashed", `${dto.appId} crashed`, {
      appId: dto.appId,
      message: dto.message,
    });
    return { recorded };
  }
}
