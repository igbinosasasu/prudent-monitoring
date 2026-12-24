export type MoneyStyle = "summary" | "detail";

const KOBO_PER_NAIRA = 100;
const NAIRA_PER_MILLION = 1_000_000;

const wholeNaira = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const nairaWithKobo = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const millions = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

// Kobo is the stored unit, so callers never divide by hand. The unit is kept
// apart so a summary figure can render its "m" smaller and muted.
export function splitNairaSummary(kobo: number): {
  amount: string;
  unit: string;
} {
  const sign = kobo < 0 ? "-" : "";
  const naira = Math.abs(kobo) / KOBO_PER_NAIRA;
  if (naira < NAIRA_PER_MILLION) {
    return { amount: formatNaira(kobo, "detail"), unit: "" };
  }
  return {
    amount: `${sign}₦${millions.format(naira / NAIRA_PER_MILLION)}`,
    unit: "m",
  };
}

export function formatNaira(kobo: number, style: MoneyStyle): string {
  if (style === "summary") {
    const { amount, unit } = splitNairaSummary(kobo);
    return amount + unit;
  }
  const sign = kobo < 0 ? "-" : "";
  const absoluteKobo = Math.abs(kobo);
  const figure =
    absoluteKobo % KOBO_PER_NAIRA === 0
      ? wholeNaira.format(absoluteKobo / KOBO_PER_NAIRA)
      : nairaWithKobo.format(absoluteKobo / KOBO_PER_NAIRA);
  return `${sign}₦${figure}`;
}
