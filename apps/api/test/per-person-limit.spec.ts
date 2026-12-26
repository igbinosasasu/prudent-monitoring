import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import type { ThrottlerLimitDetail } from "@nestjs/throttler";
import { describe, expect, it } from "vitest";
import { perPersonLimits } from "../dist/access/per-person-limit.js";

const { getTracker, errorMessage } = perPersonLimits;

function contextWith(accessScope?: object) {
  const request = { ip: "203.0.113.9", accessScope };
  return { request, context: new ExecutionContextHost([request, {}]) };
}

function detail(timeToBlockExpire: number): ThrottlerLimitDetail {
  return {
    ttl: 60_000,
    limit: 5,
    key: "key",
    tracker: "user-1",
    totalHits: 6,
    timeToExpire: timeToBlockExpire,
    isBlocked: true,
    timeToBlockExpire,
  };
}

describe("per-person limits", () => {
  it("counts by the signed-in person, not the address", async () => {
    const { request, context } = contextWith({
      party: "prudent",
      userId: "user-1",
      role: "prudent_analyst",
    });
    expect(await getTracker(request, context)).toBe("user-1");
  });

  it("refuses a limited route that does not say who may use it", () => {
    const { request, context } = contextWith();
    expect(() => getTracker(request, context)).toThrow(
      "A limited route must also say which roles may use it",
    );
  });

  it("says how long to wait, in words", () => {
    const { context } = contextWith();
    expect(errorMessage(context, detail(42))).toBe(
      "You have done this too many times in a minute. Try again in 42 seconds.",
    );
    expect(errorMessage(context, detail(1))).toBe(
      "You have done this too many times in a minute. Try again in 1 second.",
    );
  });
});
