import { fromBig, toBig } from "./whole-numbers.js";

// A source publishes decimals such as 445.171479476899 and rates such as
// 1365.123456. Both are read from their digits, never as JavaScript decimals,
// so the stored figure and every conversion are exact.

/** Rates are stored with at most this many decimal places. */
const RATE_DECIMAL_PLACES = 8;
const RATE_SCALE = 10n ** BigInt(RATE_DECIMAL_PLACES);
const DECIMAL = /^(\d+)(?:\.(\d+))?$/;
const DAY_MS = 86_400_000;

/**
 * A positive decimal as a whole number of `places` decimal places, rounded to
 * the nearest with halves going up: "445.175" at 2 places is 44518. Null when
 * the text is not a plain decimal or rounds to zero, so a bad figure can never
 * become a price.
 */
export function decimalToScaled(text: string, places: number): number | null {
  const match = DECIMAL.exec(text);
  if (!match) return null;
  const [, whole = "", fraction = ""] = match;
  const kept = BigInt(whole + fraction.slice(0, places).padEnd(places, "0"));
  const roundsUp = (fraction[places] ?? "0") >= "5";
  const value = kept + (roundsUp ? 1n : 0n);
  if (value <= 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(value);
}

/**
 * A rate as the text that is stored: up to eight decimal places, rounded half
 * up past that. Null when it is not a positive decimal.
 */
export function rateText(text: string): string | null {
  const scaled = decimalToScaled(text, RATE_DECIMAL_PLACES);
  if (scaled === null) return null;
  const big = BigInt(scaled);
  const fraction = (big % RATE_SCALE)
    .toString()
    .padStart(RATE_DECIMAL_PLACES, "0")
    .replace(/0+$/, "");
  const whole = (big / RATE_SCALE).toString();
  return fraction === "" ? whole : `${whole}.${fraction}`;
}

/**
 * Minor units of a currency to kobo at a rate in naira per unit. US cents
 * times naira per dollar is kobo, because both sides are hundredths. Rounded
 * to the nearest kobo, halves up.
 */
export function minorUnitsToKobo(amountMinor: number, rate: string): number {
  const scaledRate = decimalToScaled(rate, RATE_DECIMAL_PLACES);
  if (scaledRate === null) throw new RangeError(`Invalid rate ${rate}`);
  const product = toBig(amountMinor) * BigInt(scaledRate);
  return fromBig((product + RATE_SCALE / 2n) / RATE_SCALE);
}

/** Whole days from one calendar date to another; negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );
}

/** Out of date once more than `staleAfterDays` have passed since the date. */
export function isOutOfDate(
  observedOn: string,
  today: string,
  staleAfterDays: number,
): boolean {
  return daysBetween(observedOn, today) > staleAfterDays;
}

/** The last day of a month given as year and month number, YYYY-MM-DD. */
export function lastDayOfMonth(year: number, month: number): string {
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/**
 * Today's price against the procurement price: per tonne and in basis points
 * of the procurement price, rounded towards zero. An estimate, because the
 * stock is sold later and not at today's price.
 */
export function estimatedMargin(
  currentKoboPerTonne: number,
  procurementKoboPerTonne: number,
): { koboPerTonne: number; bps: number } {
  const procurement = toBig(procurementKoboPerTonne);
  if (procurement <= 0n) {
    throw new RangeError("The procurement price must be above zero");
  }
  const margin = toBig(currentKoboPerTonne) - procurement;
  return {
    koboPerTonne: fromBig(margin),
    bps: fromBig((margin * 10_000n) / procurement),
  };
}

/**
 * How far today's price can fall, in basis points of it, before it reaches
 * the break-even price. Rounded down, so the room is never overstated;
 * negative when the price is already below break-even.
 */
export function roomAboveBreakEvenBps(
  currentKoboPerTonne: number,
  breakEvenKoboPerTonne: number,
): number {
  const current = toBig(currentKoboPerTonne);
  if (current <= 0n) throw new RangeError("The price must be above zero");
  const room = (current - toBig(breakEvenKoboPerTonne)) * 10_000n;
  // BigInt division rounds towards zero; a negative room rounds down instead.
  const bps = room / current;
  return fromBig(room < 0n && room % current !== 0n ? bps - 1n : bps);
}
