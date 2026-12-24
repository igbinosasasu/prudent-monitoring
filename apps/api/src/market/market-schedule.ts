import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import type { AppConfig } from "../config";
import { APP_CONFIG } from "../tokens";
import { MarketRefresh } from "./market-refresh";

/**
 * Refreshes prices when the API starts and then hourly, in the background, so
 * no page ever waits for an outside service. Each run fetches only what is
 * more than a day old.
 */
@Injectable()
export class MarketSchedule
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(MarketSchedule.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly refresh: MarketRefresh,
  ) {}

  onApplicationBootstrap(): void {
    const interval = this.config.marketRefreshIntervalMs;
    if (interval === null) return;
    void this.runOnce();
    this.timer = setInterval(() => void this.runOnce(), interval);
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async runOnce(): Promise<void> {
    try {
      await this.refresh.run(false);
    } catch (error) {
      // The API keeps serving with the prices it has; the next run tries again.
      this.logger.error(
        `Price refresh run failed: ${error instanceof Error ? error.stack : String(error)}`,
      );
    }
  }
}
