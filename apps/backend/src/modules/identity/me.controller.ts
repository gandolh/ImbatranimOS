import { Controller, Get, Req, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";

import type { Caller } from "./identity.types";

export interface MeResponse {
  user: { subject: string; username: string };
}

@Controller("me")
export class MeController {
  @Get()
  me(@Req() req: Request & { caller?: Caller }): MeResponse {
    if (!req.caller) throw new UnauthorizedException("Authentication required");
    const { subject, username } = req.caller;
    return { user: { subject, username } };
  }
}
