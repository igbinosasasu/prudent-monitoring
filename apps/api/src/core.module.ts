import { Global, Module, type DynamicModule } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { AccessGuard } from "./access/access.guard";
import { perPersonLimits } from "./access/per-person-limit";
import { AuditService } from "./audit/audit.service";
import { createAuth } from "./auth/auth";
import type { AppConfig } from "./config";
import { DatabaseConnection } from "./database.connection";
import { ErrorFilter } from "./http/error.filter";
import { createStorage } from "@prudent/storage";
import { APP_CONFIG, AUTH, EVIDENCE_STORAGE } from "./tokens";

// What every feature module needs: settings, the database, auth, audit,
// evidence storage and per-person limits, plus the guard and error filter that
// apply to every route.
@Global()
@Module({})
export class CoreModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: CoreModule,
      imports: [ThrottlerModule.forRoot(perPersonLimits)],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        DatabaseConnection,
        AuditService,
        {
          provide: AUTH,
          inject: [DatabaseConnection, AuditService],
          useFactory: (connection: DatabaseConnection, audit: AuditService) =>
            createAuth(config, connection.db, audit),
        },
        { provide: EVIDENCE_STORAGE, useValue: createStorage(config.storage) },
        { provide: APP_GUARD, useClass: AccessGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
      exports: [
        APP_CONFIG,
        DatabaseConnection,
        AuditService,
        AUTH,
        EVIDENCE_STORAGE,
      ],
    };
  }
}
