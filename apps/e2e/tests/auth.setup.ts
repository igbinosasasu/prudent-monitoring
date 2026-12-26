import { test as setup } from "@playwright/test";
import { PEOPLE, sessionFile, signIn } from "./helpers";

// One sign-in per person for the whole run. Each file opens a browser with
// the saved session instead of signing in again.
for (const [person, email] of Object.entries(PEOPLE)) {
  setup(`sign in as ${person}`, async ({ page }) => {
    await signIn(page, email);
    await page.context().storageState({ path: sessionFile(person) });
  });
}
