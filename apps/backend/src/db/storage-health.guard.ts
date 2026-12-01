import { CanActivate, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { DbService } from "./db.service";

@Injectable()
export class StorageHealthGuard implements CanActivate {
  constructor(private readonly db: DbService) {}

  canActivate(): boolean {
    if (this.db.migrationFailure) {
      throw new ServiceUnavailableException(`System storage needs attention: ${this.db.migrationFailure}`);
    }
    return true;
  }
}
