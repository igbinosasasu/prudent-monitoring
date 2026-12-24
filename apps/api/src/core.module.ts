import { Global, Module, type DynamicModule } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { AccessGuard } from "./access/access.guard";
import { AuditService } from "./audit/audit.service";
import { createAuth } from "./auth/auth";
import type { AppConfig } from "./config";
import { DatabaseConnection } from "./database.connection";
import { ErrorFilter } from "./http/error.filter";
import { APP_CONFIG, AUTH } from "./tokens";

// What every feature module needs: settings, the database, auth and audit,
// plus the guard and error filter that apply to every route.
@Global()
@Module({})
export class CoreModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: CoreModule,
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
        { provide: APP_GUARD, useClass: AccessGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
      exports: [APP_CONFIG, DatabaseConnection, AuditService, AUTH],
    };
  }
}
