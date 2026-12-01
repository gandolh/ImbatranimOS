import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Put } from "@nestjs/common";
import { PrefsService } from "./prefs.service";
import { PutPrefsDto } from "./dto/prefs.dto";

@Controller("prefs")
export class PrefsController {
  constructor(private readonly prefs: PrefsService) {}

  @Get()
  all() {
    return this.prefs.all();
  }

  @Put()
  @HttpCode(HttpStatus.OK)
  put(@Body() dto: PutPrefsDto) {
    return this.prefs.put(dto.entries);
  }

  @Delete(":key")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param("key") key: string) {
    this.prefs.remove(key);
  }
}
