import { describe, expect, it } from "vitest";
import { isCalendarDate, lagosToday } from "./lagos-date.js";

describe("lagosToday", () => {
  it("is already tomorrow in Lagos at 23:30 UTC", () => {
    expect(lagosToday(new Date("2026-03-31T23:30:00Z"))).toBe("2026-04-01");
  });

  it("is still today in Lagos at 22:30 UTC", () => {
    expect(lagosToday(new Date("2026-03-31T22:30:00Z"))).toBe("2026-03-31");
  });
});

describe("isCalendarDate", () => {
  it("accepts real days, including 29 February in a leap year", () => {
    expect(isCalendarDate("2026-12-24")).toBe(true);
    expect(isCalendarDate("2028-02-29")).toBe(true);
  });

  it("refuses days that do not exist and other formats", () => {
    for (const text of [
      "2026-02-29",
      "2026-02-30",
      "2026-13-01",
      "24/12/2026",
      "2026-1-01",
    ]) {
      expect(isCalendarDate(text)).toBe(false);
    }
  });
});
