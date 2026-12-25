import { describe, expect, it } from "vitest";
import { formatAmountInput } from "./amount-input";

/** Types each character at the caret, as a person would. */
function typeOut(characters: string, places = 2) {
  let state = { text: "", caret: 0 };
  for (const character of characters) {
    const raw =
      state.text.slice(0, state.caret) +
      character +
      state.text.slice(state.caret);
    state = formatAmountInput(raw, state.caret + 1, places);
  }
  return state;
}

describe("formatAmountInput", () => {
  it('turns "5000000.50" typed or "₦5,000,000.50" pasted into 5,000,000.50', () => {
    expect(typeOut("5000000.50")).toEqual({ text: "5,000,000.50", caret: 12 });
    expect(formatAmountInput("₦5,000,000.50", 13, 2)).toEqual({
      text: "5,000,000.50",
      caret: 12,
    });
  });

  it("keeps the caret after the same digit when typing in the middle", () => {
    // 1,000|,000 then type 5: the caret stays after the 5.
    expect(formatAmountInput("1,0005,000", 6, 2)).toEqual({
      text: "10,005,000",
      caret: 6,
    });
  });

  it("keeps the caret in place when a digit is deleted", () => {
    // Delete the 2 from 1,234,567 with the caret after it.
    expect(formatAmountInput("1,34,567", 2, 2)).toEqual({
      text: "134,567",
      caret: 1,
    });
  });

  it("drops a second point, extra decimals and anything not a digit", () => {
    expect(formatAmountInput("12.3.45", 7, 2).text).toBe("12.34");
    expect(formatAmountInput("abc", 3, 2)).toEqual({ text: "", caret: 0 });
    expect(formatAmountInput("1.5", 3, 0).text).toBe("15");
    expect(formatAmountInput(".5", 2, 2).text).toBe(".5");
  });
});
