import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { resolve } from "path";

import type { Env } from "../../config/env.schema";
import { DbService } from "../../db/db.service";
import { loadCatalog } from "../marketplace/catalog";
import { isUrlAppId } from "../marketplace/source-url";
import { installGroupOf } from "./install-group";

@Injectable()
export class InstalledApps {
  private readonly leaving = new Map<string, number>();

  constructor(
    private readonly dbs: DbService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  catalogAppIds(): Set<string> {
    const { descriptors } = loadCatalog(resolve(this.config.get("MARKETPLACE_DIR")), {
      allowLocalRepos: this.config.get("MARKETPLACE_ALLOW_LOCAL_REPOS"),
    });
    return new Set([...descriptors.values()].flatMap((d) => d.apps.map((a) => a.id)));
  }

  isUninstalledCatalogApp(appId: string): boolean {
    return this.catalogAppIds().has(appId) && installGroupOf(this.dbs, appId) === null;
  }

  isUninstalledUrlApp(appId: string): boolean {
    return isUrlAppId(appId) && installGroupOf(this.dbs, appId) === null;
  }

  isGone(appId: string): boolean {
    return this.leaving.has(appId) || this.isUninstalledUrlApp(appId) || this.isUninstalledCatalogApp(appId);
  }

  async whileLeaving<T>(appIds: readonly string[], work: () => Promise<T>): Promise<T> {
    for (const id of appIds) this.leaving.set(id, (this.leaving.get(id) ?? 0) + 1);
    try {
      return await work();
    } finally {
      for (const id of appIds) {
        const held = (this.leaving.get(id) ?? 1) - 1;
        if (held > 0) this.leaving.set(id, held);
        else this.leaving.delete(id);
      }
    }
  }
}
