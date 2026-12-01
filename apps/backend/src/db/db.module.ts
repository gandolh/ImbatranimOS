import { Global, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { DbService } from "./db.service";
import { StorageHealthGuard } from "./storage-health.guard";

@Global()
@Module({
  providers: [DbService, { provide: APP_GUARD, useClass: StorageHealthGuard }],
  exports: [DbService],
})
export class DbModule {}
