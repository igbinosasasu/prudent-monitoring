import { describe, expect, it } from "vitest";
import { formatNaira } from "./money";

const kobo = (naira: number) => naira * 100;

describe("formatNaira", () => {
  it("shows a summary amount of 130000000 naira as ₦130m", () => {
    expect(formatNaira(kobo(130_000_000), "summary")).toBe("₦130m");
  });

  it("shows a detail amount of 130000000 naira as ₦130,000,000", () => {
    expect(formatNaira(kobo(130_000_000), "detail")).toBe("₦130,000,000");
  });

  it("formats 47600000 naira as ₦47.6m", () => {
    expect(formatNaira(kobo(47_600_000), "summary")).toBe("₦47.6m");
  });

  it("shows a summary amount below one million naira in full", () => {
    expect(formatNaira(kobo(950_000), "summary")).toBe("₦950,000");
  });
});
