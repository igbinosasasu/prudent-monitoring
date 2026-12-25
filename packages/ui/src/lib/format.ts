const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** "2026-12-24" as "24 Dec 2026", read from the text so no time zone shifts it. */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${Number(day)} ${MONTHS[Number(month) - 1] ?? ""} ${year}`;
}

/** "2026-11-30" as "Nov 2026", for monthly figures. */
export function formatMonth(isoDate: string): string {
  const [year, month] = isoDate.split("-");
  return `${MONTHS[Number(month) - 1] ?? ""} ${year}`;
}

/** Whole kilograms as tonnes, "500,000" kg as "500 t" and 500 kg as "0.5 t". */
export function formatTonnes(kg: number): string {
  const whole = Math.trunc(kg / 1000).toLocaleString("en-NG");
  const fraction = String(kg % 1000)
    .padStart(3, "0")
    .replace(/0+$/, "");
  return `${whole}${fraction ? `.${fraction}` : ""} t`;
}

/** Basis points as a percentage, 1250 as "12.5%". */
export function formatPercent(bps: number): string {
  const sign = bps < 0 ? "-" : "";
  const size = Math.abs(bps);
  const fraction = String(size % 100)
    .padStart(2, "0")
    .replace(/0+$/, "");
  return `${sign}${Math.trunc(size / 100)}${fraction ? `.${fraction}` : ""}%`;
}

/** Cover kept as hundredths, 140 as "1.40". */
export function formatCover(hundredths: number): string {
  return `${Math.trunc(hundredths / 100)}.${String(hundredths % 100).padStart(2, "0")}`;
}

/** Bytes as "512 KB" or "3.4 MB", for file sizes. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(Math.round((bytes / (1024 * 1024)) * 10) / 10).toString()} MB`;
}

const SCALES = [
  { size: 1_000_000_000n, word: "billion" },
  { size: 1_000_000n, word: "million" },
  { size: 1_000n, word: "thousand" },
] as const;

/**
 * An amount read aloud, to check a long number at a glance: "₦5 million",
 * "₦5.25 million", "₦250 thousand", or the plain amount under ₦1,000.
 * At most two decimals, truncated so it never overstates.
 */
export function formatNairaWords(kobo: number): string {
  const naira = BigInt(Math.trunc(kobo / 100));
  const scale = SCALES.find(({ size }) => naira >= size);
  if (!scale) return `₦${naira.toString()}`;
  const hundredths = (naira * 100n) / scale.size;
  const whole = hundredths / 100n;
  const fraction = (hundredths % 100n)
    .toString()
    .padStart(2, "0")
    .replace(/0+$/, "");
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `₦${grouped}${fraction ? `.${fraction}` : ""} ${scale.word}`;
}
