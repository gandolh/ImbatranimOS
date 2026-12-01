import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import { IS_PUBLIC_KEY } from "../auth/public.decorator";
import type { Caller } from "../identity/identity.types";
import { APP_TOKEN_HEADER, APP_TOKEN_REFUSED, type AppIdentity } from "./app-identity.types";
import { AppTokens } from "./app-tokens";
import type { IdentifiedRequest } from "./calling-app";

@Injectable()
export class AppIdentityGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AppTokens,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    if (ctx.getType() !== "http") return true;
    const req = ctx.switchToHttp().getRequest<IdentifiedRequest & { caller?: Caller }>();
    req.appIdentity = null;

    const raw = req.headers[APP_TOKEN_HEADER];
    if (raw === undefined) return true;

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const caller = req.caller;
    if (!caller) throw refused();

    const identity: AppIdentity | null = typeof raw === "string" ? this.tokens.resolve(raw, caller.sid) : null;
    if (!identity) throw refused();
    req.appIdentity = identity;
    return true;
  }
}

function refused(): ForbiddenException {
  return new ForbiddenException({
    statusCode: 403,
    error: "Forbidden",
    code: APP_TOKEN_REFUSED,
    message: "This app's token is not valid: it was never issued, has ended, or belongs to another session",
  });
}
