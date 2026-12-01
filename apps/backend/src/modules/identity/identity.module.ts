import { Global, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

import { AppIdentityGuard } from "../app-identity/app-identity.guard";
import { AppTokens } from "../app-identity/app-tokens";
import { LocalIdentityController } from "../local-identity/local-identity.controller";
import { LocalIdentityService } from "../local-identity/local-identity.service";
import { SessionGuard } from "./identity.guard";
import { MeController } from "./me.controller";

@Global()
@Module({
  controllers: [MeController, LocalIdentityController],
  providers: [
    LocalIdentityService,
    AppTokens,
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: AppIdentityGuard },
  ],
  exports: [LocalIdentityService, AppTokens],
})
export class IdentityModule {}
