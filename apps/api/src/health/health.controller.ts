import { TypedRoute } from "@nestia/core";
import { Controller } from "@nestjs/common";
import { Public } from "../access/access.decorators";
import type { HealthStatus } from "./health.status";

@Controller("health")
export class HealthController {
  @Public()
  @TypedRoute.Get()
  read(): HealthStatus {
    return { status: "ok" };
  }
}
