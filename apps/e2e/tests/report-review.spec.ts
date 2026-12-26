import { expect, test } from "@playwright/test";
import { as, idOf, lagosDate, pickDate } from "./helpers";

const ORIGINAL_FINDINGS =
  "30 tonnes delivered to the yard, all with weighbridge tickets. Grading equipment on order.";
const AMENDED_FINDINGS =
  "30 tonnes delivered to the yard; two tickets were later found to be copies.";

test("an author cannot verify their own report", async ({ browser }) => {
  // On the demo Horizon deal, which takes a second report.
  const verifier = await as(browser, "verifier");
  const horizon = await idOf(
    verifier,
    "/api/transactions",
    "Horizon soybeans, Kaduna",
  );
  await verifier.goto(`/prudent/transactions/${horizon}?tab=monitoring`);
  await verifier.getByRole("link", { name: "Write a report" }).click();
  await verifier
    .getByLabel("Title", { exact: true })
    .fill("Verifier's own visit");
  await pickDate(verifier, "Visit date", lagosDate(0));
  await verifier
    .getByLabel("Findings")
    .fill("Stock unchanged since the last visit.");
  await verifier.getByLabel("Procured to date (t)").fill("76");
  await verifier.getByLabel("Sold to date (t)").fill("0");
  await verifier.getByRole("button", { name: "Save as draft" }).click();
  await verifier.waitForURL(/\/reports\/[0-9a-f-]{36}/);
  await verifier
    .getByRole("button", { name: "Submit for verification" })
    .click();
  await expect(verifier.getByRole("button", { name: "Verify" })).toBeDisabled();
  await expect(
    verifier.getByText(
      "You wrote this version, so another verifier must verify it.",
    ),
  ).toBeVisible();
});

test("an amendment keeps the published version readable", async ({
  browser,
}) => {
  // On Meridian's first published visit, which no other file changes.
  const analyst = await as(browser, "analyst");
  const meridian = await idOf(
    analyst,
    "/api/transactions",
    "Meridian lithium, Nasarawa",
  );
  const first = await idOf(
    analyst,
    `/api/transactions/${meridian}/reports`,
    "First Nasarawa yard visit",
  );
  const reportPath = `transactions/${meridian}/reports/${first}`;

  await analyst.goto(`/prudent/${reportPath}`);
  await analyst.getByRole("button", { name: "Start an amendment" }).click();
  const dialog = analyst.getByRole("dialog");
  await dialog
    .getByLabel("Why it needs amending")
    .fill("Two weighbridge tickets were copies.");
  await dialog.getByRole("button", { name: "Start amendment" }).click();
  await expect(dialog).toBeHidden();
  await analyst.getByRole("link", { name: "Edit draft" }).click();
  await analyst.getByLabel("Findings").fill(AMENDED_FINDINGS);
  await analyst.getByRole("button", { name: "Save draft" }).click();
  await analyst.waitForURL(new RegExp(`/reports/${first}$`));
  await expect(analyst.getByText(AMENDED_FINDINGS)).toBeVisible();

  // The investor reads the published version, untouched by the draft.
  const investorB = await as(browser, "investorB");
  await investorB.goto(`/investor/${reportPath}`);
  await expect(investorB.getByText(ORIGINAL_FINDINGS)).toBeVisible();
  await expect(investorB.getByText(AMENDED_FINDINGS)).toHaveCount(0);

  // Prudent can still open version 1 beside the draft.
  await analyst.goto(`/prudent/${reportPath}?version=1`);
  await expect(analyst.getByText(ORIGINAL_FINDINGS)).toBeVisible();
  const history = analyst.getByRole("link", { name: /^Version \d/ });
  await expect(history).toHaveCount(2);
  await expect(
    analyst.getByRole("link", { name: /^Version 1/ }),
  ).toHaveAttribute("aria-current", "page");
});
