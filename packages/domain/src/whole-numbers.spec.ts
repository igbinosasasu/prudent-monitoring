import { describe, expect, it } from "vitest";
import { requirePositive } from "./whole-numbers.js";

describe("requirePositive", () => {
  it("names the value it refused", () => {
    expect(() => requirePositive(-5, "Planned volume")).toThrow(
      "Planned volume must be above zero, received -5",
    );
  });
});
