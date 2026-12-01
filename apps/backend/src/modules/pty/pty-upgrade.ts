import type { IncomingMessage } from "http";
import { PTY_PATH } from "./pty.constants";

import type { Caller, LocalIdentityService } from "../auth/ws-auth";

export function isPtyUpgrade(url: string | undefined): boolean {
  if (!url) return false;
  const path = url.split("?", 1)[0];
  return path === PTY_PATH;
}

export function isOriginAllowed(req: Pick<IncomingMessage, "headers">, frontendUrl: string): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  return origin === frontendUrl || originHost === req.headers.host;
}

export async function authorizeUpgrade(
  req: Pick<IncomingMessage, "headers">,
  identity: Pick<LocalIdentityService, "authenticate">,
  frontendUrl: string,
): Promise<Caller | null> {
  if (!isOriginAllowed(req, frontendUrl)) return null;
  try {
    return await identity.authenticate(req.headers.cookie);
  } catch {
    return null;
  }
}
