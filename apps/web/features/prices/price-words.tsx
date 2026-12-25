import { formatDate } from "@prudent/ui/lib/format";
import type { CurrentPrice } from "./prices-queries";

const DATE_AND_TIME = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
});

/** "24 Dec 2026, 23:40" in Lagos. */
export function formatMoment(iso: string): string {
  return DATE_AND_TIME.format(new Date(iso));
}

export function formatAge(days: number): string {
  if (days <= 0) return "from today";
  return days === 1 ? "1 day old" : `${days} days old`;
}

/** Minor units in the source's own currency: 44517 USD as "USD 445.17". */
export function formatSourceAmount(amountMinor: number, currency: string) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    currencyDisplay: "code",
  }).format(amountMinor / 100);
}

/** A stored rate such as "1398.91711" as "₦1,398.91711", digits untouched. */
export function formatRate(nairaPerUnit: string): string {
  const [whole = "", fraction] = nairaPerUnit.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `₦${grouped}${fraction ? `.${fraction}` : ""}`;
}

/** Why a price is out of date, in words; null when it is not. */
export function outOfDateNotice(price: CurrentPrice): string | null {
  if (!price.outOfDate) return null;
  const limit = `Prices older than ${price.staleAfterDays} days are out of date.`;
  if (price.ageDays > price.staleAfterDays) {
    return `This price is from ${formatDate(price.observedOn)}, ${price.ageDays} days ago. ${limit}`;
  }
  return `The exchange rate is from ${formatDate(price.rate?.observedOn ?? price.observedOn)}, so the naira figure is out of date. ${limit}`;
}

/** The link ExchangeRate-API's terms ask for wherever its rate is used. */
export function RateAttribution() {
  return (
    <a
      href="https://www.exchangerate-api.com"
      target="_blank"
      rel="noreferrer"
      className="-my-2.5 py-2.5 text-caption text-brand underline-offset-4 hover:underline"
    >
      Rates By Exchange Rate API
    </a>
  );
}
