// People type naira, tonnes and percentages; the system stores kobo, kilograms
// and basis points. The conversion works on the digits of the text, never on a
// JavaScript decimal, so "1,400,000.50" is exactly 140000050 kobo and no
// rounding error can creep in.

export type TypedAmount =
  { ok: true; value: number } | { ok: false; problem: string };

// Commas are optional, but where used they must group thousands.
const AMOUNT_PATTERN = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;

function parseScaled(text: string, places: number): TypedAmount {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: false, problem: "Enter an amount." };
  if (!AMOUNT_PATTERN.test(trimmed)) {
    return { ok: false, problem: "Enter a number, like 1,400,000.50." };
  }
  const digits = trimmed.replaceAll(",", "");
  const point = digits.indexOf(".");
  const whole = point === -1 ? digits : digits.slice(0, point);
  const fraction = point === -1 ? "" : digits.slice(point + 1);
  if (fraction.length > places) {
    return {
      ok: false,
      problem: `Use at most ${places} decimal places.`,
    };
  }
  const value = BigInt(whole + fraction.padEnd(places, "0"));
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { ok: false, problem: "That amount is too large." };
  }
  return { ok: true, value: Number(value) };
}

/** "1,400,000.50" naira to 140000050 kobo. */
export function nairaToKobo(text: string): TypedAmount {
  return parseScaled(text, 2);
}

/** "0.5" tonnes to 500 kilograms. */
export function tonnesToKg(text: string): TypedAmount {
  return parseScaled(text, 3);
}

/** "12.5" percent to 1250 basis points. */
export function percentToBps(text: string): TypedAmount {
  return parseScaled(text, 2);
}
