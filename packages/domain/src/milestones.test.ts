import { describe, expect, it } from "vitest";
import { milestoneCompletedOn, milestoneState } from "./milestones.js";

describe("milestoneCompletedOn", () => {
  it("is null when no published report records it", () => {
    expect(milestoneCompletedOn([])).toBeNull();
  });

  it("takes the earliest published completion", () => {
    expect(
      milestoneCompletedOn(["2026-05-03", "2026-04-20", "2026-06-01"]),
    ).toBe("2026-04-20");
  });
});

describe("milestoneState", () => {
  it("is completed once a published report records it, even after the due date", () => {
    expect(milestoneState("2026-04-01", "2026-04-20", "2026-12-24")).toBe(
      "completed",
    );
  });

  it("is upcoming until the end of its due date", () => {
    expect(milestoneState("2026-12-24", null, "2026-12-24")).toBe("upcoming");
  });

  it("is overdue the day after its due date", () => {
    expect(milestoneState("2026-12-23", null, "2026-12-24")).toBe("overdue");
  });
});
