import { expect, test, type Page } from "@playwright/test";
import { as, idOf } from "./helpers";

/**
 * How far a page moves while it loads, as the browser scores it (layout
 * shift; Google calls under 0.1 good). Moves just after a click do not count.
 * A fresh page each time, so one observer counts one load.
 */
const LAYOUT_SHIFT_OBSERVER = `
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue;
      const root = document.documentElement;
      root.dataset.layoutShift = String(
        Number(root.dataset.layoutShift ?? 0) + entry.value,
      );
    }
  }).observe({ type: "layout-shift", buffered: true });
`;

async function layoutShift(
  signedInPage: Page,
  path: string,
  width: number,
): Promise<number> {
  const page = await signedInPage.context().newPage();
  await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
  // Runs in the browser before the page's own scripts, so it sees every move.
  await page.addInitScript({ content: LAYOUT_SHIFT_OBSERVER });
  await page.goto(path, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  const score = Number(
    await page.evaluate("document.documentElement.dataset.layoutShift ?? 0"),
  );
  await page.close();
  return score;
}

// The demo Alpha deal and its latest published report, read only.
test("pages do not move while loading, on phone and desktop", async ({
  browser,
}) => {
  const analyst = await as(browser, "analyst");
  const alpha = await idOf(
    analyst,
    "/api/transactions",
    "Alpha sesame, harvest season",
  );
  const latest = await idOf(
    analyst,
    `/api/transactions/${alpha}/reports`,
    "Kano warehouse visit",
  );
  const transaction = `/prudent/transactions/${alpha}`;
  for (const width of [1440, 390]) {
    for (const path of [
      transaction,
      `${transaction}?tab=market`,
      `${transaction}/reports/${latest}`,
    ]) {
      expect(
        await layoutShift(analyst, path, width),
        `${path} at ${width}px`,
      ).toBeLessThan(0.01);
    }
  }
});
