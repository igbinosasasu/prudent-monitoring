import { Inject, Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { createDatabase, type Database } from "@prudent/db";
import type { AppConfig } from "./config";
import { APP_CONFIG } from "./tokens";

@Injectable()
export class DatabaseConnection implements OnApplicationShutdown {
  readonly db: Database;
  private readonly pool: ReturnType<typeof createDatabase>["pool"];

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    // The pool connects on first query, so building the app (as Nestia does
    // to read routes) never touches the database.
    const { db, pool } = createDatabase(config.databaseUrl);
    this.db = db;
    this.pool = pool;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
