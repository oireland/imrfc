import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { TEST_DATABASE_URL } from "./support/test-db";
import { signIn } from "./support/sign-in";

/** A 1st XV Match in five days with two fresh Players picked: one with caps to come, one on debut. */
async function seedMatch() {
  const sql = postgres(TEST_DATABASE_URL);
  const tag = crypto.randomUUID().slice(0, 8);
  const eventId = crypto.randomUUID();
  const capped = { id: crypto.randomUUID(), name: `Cal ${tag}` };
  const debut = { id: crypto.randomUUID(), name: `Dee ${tag}` };
  await sql`insert into event (id, title, event_type, start, "end", venue)
    values (${eventId}, ${`1st XV vs Barts ${tag}`}, 'match', now() + interval '5 days', now() + interval '5 days 2 hours', 'Harlington')`;
  await sql`insert into team (id, name) values ('1st XV', '1st XV') on conflict do nothing`;
  await sql`insert into match_details (event_id, team_id, opponent, home_away, competition) values (${eventId}, '1st XV', 'Barts', 'home', 'bucs')`;
  await sql`insert into "user" (id, name, email, email_verified, access_state, preferred_position)
    values (${capped.id}, ${capped.name}, ${`${tag}-cal@x.org`}, true, 'approved', 'Lock'),
           (${debut.id}, ${debut.name}, ${`${tag}-dee@x.org`}, true, 'approved', 'Hooker')`;
  const [admin] = await sql`select id from "user" where role = 'admin' limit 1`;
  await sql`insert into selection_shirt (event_id, shirt, user_id, updated_by_id)
    values (${eventId}, 4, ${capped.id}, ${admin.id}), (${eventId}, 18, ${debut.id}, ${admin.id})`;
  await sql.end();
  return { eventId, capped, debut };
}

test("An Admin enters caps up to the cut-off; they show on the Player page and as superscripts on the 1st XV team sheet", async ({ page }) => {
  test.slow();
  const { eventId, capped, debut } = await seedMatch();
  await signIn(page, { next: "/admin" });

  await page.getByRole("link", { name: "1st XV caps" }).click();
  await page.getByLabel("Games after this date are counted for you").fill("2020-01-01");
  await page.getByRole("button", { name: "Save date" }).click();
  await expect(page.getByText("Cut-off date saved")).toBeVisible();

  await page.getByLabel(capped.name).fill("7");
  await page.getByRole("button", { name: "Save caps" }).click();
  await expect(page.getByText("Caps saved")).toBeVisible();

  await page.goto("/players");
  await page.getByRole("link", { name: new RegExp(capped.name) }).click();
  await expect(page.getByRole("heading", { name: "1st XV caps: 7" })).toBeVisible();

  await page.goto(`/events/${eventId}/selection`);
  await page.getByRole("button", { name: "Team sheet" }).click();
  const popup = page.getByRole("dialog");
  await expect(popup.getByRole("row", { name: new RegExp(capped.name) }).locator("sup")).toHaveText("8");
  await expect(popup.getByRole("row", { name: new RegExp(debut.name) }).locator("sup")).toHaveText("D");

  const pdf = await page.request.get(`/events/${eventId}/team-sheet/pdf`);
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
});
