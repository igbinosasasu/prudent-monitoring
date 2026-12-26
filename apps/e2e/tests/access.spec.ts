import { expect, test } from "@playwright/test";
import { as, idOf, PEOPLE, signIn, type Person } from "./helpers";

// Who may see what, on the demo deals. Nothing here changes data.

test("a signed-out visitor is sent to sign in", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  for (const path of ["/", "/prudent", "/investor", "/investee"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("each role is sent to its own portal", async ({ browser }) => {
  const portals: [Person, string, string][] = [
    ["analyst", "prudent", "/investor"],
    ["investorA", "investor", "/prudent"],
    ["alpha", "investee", "/investor"],
  ];
  for (const [person, own, other] of portals) {
    const page = await as(browser, person);
    await page.goto("/");
    await expect(page).toHaveURL(new RegExp(`/${own}$`));
    await page.goto(other);
    await expect(page).toHaveURL(new RegExp(`/${own}$`));
  }
});

test("an investor cannot open another investor's deal", async ({ browser }) => {
  const analyst = await as(browser, "analyst");
  const meridian = await idOf(
    analyst,
    "/api/transactions",
    "Meridian lithium, Nasarawa",
  );
  const investorA = await as(browser, "investorA");
  await investorA.goto(`/investor/transactions/${meridian}`);
  await expect(investorA.getByText("Transaction not found")).toBeVisible();
  const direct = await investorA.request.get(`/api/transactions/${meridian}`);
  expect(direct.status()).toBe(404);
});

test("the next person on the same browser sees nothing of the last", async ({
  browser,
}) => {
  // Fresh sign-ins: signing out ends the session, so the saved one is not used.
  const page = await (await browser.newContext()).newPage();
  await signIn(page, PEOPLE.investorA);
  await expect(
    page.getByText("Alpha sesame, harvest season").first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login$/);
  await signIn(page, PEOPLE.investorB);
  await expect(
    page.getByText("Meridian lithium, Nasarawa").first(),
  ).toBeVisible();
  await expect(page.getByText(/Alpha|Horizon/)).toHaveCount(0);
});
