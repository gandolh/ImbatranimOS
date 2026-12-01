import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ScheduleService } from "./schedule.service";
import { ClaimDto } from "./dto/claim.dto";

@Controller("schedule")
export class ScheduleController {
  constructor(private readonly schedule: ScheduleService) {}

  @Post("claim")
  @HttpCode(200)
  claim(@Body() dto: ClaimDto): { claimed: boolean } {
    return {
      claimed: this.schedule.claim(dto.domain, dto.itemId, dto.occurrenceMs),
    };
  }
}
