import { expect, test } from "@playwright/test";
import { seedUser, signInCode } from "./support/sign-in";

test("a signed-out visitor is sent to sign in", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Email me a sign-in code" })).toBeVisible();
});

// An iPhone home-screen app can't be signed in by a link that opens in Safari, so the code is typed where they are.
test("typing the emailed code signs in and lands where they were going", async ({ page }) => {
  const email = await seedUser();
  const asked = Date.now() - 1000;
  await page.goto("/sign-in?next=/players");
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByText("We've emailed you a code")).toBeVisible();

  await page.getByLabel("Code").fill("000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "isn't right" })).toBeVisible();

  await page.getByLabel("Code").fill(await signInCode(email, asked));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/players$/);
});
