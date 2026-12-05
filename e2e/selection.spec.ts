import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { TEST_DATABASE_URL } from "./support/test-db";
import { signIn } from "./support/sign-in";

async function seedMatch() {
  const sql = postgres(TEST_DATABASE_URL);
  const tag = crypto.randomUUID().slice(0, 8);
  const eventId = crypto.randomUUID();
  const lock = `Lee ${tag}`;
  const hooker = `Hal ${tag}`;
  await sql`insert into event (id, title, event_type, start, "end", venue)
    values (${eventId}, ${`Match ${tag}`}, 'match', now() + interval '5 days', now() + interval '5 days 2 hours', 'Harlington')`;
  await sql`insert into team (id, name) values ('1st XV', '1st XV') on conflict do nothing`;
  await sql`insert into match_details (event_id, team_id, opponent, home_away, competition, meet_time, schedule)
    values (${eventId}, '1st XV', 'Barts', 'home', 'bucs', now() + interval '5 days', 'Changing rooms 1.15pm')`;
  await sql`insert into "user" (id, name, email, email_verified, access_state, preferred_position)
    values (${crypto.randomUUID()}, ${lock}, ${`${tag}-lock@x.org`}, true, 'approved', 'Lock'),
           (${crypto.randomUUID()}, ${hooker}, ${`${tag}-hooker@x.org`}, true, 'approved', 'Hooker')`;
  await sql.end();
  return { eventId, lock, hooker };
}

test("Committee pick a team on the board: the best fits come first, and a Guest can fill a Shirt", async ({ page }) => {
  const { eventId, lock, hooker } = await seedMatch();
  await signIn(page);

  await page.goto(`/events/${eventId}`);
  await page.getByRole("link", { name: "Pick the team" }).click();
  await expect(page.getByRole("heading", { name: "Pick the team" })).toBeVisible();

  await page.getByRole("button", { name: /^Shirt 4, Lock, empty/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Preferred position")).toBeVisible();
  await sheet.getByRole("button", { name: new RegExp(lock) }).click();
  // Picking leaves the sheet open, showing who is selected.
  await expect(sheet.getByRole("region", { name: "Selected" })).toContainText(lock);
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`^Shirt 4, Lock, ${lock}`) })).toBeVisible();

  // Someone playing out of position is flagged, but allowed.
  await page.getByRole("button", { name: /^Shirt 10, Fly-half, empty/ }).click();
  await sheet.getByRole("button", { name: new RegExp(hooker) }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`^Shirt 10, Fly-half, ${hooker}.*out of position`) })).toBeVisible();

  // Picking them again for another Shirt moves them; people already picked sit in their own section.
  await page.getByRole("button", { name: /^Shirt 2, Hooker, empty/ }).click();
  const picked = sheet.getByText("Already picked");
  await expect(picked).toBeVisible();
  await expect(picked.locator("xpath=following-sibling::ul").getByText(hooker)).toBeVisible();
  await sheet.getByRole("button", { name: new RegExp(hooker) }).click();
  await expect(page.getByText("Moved from")).toBeVisible();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: /^Shirt 10, Fly-half, empty/ })).toBeVisible();

  await page.getByRole("button", { name: /^Shirt 20, empty/ }).click();
  await sheet.getByLabel("Guest's name").fill("Dev Ringer");
  await sheet.getByRole("button", { name: "Add guest" }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: /^Shirt 20, Dev Ringer/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: new RegExp(`^Shirt 4, Lock, ${lock}`) })).toBeVisible();
});

/** Picks show at once but save in the background; "Add a shirt" is disabled until the save is done. */
const saved = (page: Page) => expect(page.getByRole("button", { name: "Add a shirt" })).toBeEnabled({ timeout: 40_000 });

test("Committee give roles while picking, then see the team sheet and share it as an image or PDF", async ({ page }) => {
  test.slow();
  const { eventId, lock } = await seedMatch();
  await signIn(page);

  await page.goto(`/events/${eventId}/selection`);
  await page.getByRole("button", { name: /^Shirt 4, Lock, empty/ }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: new RegExp(lock) }).click();
  await sheet.getByRole("button", { name: "captain", exact: true }).click();
  await expect(sheet.getByRole("button", { name: "captain", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`^Shirt 4, Lock, ${lock}, C`) })).toBeVisible();
  await saved(page);

  await page.getByRole("button", { name: "Team sheet" }).click();
  const popup = page.getByRole("dialog");
  await expect(popup).toContainText("Harlington");
  await expect(popup).toContainText("Changing rooms 1.15pm");
  await expect(popup).toContainText(lock);
  await expect(popup.getByRole("cell", { name: "C", exact: true })).toBeVisible();

  // Desktop Chromium can't share files, so the image downloads.
  const downloading = page.waitForEvent("download");
  await popup.getByRole("button", { name: "Share image" }).click();
  const image = await downloading;
  expect(image.suggestedFilename()).toMatch(/\.png$/);
  const png = await readFile(await image.path());
  expect(png.subarray(1, 4).toString()).toBe("PNG");

  const pdf = await page.request.get(`/events/${eventId}/team-sheet/pdf`);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
});

test("Committee notify the team: it's on Event detail and Home for the Player, with a PDF", async ({ page }) => {
  test.slow();
  const { eventId } = await seedMatch();
  await signIn(page);

  await page.goto(`/events/${eventId}/selection`);
  await page.getByRole("button", { name: /^Shirt 10, Fly-half, empty/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: /E2E Admin/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: /^Shirt 10, Fly-half, E2E Admin/ })).toBeVisible();
  await saved(page);

  await page.getByRole("button", { name: "Notify the team", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText(/things missing\?/)).toBeVisible();
  await sheet.getByRole("button", { name: "Notify the team", exact: true }).click();
  await expect(page.getByText(/^Notified .* by E2E Admin/)).toBeVisible({ timeout: 40_000 });

  // A later edit is held until Committee send it.
  await page.getByRole("button", { name: /^Shirt 11, Wing, empty/ }).click();
  await page.getByRole("dialog").getByLabel("Guest's name").fill("Dev Ringer");
  await page.getByRole("dialog").getByRole("button", { name: "Add guest" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("1 change not sent yet")).toBeVisible();
  await page.getByRole("button", { name: "Send changes" }).click();
  await expect(page.getByText("1 change not sent yet")).toBeHidden();

  await page.goto(`/events/${eventId}?tab=team`);
  const team = page.getByRole("region", { name: "The team" });
  await expect(team).toContainText("You're at 10.");
  await expect(team).toContainText("Dev Ringer");

  const pdf = await page.request.get(`/events/${eventId}/team/pdf`);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  await expect(team.getByRole("button", { name: "Share image" })).toBeVisible();
  const image = await page.request.get(`/events/${eventId}/team/image`);
  expect(image.headers()["content-type"]).toBe("image/png");

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "You're playing" })).toBeVisible();
});
