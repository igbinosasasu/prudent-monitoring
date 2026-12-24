// Every date rule (overdue milestones, stale prices) is judged on the calendar
// in Nigeria, whatever time zone the server runs in.
const LAGOS_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Lagos",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in Lagos as YYYY-MM-DD. */
export function lagosToday(now: Date): string {
  return LAGOS_DATE.format(now);
}

/** True when text is YYYY-MM-DD and that day exists, so 2026-02-30 is not. */
export function isCalendarDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}
