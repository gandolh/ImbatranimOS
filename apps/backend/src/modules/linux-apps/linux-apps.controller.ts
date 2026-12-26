import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { sendStream } from "../../lib/send-stream";
import { InstallDto, LaunchDto, MoveDto, RemoveDto, SessionDto, StartDto } from "./dto/linux-apps.dto";
import { LinuxAppUpdatesService } from "./linux-app-updates.service";
import { LinuxAppsService, parseLanguages, type OpenIcon } from "./linux-apps.service";

/**
 * `/api/linux-apps`: the Linux apps pane and Start's Linux entries. Behind
 * the sign-in like every route; the changes and launches also need the
 * calling tab's live desktop session.
 */
@Controller("linux-apps")
export class LinuxAppsController {
  constructor(
    private readonly apps: LinuxAppsService,
    private readonly updates: LinuxAppUpdatesService,
  ) {}

  /** GET /api/linux-apps → whether the pane can work, and the index's state. */
  @Get()
  status() {
    return this.apps.status();
  }

  /** GET /api/linux-apps/search?q=firefox → up to 50 packages. */
  @Get("search")
  search(@Query("q") q?: string) {
    return this.apps.search(typeof q === "string" ? q : "");
  }

  /** GET /api/linux-apps/installed → the profile's apps. */
  @Get("installed")
  installed() {
    return this.apps.installed();
  }

  /**
   * GET /api/linux-apps/updates → the pin, the one Go back returns to, and
   * what the last check found, with the installed apps' versions on each.
   */
  @Get("updates")
  updatesStatus() {
    return this.updates.status();
  }

  /**
   * POST /api/linux-apps/updates/check → asks NixOS's channels, as a job.
   * It changes no app, so any signed-in tab may ask.
   */
  @Post("updates/check")
  @HttpCode(HttpStatus.ACCEPTED)
  checkUpdates() {
    return this.updates.check();
  }

  /**
   * POST /api/linux-apps/updates/move { kind, commit, session } → Update,
   * Upgrade or Rebuild, as a job.
   */
  @Post("updates/move")
  @HttpCode(HttpStatus.ACCEPTED)
  moveTo(@Body() body: MoveDto) {
    return body.kind === "rebuild"
      ? this.updates.rebuild(body.commit, body.session)
      : this.updates.move(body.kind, body.commit, body.session);
  }

  /** POST /api/linux-apps/updates/go-back { session } → the previous pin and its apps, as a job. */
  @Post("updates/go-back")
  @HttpCode(HttpStatus.ACCEPTED)
  goBack(@Body() body: SessionDto) {
    return this.updates.goBack(body.session);
  }

  /** GET /api/linux-apps/job → the last install, removal, clean-up or update, with its log. */
  @Get("job")
  job() {
    return { job: this.apps.getJob() };
  }

  /** GET /api/linux-apps/store → the store's size. */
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

  /** POST /api/linux-apps/free-space → `nix-collect-garbage -d`, as a job. */
  @Post("free-space")
  @HttpCode(HttpStatus.ACCEPTED)
  freeSpace(@Body() body: SessionDto) {
    return this.apps.freeSpace(body.session);
  }

  /**
   * GET /api/linux-apps/launchers?languages=ro-RO,ro&theme=Fluent → Start's
   * Linux entries, named in the first of the browser's languages each one
   * has. `theme` counts an icon of that theme as the entry's.
   */
  @Get("launchers")
  launchers(@Query("languages") languages?: string, @Query("theme") theme?: string) {
    return this.apps.launchers(parseLanguages(languages), theme);
  }

  /**
   * GET /api/linux-apps/launchers/:id/icon?theme=Fluent → the entry's icon in
   * that theme, or its own when the theme has none or none is named.
   */
  @Get("launchers/:id/icon")
  async icon(@Param("id") id: string, @Res() res: Response, @Query("theme") theme?: string): Promise<void> {
    sendIcon(res, await this.apps.icon(id, theme));
  }

  /** GET /api/linux-apps/icon-themes → `[{ id: "Fluent-dark", name: "Fluent dark" }]`, the installed ones. */
  @Get("icon-themes")
  iconThemes() {
    return this.apps.themes();
  }

  /**
   * GET /api/linux-apps/theme-icon?theme=Fluent&names=web-browser,internet-web-browser
   * → the first of these icons the theme or its parents have, or a 404. Never
   * an installed app's own icon. `size` is 16, 24, 32, 48 or 128, the pixels
   * the page draws it at, and 128 when left out. `kind=file` looks among the
   * theme's file types and places first; `app`, the default, takes its folders
   * as they come. Another size or kind is a 400.
   */
  @Get("theme-icon")
  async themeIcon(
    @Res() res: Response,
    @Query("theme") theme?: string,
    @Query("names") names?: string,
    @Query("size") size?: string,
    @Query("kind") kind?: string,
  ): Promise<void> {
    sendIcon(res, await this.apps.themeIcon(theme, names, size, kind));
  }

  /**
   * POST /api/linux-apps/launchers/:id/launch { session, path?, root?, launch? } →
   * starts the app; with `path`, hands it that file (Open with). A path that
   * isn't a file in the user's home is refused with a 404, found or not.
   */
  @Post("launchers/:id/launch")
  launch(@Param("id") id: string, @Body() body: LaunchDto) {
    return this.apps.launch(
      id,
      body.session,
      undefined,
      body.path === undefined ? undefined : { root: body.root ?? "home", path: body.path },
      body.launch,
    );
  }

  /**
   * POST /api/linux-apps/launchers/:id/actions/:action/launch { session, launch? } →
   * one of the entry's desktop actions (Firefox's New Window), started the
   * way the entry is, from the tab that holds the session.
   */
  @Post("launchers/:id/actions/:action/launch")
  launchAction(@Param("id") id: string, @Param("action") action: string, @Body() body: StartDto) {
    return this.apps.launch(id, body.session, action, undefined, body.launch);
  }
}

/**
 * Answers with an icon's file, and closes it. An SVG gets a policy that runs
 * nothing, so opening it by its URL is as harmless as showing it in an <img>.
 */
function sendIcon(res: Response, { file, type }: OpenIcon): void {
  res.setHeader("Content-Type", type);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  res.setHeader("Cache-Control", "private, max-age=300");
  // It closes the file too: one nobody closes would stop Node when its memory is reclaimed.
  sendStream(res, file.createReadStream());
}
