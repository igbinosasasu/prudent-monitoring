import { expect, test, type Page } from "@playwright/test";
import { as, choose, lagosDate, pickDate, search } from "./helpers";

// A real 1 by 1 PNG: the API checks a file's bytes, not its name.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);

// The brief's eight steps across the three portals, in order, on a deal this
// file creates. One serial flow, because each step needs the one before.
test.describe.configure({ mode: "serial" });

const TITLE = "E2E sesame top-up";
const ACTION = "Agree a catch-up buying plan before the next visit.";

test("a transaction from creation to repayment, seen by each party", async ({
  browser,
}) => {
  const analyst = await as(browser, "analyst");
  const verifier = await as(browser, "verifier");
  const investorA = await as(browser, "investorA");
  const alpha = await as(browser, "alpha");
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
});

async function expectOwed(page: Page, amount: string) {
  await page.goto("/investor");
  await expect(page.getByRole("row").filter({ hasText: TITLE })).toContainText(
    amount,
  );
}
