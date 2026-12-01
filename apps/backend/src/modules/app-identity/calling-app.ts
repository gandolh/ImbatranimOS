import {
  createParamDecorator,
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import type { Request } from "express";

import { APP_TOKEN_HEADER, type AppIdentity } from "./app-identity.types";

export type IdentifiedRequest = Request & { appIdentity?: AppIdentity | null };

export function callingApp(req: IdentifiedRequest): AppIdentity | null {
  if (req.appIdentity !== undefined) return req.appIdentity;
  if (req.headers[APP_TOKEN_HEADER] !== undefined) {
    throw new Error("This request carries an app token, but AppIdentityGuard did not run");
  }
  return null;
}

export const CallingApp = createParamDecorator((_data: unknown, ctx: ExecutionContext): AppIdentity | null =>
  callingApp(ctx.switchToHttp().getRequest<IdentifiedRequest>()),
);

export const USER_ONLY = "USER_ONLY";

export function requireUser(app: AppIdentity | null, what: string): void {
  if (app === null) return;
  throw new ForbiddenException({
    statusCode: 403,
    error: "Forbidden",
    code: USER_ONLY,
    message: `${app.appId} may not ${what}: only the user may`,
  });
}

@Injectable()
export class UserOnlyGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    if (ctx.getType() !== "http") return true;
    const req = ctx.switchToHttp().getRequest<IdentifiedRequest>();
    requireUser(callingApp(req), `call ${req.path}`);
    return true;
  }
}
