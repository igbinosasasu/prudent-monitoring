import { TypedRoute } from "@nestia/core";
import {
  Controller,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Public } from "../access/access.decorators";
import { HealthRepository } from "./health.repository";
import type { HealthStatus } from "./health.status";

// Railway waits on this check before sending traffic to a new deploy, so it
// must answer quickly. The pool may wait up to its own 10 s to connect, so the
// whole check, connecting included, races this timer.
const HEALTH_CHECK_MS = 2_000;

@Controller("health")
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly health: HealthRepository) {}

  /**
   * Says whether the API and its database are up, open to anyone.
   *
   * Answers 503 when the database does not reply within 2 seconds.
   *
   * @tag Health
   */
  @Public()
  @TypedRoute.Get()
  async read(): Promise<HealthStatus> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`no reply within ${HEALTH_CHECK_MS} ms`));
      }, HEALTH_CHECK_MS);
    });
    try {
      await Promise.race([this.health.ping(), timeout]);
    } catch (error) {
      this.logger.error(
        `Database check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException("The database cannot be reached.");
    } finally {
      clearTimeout(timer);
    }
    return { status: "ok" };
  }
}
