import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { createReadStream } from "fs";
import { InstallDto, LaunchDto, MoveDto, RemoveDto, SessionDto } from "./dto/linux-apps.dto";
import { LinuxAppUpdatesService } from "./linux-app-updates.service";
import { LinuxAppsService, parseLanguages } from "./linux-apps.service";

@Controller("linux-apps")
export class LinuxAppsController {
  constructor(
    private readonly apps: LinuxAppsService,
    private readonly updates: LinuxAppUpdatesService,
  ) {}

  @Get()
  status() {
    return this.apps.status();
  }

  @Get("search")
  search(@Query("q") q?: string) {
    return this.apps.search(typeof q === "string" ? q : "");
  }

  @Get("installed")
  installed() {
    return this.apps.installed();
  }

  @Get("updates")
  updatesStatus() {
    return this.updates.status();
  }

  @Post("updates/check")
  @HttpCode(HttpStatus.ACCEPTED)
  checkUpdates() {
    return this.updates.check();
  }

  @Post("updates/move")
  @HttpCode(HttpStatus.ACCEPTED)
  moveTo(@Body() body: MoveDto) {
    return this.updates.move(body.kind, body.commit, body.session);
  }

  @Post("updates/go-back")
  @HttpCode(HttpStatus.ACCEPTED)
  goBack(@Body() body: SessionDto) {
    return this.updates.goBack(body.session);
  }

  @Get("job")
  job() {
    return { job: this.apps.getJob() };
  }

  @Get("store")
  async store() {
    return { bytes: await this.apps.storeBytes() };
  }

  @Post("install")
  @HttpCode(HttpStatus.ACCEPTED)
  install(@Body() body: InstallDto) {
    return this.apps.install(body.attr, body.session);
  }

  @Post("remove")
  @HttpCode(HttpStatus.ACCEPTED)
  remove(@Body() body: RemoveDto) {
    return this.apps.remove(body.name, body.session);
  }

  @Post("free-space")
  @HttpCode(HttpStatus.ACCEPTED)
  freeSpace(@Body() body: SessionDto) {
    return this.apps.freeSpace(body.session);
  }

  @Get("launchers")
  launchers(@Query("languages") languages?: string) {
    return this.apps.launchers(parseLanguages(languages));
  }

  @Get("launchers/:id/icon")
  async icon(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const { path, type } = await this.apps.icon(id);
    res.setHeader("Content-Type", type);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.setHeader("Cache-Control", "private, max-age=300");
    createReadStream(path)
      .on("error", () => res.status(404).end())
      .pipe(res);
  }

  @Post("launchers/:id/launch")
  launch(@Param("id") id: string, @Body() body: LaunchDto) {
    return this.apps.launch(
      id,
      body.session,
      undefined,
      body.path === undefined ? undefined : { root: body.root ?? "home", path: body.path },
    );
  }

  @Post("launchers/:id/actions/:action/launch")
  launchAction(@Param("id") id: string, @Param("action") action: string, @Body() body: SessionDto) {
    return this.apps.launch(id, body.session, action);
  }
}
