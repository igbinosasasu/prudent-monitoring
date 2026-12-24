import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { runAlone } from "../advisory-lock";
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
   * Checks every active transaction; null when another instance holds the
   * lock or the run itself failed.
   */
  async runOnce(): Promise<{ checked: number; failed: number } | null> {
    try {
      return await runAlone(this.connection.db, RISK_CHECK_LOCK, (tx) =>
        this.risks.evaluateActive(tx),
      );
    } catch (error) {
      // The API keeps serving; the next run tries again.
      this.logger.error(
        `Risk check run failed: ${error instanceof Error ? error.stack : String(error)}`,
      );
      return null;
    }
  }
}
