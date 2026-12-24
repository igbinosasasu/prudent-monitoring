import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { transactions } from "@prudent/db";
import { eq, sql } from "drizzle-orm";
import type { AppConfig } from "../config";
import { DatabaseConnection } from "../database.connection";
import { APP_CONFIG } from "../tokens";
import { RisksService } from "./risks.service";

// Any fixed number works; it only has to be the same in every API instance.
const RISK_CHECK_LOCK = 7_301_001;

/**
 * Overdue milestones appear because time passes, so risks are re-checked when
 * the API starts and then on a timer, not only when someone acts.
 */
@Injectable()
export class RiskSchedule
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(RiskSchedule.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly connection: DatabaseConnection,
    private readonly risks: RisksService,
  ) {}

  onApplicationBootstrap(): void {
    const interval = this.config.riskCheckIntervalMs;
    if (interval === null) return;
    void this.runOnce();
    this.timer = setInterval(() => void this.runOnce(), interval);
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * Checks every active transaction, each in its own database transaction, so
   * one failure is logged and the rest still run. Returns how many were
   * checked and how many failed; null when another instance holds the lock.
   */
  async runOnce(): Promise<{ checked: number; failed: number } | null> {
    try {
      return await this.connection.db.transaction(async (tx) => {
        // Held until this transaction ends; a second instance skips the run.
        const { rows } = await tx.execute<{ locked: boolean }>(
          sql`select pg_try_advisory_xact_lock(${RISK_CHECK_LOCK}) as locked`,
        );
        if (!rows[0]?.locked) return null;
        const active = await tx
          .select({ id: transactions.id, reference: transactions.reference })
          .from(transactions)
          .where(eq(transactions.status, "active"));
        let failed = 0;
        for (const transaction of active) {
          try {
            await this.connection.db.transaction((own) =>
              this.risks.evaluate(own, transaction.id),
            );
          } catch (error) {
            failed += 1;
            this.logger.error(
              `Risk check failed for ${transaction.reference}: ${error instanceof Error ? error.stack : String(error)}`,
            );
          }
        }
        return { checked: active.length, failed };
      });
    } catch (error) {
      // The API keeps serving; the next run tries again.
      this.logger.error(
        `Risk check run failed: ${error instanceof Error ? error.stack : String(error)}`,
      );
      return null;
    }
  }
}
