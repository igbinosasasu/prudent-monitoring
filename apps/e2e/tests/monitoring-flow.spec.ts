import { expect, test, type Page } from "@playwright/test";
import {
  choose,
  formatLagos,
  lagosDate,
  pickDate,
  search,
  signedIn,
  signIn,
} from "./helpers";

// A real 1 by 1 PNG: the API checks a file's bytes, not its name.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);

// The brief's eight steps across the three portals in one flow, then the
// access rules a reviewer would try to break. Each step needs the one before.
test.describe.configure({ mode: "serial" });

const TITLE = "E2E sesame top-up";
const ACTION = "Agree a catch-up buying plan before the next visit.";

test("a transaction from creation to repayment, seen by each party", async ({
  browser,
}) => {
  const analyst = await signedIn(browser, "analyst@prudent.example");
  const verifier = await signedIn(browser, "verifier@prudent.example");
  const investorA = await signedIn(browser, "investor.a@capital.example");
  const alpha = await signedIn(browser, "alpha@commodities.example");
  let transactionUrl = "";
  let transactionId = "";
  let reportUrl = "";

  await test.step("1-2. Prudent creates the transaction, terms and milestones", async () => {
    const start = lagosDate(-30);
    const end = lagosDate(180);
    await analyst.goto("/prudent/transactions/new");
    await search(analyst, "Investee", "alpha", "Alpha Commodities");
    await search(analyst, "Investor", "investor a", "Investor A");
    await expect(
      analyst.getByRole("heading", { name: "Investor A", exact: true }),
    ).toBeVisible();
    await pickDate(analyst, "Contract starts", start);
    await pickDate(analyst, "Contract ends", end);
    await analyst.getByLabel("Title", { exact: true }).fill(TITLE);
    await choose(analyst, "Commodity", "Sesame");
    await analyst
      .getByLabel("Commercial activity")
      .fill("Buy sesame around Kano, clean it and sell to exporters.");
    await analyst.getByLabel("Location").fill("Kano");
    await analyst.getByLabel("Planned volume (t)").fill("50");
    await pickDate(analyst, "Starts", start);
    await pickDate(analyst, "Ends", end);
    await analyst.getByLabel("Principal (₦)").fill("10000000");
    await expect(analyst.getByLabel("Principal (₦)")).toHaveValue("10,000,000");
    await expect(analyst.getByText("₦10 million")).toBeVisible();
    await pickDate(analyst, "Principal due", end);
    await analyst.getByLabel("Milestone 1").fill("Buy the first 25 tonnes");
    await pickDate(analyst, "Due", lagosDate(60));
    await analyst.getByRole("button", { name: "Create transaction" }).click();
    await analyst.waitForURL(/\/prudent\/transactions\/[0-9a-f-]{36}$/);
    transactionUrl = analyst.url();
    transactionId = transactionUrl.split("/").at(-1) ?? "";
    await expect(analyst.getByRole("heading", { name: TITLE })).toBeVisible();
  });

  await test.step("3. Prudent records its findings with evidence", async () => {
    await analyst.goto(`${transactionUrl}?tab=monitoring`);
    await analyst.getByRole("link", { name: "Write a report" }).click();
    await analyst.getByLabel("Title", { exact: true }).fill("First site visit");
    await pickDate(analyst, "Visit date", lagosDate(0));
    await analyst
      .getByLabel("Findings")
      .fill("Warehouse holds 40 tonnes, checked against weighbridge tickets.");
    await analyst.getByLabel("Procured to date (t)").fill("40");
    await analyst.getByLabel("Sold to date (t)").fill("0");
    await analyst.locator("#evidence-files").setInputFiles([
      {
        name: "weighbridge-tickets.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n% end-to-end evidence\n%%EOF\n"),
      },
      { name: "warehouse.png", mimeType: "image/png", buffer: PIXEL },
    ]);
    await expect(analyst.getByText("Uploads when saved")).toHaveCount(2);
    await analyst.getByRole("button", { name: "Save as draft" }).click();
    await analyst.waitForURL(/\/reports\/[0-9a-f-]{36}/);
    reportUrl = analyst.url().split("?")[0] ?? "";
    await expect(analyst.getByText("weighbridge-tickets.pdf")).toBeVisible();
    await expect(
      analyst.getByRole("button", { name: "View warehouse.png" }),
    ).toBeVisible();
    await analyst
      .getByRole("button", { name: "Submit for verification" })
      .click();
    await expect(analyst.getByText("In review").first()).toBeVisible();
  });

  await test.step("an unpublished report reaches no investor", async () => {
    await investorA.goto(
      `/investor/transactions/${transactionId}?tab=monitoring`,
    );
    await expect(investorA.getByRole("heading", { name: TITLE })).toBeVisible();
    await expect(investorA.getByText("First site visit")).toHaveCount(0);
  });

  await test.step("4. A verifier verifies and publishes it", async () => {
    await verifier.goto(reportUrl);
    await verifier.getByRole("button", { name: "Verify" }).click();
    await verifier.getByRole("button", { name: "Publish" }).click();
    await verifier
      .getByRole("dialog")
      .getByRole("button", { name: "Publish" })
      .click();
    await expect(verifier.getByText("Published").first()).toBeVisible();
    await expect(
      verifier.getByRole("heading", { name: "Timeline" }),
    ).toBeVisible();
  });

  await test.step("the investor sees the published evidence", async () => {
    await investorA.goto(reportUrl.replace("/prudent/", "/investor/"));
    await investorA.getByRole("button", { name: "View warehouse.png" }).click();
    await expect(
      investorA.getByRole("dialog").getByRole("img", { name: "warehouse.png" }),
    ).toBeVisible();
    await investorA.keyboard.press("Escape");
  });

  await test.step("5. Both dashboards show the published figures", async () => {
    for (const [page, home] of [
      [investorA, "/investor"],
      [alpha, "/investee"],
    ] as const) {
      await page.goto(home);
      const row = page.getByRole("row").filter({ hasText: TITLE });
      await expect(row).toContainText("40 t of 50 t");
    }
  });

  await test.step("6. The shortfall raises an alert by itself", async () => {
    await investorA.goto(`/investor/transactions/${transactionId}?tab=risks`);
    await expect(investorA.getByText("Procurement shortfall")).toBeVisible();
    await expect(investorA.getByText(/20% behind plan/).first()).toBeVisible();
  });

  await test.step("7. Prudent's recommendation reaches both parties", async () => {
    await analyst.goto(`${transactionUrl}?tab=risks`);
    await analyst.getByRole("button", { name: "Add recommendation" }).click();
    const dialog = analyst.getByRole("dialog");
    await dialog.getByLabel("Action").fill(ACTION);
    await choose(analyst, "Responsible", "The investee");
    await pickDate(analyst, "Due", lagosDate(14));
    await dialog.getByRole("button", { name: "Add recommendation" }).click();
    await expect(dialog).toBeHidden();
    for (const [page, portal] of [
      [investorA, "investor"],
      [alpha, "investee"],
    ] as const) {
      await page.goto(`/${portal}/transactions/${transactionId}?tab=risks`);
      await expect(page.getByText(ACTION)).toBeVisible();
    }
  });

  await test.step("a verifier raises a risk by hand; an analyst cannot", async () => {
    await analyst.goto(`${transactionUrl}?tab=risks`);
    await expect(
      analyst.getByRole("button", { name: "Raise a risk" }),
    ).toBeDisabled();
    await expect(
      analyst.getByText(/Only a verifier can raise a risk/),
    ).toBeVisible();
    await verifier.goto(`${transactionUrl}?tab=risks`);
    await verifier.getByRole("button", { name: "Raise a risk" }).click();
    const dialog = verifier.getByRole("dialog");
    await dialog
      .getByLabel("Title", { exact: true })
      .fill("Bags stored on bare floor");
    await dialog
      .getByLabel("What was found")
      .fill("Ten bags rest on the floor, not on pallets.");
    await choose(verifier, "Severity", "Warning");
    await choose(
      verifier,
      "From the published report",
      `First site visit, ${formatLagos(lagosDate(0))}`,
    );
    await dialog.getByRole("button", { name: "Raise risk" }).click();
    await expect(dialog).toBeHidden();
    await investorA.goto(`/investor/transactions/${transactionId}?tab=risks`);
    await expect(
      investorA.getByText("Bags stored on bare floor"),
    ).toBeVisible();
    await expect(investorA.getByText(/Raised by Prudent/)).toBeVisible();
  });

  await test.step("the Market tab answers its questions in charts", async () => {
    await investorA.goto(`/investor/transactions/${transactionId}?tab=market`);
    await expect(
      investorA.getByRole("heading", {
        name: "What would this deal earn at today's price?",
      }),
    ).toBeVisible();
    await expect(
      investorA.getByText("Break-even", { exact: true }),
    ).toHaveCount(0);
  });

  await test.step("8. A repayment lowers what is owed", async () => {
    await expectOwed(investorA, "₦10,000,000");
    await analyst.goto(`${transactionUrl}?tab=money`);
    await analyst.getByRole("button", { name: "Record repayment" }).click();
    const dialog = analyst.getByRole("dialog");
    await dialog.getByLabel("Amount (₦)").fill("2,000,000");
    await dialog.getByLabel("Reference").fill("NIP transfer E2E-0001");
    await dialog.getByRole("button", { name: "Record repayment" }).click();
    await expect(dialog).toBeHidden();
    await expectOwed(investorA, "₦8,000,000");
  });

  await test.step("pages do not move as their figures arrive", async () => {
    for (const width of [1440, 390]) {
      for (const path of [
        transactionUrl,
        `${transactionUrl}?tab=market`,
        reportUrl,
      ]) {
        expect(
          await layoutShift(analyst, path, width),
          `${path} at ${width}px`,
        ).toBeLessThan(0.01);
      }
    }
  });

  await test.step("an investor cannot open another investor's transaction", async () => {
    const all = await analyst.request.get("/api/transactions");
    const meridian = (await all.json()).find(
      (row: { commodity: { slug: string } }) =>
        row.commodity.slug === "lithium",
    );
    await investorA.goto(`/investor/transactions/${meridian.id}`);
    await expect(investorA.getByText("Transaction not found")).toBeVisible();
    const direct = await investorA.request.get(
      `/api/transactions/${meridian.id}`,
    );
    expect(direct.status()).toBe(404);
  });

  await test.step("a verifier cannot verify a report they wrote", async () => {
    await verifier.goto(`${transactionUrl}?tab=monitoring`);
    await verifier.getByRole("link", { name: "Write a report" }).click();
    await verifier
      .getByLabel("Title", { exact: true })
      .fill("Verifier's own visit");
    await pickDate(verifier, "Visit date", lagosDate(0));
    await verifier
      .getByLabel("Findings")
      .fill("Stock unchanged since the last visit.");
    await verifier.getByLabel("Procured to date (t)").fill("40");
    await verifier.getByLabel("Sold to date (t)").fill("0");
    await verifier.getByRole("button", { name: "Save as draft" }).click();
    await verifier.waitForURL(/\/reports\/[0-9a-f-]{36}/);
    await verifier
      .getByRole("button", { name: "Submit for verification" })
      .click();
    await expect(
      verifier.getByRole("button", { name: "Verify" }),
    ).toBeDisabled();
    await expect(
      verifier.getByText(
        "You wrote this version, so another verifier must verify it.",
      ),
    ).toBeVisible();
  });

  await test.step("the next person on the same browser sees nothing of the last", async () => {
    await investorA.goto("/investor");
    await expect(investorA.getByText(TITLE).first()).toBeVisible();
    await investorA.getByRole("button", { name: "Sign out" }).click();
    await investorA.waitForURL(/\/login$/);
    await signIn(investorA, "investor.b@capital.example");
    await expect(
      investorA.getByText("Meridian lithium, Nasarawa").first(),
    ).toBeVisible();
    await expect(investorA.getByText(TITLE)).toHaveCount(0);
    await expect(investorA.getByText(/Alpha|Horizon/)).toHaveCount(0);
  });
});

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

async function expectOwed(page: Page, amount: string) {
  await page.goto("/investor");
  await expect(page.getByRole("row").filter({ hasText: TITLE })).toContainText(
    amount,
  );
}
