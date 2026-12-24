import { TypedRoute } from "@nestia/core";
import { Controller } from "@nestjs/common";
import type { HealthStatus } from "./health.status";

@Controller("health")
export class HealthController {
  @TypedRoute.Get()
  read(): HealthStatus {
    return { status: "ok" };
  }
}
