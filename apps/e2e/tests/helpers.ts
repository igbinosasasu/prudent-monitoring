import { expect, type Browser, type Page } from "@playwright/test";
import { E2E } from "../environment";

/** A fresh browser session signed in through the sign-in page. */
export async function signedIn(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, email);
  return page;
}

export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(E2E.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/(prudent|investor|investee)(\/|$)/);
}

/** Opens a shared select by its label and picks an option. */
export async function choose(page: Page, label: string, option: string) {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

/** Types into a search field and picks the match whose name starts the option. */
export async function search(
  page: Page,
  label: string,
  text: string,
  name: string,
) {
  await page.getByLabel(label, { exact: true }).fill(text);
  await page
    .getByRole("option", { name: new RegExp(`^${name}`) })
    .first()
    .click();
}

/** Picks YYYY-MM-DD in a shared date field, through its month and year lists. */
export async function pickDate(page: Page, label: string, isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const dialogs = page.getByRole("dialog");
  // Inside a modal the calendar is the second dialog, so count them.
  const before = await dialogs.count();
  await page.getByLabel(label, { exact: true }).click();
  await expect(dialogs).toHaveCount(before + 1);
  const calendar = dialogs.last();
  const lists = calendar.locator("select");
  // The year first: which months can be chosen depends on it.
  await lists.nth(1).selectOption(String(year));
  await lists.nth(0).selectOption(String((month ?? 1) - 1));
  await calendar
    .locator("td:not([data-outside]) button")
    .getByText(String(day), { exact: true })
    .click();
  await expect(dialogs).toHaveCount(before);
}

/** Lagos calendar dates relative to today, as the API counts them. */
export function lagosDate(daysFromToday: number): string {
  const lagos = new Date(Date.now() + 60 * 60 * 1000);
  lagos.setUTCDate(lagos.getUTCDate() + daysFromToday);
  return lagos.toISOString().slice(0, 10);
}

/** A YYYY-MM-DD date as the app writes it, "25 Dec 2026". */
export function formatLagos(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  const months = [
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
  return `${Number(day)} ${months[Number(month) - 1] ?? ""} ${year}`;
}
