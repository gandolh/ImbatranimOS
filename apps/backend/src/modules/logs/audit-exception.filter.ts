import { ArgumentsHost, Catch, HttpException, HttpStatus } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import type { Request } from "express";
import { LogService } from "./log.service";

@Catch()
export class AuditExceptionFilter extends BaseExceptionFilter {
  constructor(private readonly logs: LogService) {
    super();
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    if (status >= 500) {
      const req = host.switchToHttp().getRequest<Request>();
      const path = loggablePath(req.url);
      this.logs.record("error", "server.error", `${req.method} ${path} failed`, {
        status,
        method: req.method,
        path,
        error: exception instanceof Error ? exception : String(exception),
      });
    }
    super.catch(exception, host);
  }
}

export function loggablePath(url: string): string {
  return url.split("?")[0];
}
