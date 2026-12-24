import { HealthController } from "./health.controller";

describe("HealthController", () => {
  it("reports status ok", () => {
    expect(new HealthController().read()).toEqual({ status: "ok" });
  });
});
