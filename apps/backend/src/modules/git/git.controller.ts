import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import type { AppIdentity } from "../app-identity/app-identity.types";
import { CallingApp } from "../app-identity/calling-app";
import { GitService } from "./git.service";
import {
  AmendBodyDto,
  ApplyPatchBodyDto,
  BranchBodyDto,
  BranchesQueryDto,
  CommitBodyDto,
  DiffQueryDto,
  ShowQueryDto,
  DiscardBodyDto,
  LogQueryDto,
  PathsBodyDto,
  StashPopBodyDto,
  StashPushBodyDto,
  StatusQueryDto,
} from "./dto/git.dto";

@Controller("git")
export class GitController {
  constructor(private readonly gitService: GitService) {}

  @Get("status")
  status(@CallingApp() who: AppIdentity | null, @Query() q: StatusQueryDto) {
    return this.gitService.as(who).status(q.root, q.path);
  }

  @Get("log")
  log(@CallingApp() who: AppIdentity | null, @Query() q: LogQueryDto) {
    return this.gitService.as(who).log(q.root, q.path, q.limit);
  }

  @Get("diff")
  diff(@CallingApp() who: AppIdentity | null, @Query() q: DiffQueryDto) {
    return this.gitService.as(who).diff(q.root, q.path, q.staged, q.file);
  }

  @Get("show")
  show(@CallingApp() who: AppIdentity | null, @Query() q: ShowQueryDto) {
    return this.gitService.as(who).showAtHead(q.root, q.path, q.file);
  }

  @Post("stage")
  stage(@CallingApp() who: AppIdentity | null, @Body() dto: PathsBodyDto) {
    return this.gitService.as(who).stage(dto.root, dto.paths, dto.path);
  }

  @Post("unstage")
  unstage(@CallingApp() who: AppIdentity | null, @Body() dto: PathsBodyDto) {
    return this.gitService.as(who).unstage(dto.root, dto.paths, dto.path);
  }

  @Post("commit")
  commit(@CallingApp() who: AppIdentity | null, @Body() dto: CommitBodyDto) {
    return this.gitService.as(who).commit(dto.root, dto.message, dto.path);
  }

  @Get("branches")
  branches(@CallingApp() who: AppIdentity | null, @Query() q: BranchesQueryDto) {
    return this.gitService.as(who).branches(q.root, q.path);
  }

  @Post("branch")
  createBranch(@CallingApp() who: AppIdentity | null, @Body() dto: BranchBodyDto) {
    return this.gitService.as(who).createBranch(dto.root, dto.name, dto.path);
  }

  @Post("switch")
  switchBranch(@CallingApp() who: AppIdentity | null, @Body() dto: BranchBodyDto) {
    return this.gitService.as(who).switchBranch(dto.root, dto.name, dto.path);
  }

  @Post("discard")
  discard(@CallingApp() who: AppIdentity | null, @Body() dto: DiscardBodyDto) {
    return this.gitService.as(who).discard(dto.root, dto.paths, dto.path);
  }

  @Get("stash")
  stashList(@CallingApp() who: AppIdentity | null, @Query() q: BranchesQueryDto) {
    return this.gitService.as(who).stashList(q.root, q.path);
  }

  @Post("stash")
  stashPush(@CallingApp() who: AppIdentity | null, @Body() dto: StashPushBodyDto) {
    return this.gitService.as(who).stashPush(dto.root, dto.message, dto.path);
  }

  @Post("stash/pop")
  stashPop(@CallingApp() who: AppIdentity | null, @Body() dto: StashPopBodyDto) {
    return this.gitService.as(who).stashPop(dto.root, dto.index, dto.path);
  }

  @Get("last-message")
  lastCommitMessage(@CallingApp() who: AppIdentity | null, @Query() q: BranchesQueryDto) {
    return this.gitService.as(who).lastCommitMessage(q.root, q.path);
  }

  @Post("amend")
  amend(@CallingApp() who: AppIdentity | null, @Body() dto: AmendBodyDto) {
    return this.gitService.as(who).amend(dto.root, dto.message, dto.path);
  }

  @Post("apply")
  applyPatch(@CallingApp() who: AppIdentity | null, @Body() dto: ApplyPatchBodyDto) {
    return this.gitService.as(who).applyPatch(dto.root, dto.patch, dto.reverse, dto.path);
  }
}
