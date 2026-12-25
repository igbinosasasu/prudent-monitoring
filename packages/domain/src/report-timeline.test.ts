import { describe, expect, it } from "vitest";
import { reportTimeline, submissionRound } from "./report-timeline.js";

const trail = [
  { action: "report.created", version: 1 },
  { action: "evidence.added", version: 1 },
  { action: "report.submitted", version: 1 },
  { action: "report.sent_back", version: 1 },
  { action: "report.submitted", version: 1 },
  { action: "report.verified", version: 1 },
  { action: "report.published", version: 1 },
  { action: "report.amendment_started", version: 2 },
  { action: "report.submitted", version: 2 },
];

describe("reportTimeline", () => {
  it("names each step and counts the rounds of each version", () => {
    expect(
      reportTimeline(trail).map(({ kind, version, round }) => [
        kind,
        version,
        round,
      ]),
    ).toEqual([
      ["created", 1, null],
      ["submitted", 1, 1],
      ["sent_back", 1, 1],
      ["resubmitted", 1, 2],
      ["verified", 1, 2],
      ["published", 1, 2],
      ["amendment_started", 2, null],
      ["submitted", 2, 1],
    ]);
  });

  it("keeps the fields it was given", () => {
    const [first] = reportTimeline([
      { action: "report.created", version: 1, note: "kept" },
    ]);
    expect(first).toMatchObject({ note: "kept", kind: "created" });
  });
});

describe("submissionRound", () => {
  it("counts the submissions of one version only", () => {
    expect(submissionRound(trail, 1)).toBe(2);
    expect(submissionRound(trail, 2)).toBe(1);
    expect(submissionRound(trail, 3)).toBe(0);
  });
});
