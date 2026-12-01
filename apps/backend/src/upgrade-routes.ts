import { Global, Injectable, Module } from "@nestjs/common";
import type { IncomingMessage } from "http";
import type { Duplex } from "stream";

export interface UpgradeRoute {
  matches(path: string): boolean;
  handle(req: IncomingMessage, socket: Duplex, head: Buffer): void;
}

@Injectable()
export class UpgradeRoutes {
  private readonly routes = new Set<UpgradeRoute>();

  register(route: UpgradeRoute): () => void {
    this.routes.add(route);
    return () => this.routes.delete(route);
  }

  find(url: string | undefined): UpgradeRoute | undefined {
    if (!url) return undefined;
    const path = url.split("?", 1)[0];
    for (const route of this.routes) {
      if (route.matches(path)) return route;
    }
    return undefined;
  }
}

@Global()
@Module({ providers: [UpgradeRoutes], exports: [UpgradeRoutes] })
export class UpgradeRoutesModule {}
