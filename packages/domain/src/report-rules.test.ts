import { describe, expect, it } from "vitest";
import { reportProblems } from "./report-rules.js";

const report = {
  visitedOn: "2027-03-15",
  procuredVolumeKg: 80_000,
  soldVolumeKg: 0,
  completions: [{ milestoneId: "m1", completedOn: "2027-03-10" }],
};

describe("reportProblems", () => {
  it("accepts a visit that has happened", () => {
    expect(reportProblems(report, "2027-03-15")).toEqual([]);
  });

  it("refuses a visit in the future and a completion after the visit", () => {
    expect(
      reportProblems(
        {
          ...report,
          completions: [{ milestoneId: "m1", completedOn: "2027-03-16" }],
        },
        "2027-03-14",
      ),
    ).toEqual([
      { path: "visitedOn", problem: "The visit date cannot be in the future." },
      {
        path: "milestones.0.completedOn",
        problem: "A completion date cannot be after the visit.",
      },
    ]);
  });

  it("refuses sales above procurement, repeated milestones and unreal dates", () => {
    expect(
      reportProblems(
        {
          visitedOn: "2027-02-30",
          procuredVolumeKg: 1,
          soldVolumeKg: 2,
          completions: [
            { milestoneId: "m1", completedOn: "2027-03-01" },
            { milestoneId: "m1", completedOn: "x" },
          ],
        },
        "2027-04-01",
      ),
    ).toEqual([
      { path: "visitedOn", problem: "Enter a real date." },
      { path: "soldVolumeKg", problem: "Sold cannot be more than procured." },
      {
        path: "milestones.1.milestoneId",
        problem: "This milestone is already listed.",
      },
      { path: "milestones.1.completedOn", problem: "Enter a real date." },
    ]);
  });
});
