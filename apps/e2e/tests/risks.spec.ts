import { expect, test } from "@playwright/test";
import { as, choose, idOf } from "./helpers";

// On the demo Meridian deal, from its latest published visit.
test("only a verifier can raise a risk by hand", async ({ browser }) => {
  const analyst = await as(browser, "analyst");
  const meridian = await idOf(
    analyst,
    "/api/transactions",
    "Meridian lithium, Nasarawa",
  );
  const risksTab = `/prudent/transactions/${meridian}?tab=risks`;

  await analyst.goto(risksTab);
  await expect(
    analyst.getByRole("button", { name: "Raise a risk" }),
  ).toBeDisabled();
  await expect(
    analyst.getByText(/Only a verifier can raise a risk/),
  ).toBeVisible();

  const verifier = await as(browser, "verifier");
  await verifier.goto(risksTab);
  await verifier.getByRole("button", { name: "Raise a risk" }).click();
  const dialog = verifier.getByRole("dialog");
  const title = "Drums stored in the open";
  await dialog.getByLabel("Title", { exact: true }).fill(title);
  await dialog
    .getByLabel("What was found")
    .fill("Six drums stand outside the shed, uncovered.");
  await choose(verifier, "Severity", "Warning");
  await dialog.getByLabel("From the published report", { exact: true }).click();
  await verifier.getByRole("option", { name: /^Nasarawa yard visit/ }).click();
  await dialog.getByRole("button", { name: "Raise risk" }).click();
  await expect(dialog).toBeHidden();

  const investorB = await as(browser, "investorB");
  await investorB.goto(`/investor/transactions/${meridian}?tab=risks`);
  await expect(investorB.getByText(title)).toBeVisible();
  await expect(investorB.getByText(/Raised by Prudent/).first()).toBeVisible();
});
