import { describe, expect, it } from "vitest";
import {
  canChangeReportStatus,
  currentReport,
  REPORT_STATUSES,
  type ReportStatus,
} from "./reports.js";

describe("canChangeReportStatus", () => {
  const allowed: [ReportStatus, ReportStatus][] = [
    ["draft", "in_review"],
    ["in_review", "verified"],
    ["in_review", "draft"],
    ["verified", "published"],
    ["verified", "draft"],
    ["published", "superseded"],
  ];

  it.each(allowed)("allows %s to %s", (from, to) => {
    expect(canChangeReportStatus(from, to)).toBe(true);
  });

  it("refuses every other change", () => {
    for (const from of REPORT_STATUSES) {
      for (const to of REPORT_STATUSES) {
        const isAllowed = allowed.some(([a, b]) => a === from && b === to);
        expect(canChangeReportStatus(from, to)).toBe(isAllowed);
      }
    }
  });
});

describe("currentReport", () => {
  const march = {
    name: "march",
    visitedOn: "2026-03-10",
    publishedAt: new Date("2026-03-11T09:00:00Z"),
  };
  const february = {
    name: "february",
    visitedOn: "2026-02-10",
    publishedAt: new Date("2026-04-01T09:00:00Z"),
  };

  it("is null with nothing published", () => {
    expect(currentReport([])).toBeNull();
  });

  it("keeps the newer visit when an older visit is published later", () => {
    expect(currentReport([march, february])?.name).toBe("march");
    expect(currentReport([february, march])?.name).toBe("march");
  });

  it("breaks a tie on visit date with the report published later", () => {
    const sameDayLater = {
      name: "same day, published later",
      visitedOn: march.visitedOn,
      publishedAt: new Date("2026-03-12T09:00:00Z"),
    };
    expect(currentReport([sameDayLater, march])?.name).toBe(sameDayLater.name);
    expect(currentReport([march, sameDayLater])?.name).toBe(sameDayLater.name);
  });
});
