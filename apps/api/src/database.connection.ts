import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { createDatabase, type Database } from "@prudent/db";
import type { AppConfig } from "./config";
import { APP_CONFIG } from "./tokens";

@Injectable()
export class DatabaseConnection implements OnApplicationShutdown {
  readonly db: Database;
  private readonly pool: ReturnType<typeof createDatabase>["pool"];
  private readonly logger = new Logger(DatabaseConnection.name);

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    // The pool connects on first query, so building the app (as Nestia does
    // to read routes) never touches the database.
    const { db, pool } = createDatabase(
      config.databaseUrl,
      config.databaseLimits ?? undefined,
    );
    // A connection resting in the pool can drop, as when the database
    // restarts. With no listener, pg's error event would end the process; the
    // pool discards that connection and opens a new one on the next query.
    pool.on("error", (error) => {
      this.logger.error(`Idle database connection failed: ${error.message}`);
    });
    this.db = db;
    this.pool = pool;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
