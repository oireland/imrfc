import { describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db";
import { createEvent, event, listTeams, type NewEvent } from "@/features/events";
import { buildSheet, selectionShirt } from "@/features/selection";
import { user } from "@/features/users";
import {
  capsBefore,
  deleteCapsForEvent,
  getCutoff,
  getPlayerCaps,
  listStartingCaps,
  saveStartingCaps,
  setCapsTotal,
  setCutoff,
  setDidntPlay,
  withCaps,
} from "./index";
import { capsEdit, capsNotPlayed } from "./schema";
import { eq } from "drizzle-orm";

const admin = { id: "ann", role: "admin" as const };
const committee = { id: "tom", role: "committee" as const };
const member = { id: "sam", role: "member" as const };

async function setup() {
  const db = await createTestDb();
  await db.insert(user).values([
    { id: "ann", name: "Ann Admin", email: "ann@x.org", accessState: "approved", role: "admin" },
    { id: "tom", name: "Tom Hale", email: "tom@x.org", accessState: "approved", role: "committee" },
    { id: "sam", name: "Sam Patel", email: "sam@x.org", accessState: "approved" },
    { id: "jo", name: "Jo King", email: "jo@x.org", accessState: "approved" },
  ]);
  await listTeams(db);
  return db;
}
type TestDb = Awaited<ReturnType<typeof setup>>;

async function match(db: TestDb, start: string, teamId = "1st XV") {
  const s = new Date(start);
  const made = await createEvent(db, {
    eventType: "match",
    start: s,
    end: new Date(s.getTime() + 2 * 3_600_000),
    venue: "Harlington",
    matchDetails: { teamId, opponent: "Barts", homeAway: "home", competition: "bucs" },
  } as NewEvent);
  if (!made.ok) throw new Error(made.error);
  return made.event.id;
}

async function pick(db: TestDb, eventId: string, userId: string, shirt = 1) {
  await db.insert(selectionShirt).values({ eventId, shirt, userId, updatedById: "tom" });
}

describe("capsBefore", () => {
  it("is Starting caps plus 1st XV Matches picked for after the Cut-off date and before the instant", async () => {
    const db = await setup();
    await setCutoff(db, admin, "2026-09-05");
    await saveStartingCaps(db, admin, { sam: "10" });

    const onCutoff = await match(db, "2026-09-05T13:00:00Z");
    const counted = await match(db, "2026-09-12T13:00:00Z");
    const bench = await match(db, "2026-09-19T13:00:00Z");
    const seconds = await match(db, "2026-09-26T13:00:00Z", "2nd XV");
    const cancelled = await match(db, "2026-10-03T13:00:00Z");
    await db.update(event).set({ cancelled: true }).where(eq(event.id, cancelled));
    const didntPlay = await match(db, "2026-10-10T13:00:00Z");
    const later = await match(db, "2026-10-17T13:00:00Z");
    for (const id of [onCutoff, counted, seconds, cancelled, didntPlay, later]) await pick(db, id, "sam");
    await pick(db, bench, "sam", 19);
    await pick(db, counted, "jo", 2);
    await db.insert(selectionShirt).values({ eventId: counted, shirt: 3, guestName: "A Guest", updatedById: "tom" });
    await db.insert(capsNotPlayed).values({ eventId: didntPlay, userId: "sam" });

    const caps = await capsBefore(db, ["sam", "jo", "tom"], new Date("2026-10-17T13:00:00Z"));

    expect(caps).toEqual(new Map([["sam", 12], ["jo", 1], ["tom", 0]]));
  });

  it("is Starting caps alone while there's no Cut-off date", async () => {
    const db = await setup();
    await saveStartingCaps(db, admin, { sam: "4" });
    await pick(db, await match(db, "2026-09-12T13:00:00Z"), "sam");

    expect(await capsBefore(db, ["sam"], new Date("2027-01-01"))).toEqual(new Map([["sam", 4]]));
  });
});

describe("setCutoff", () => {
  it("is for Admins only, and moves the one club-wide date", async () => {
    const db = await setup();
    expect((await setCutoff(db, committee, "2026-09-05")).ok).toBe(false);
    await setCutoff(db, admin, "2026-09-05");
    await setCutoff(db, admin, "2026-08-01");
    expect(await getCutoff(db)).toBe("2026-08-01");
  });
});

describe("saveStartingCaps", () => {
  it("saves each Player's number and logs only the ones that changed", async () => {
    const db = await setup();
    await saveStartingCaps(db, admin, { sam: "3", jo: "" });
    await saveStartingCaps(db, admin, { sam: "5", jo: "" });

    expect(await listStartingCaps(db)).toEqual(new Map([["sam", 5]]));
    const log = await db.select().from(capsEdit);
    expect(log.map((e) => [e.userId, e.kind, e.oldTotal, e.newTotal])).toEqual([
      ["sam", "starting", 0, 3],
      ["sam", "starting", 3, 5],
    ]);
  });

  it("refuses a bad number and anyone but an Admin", async () => {
    const db = await setup();
    expect(await saveStartingCaps(db, admin, { sam: "1000" })).toMatchObject({ ok: false });
    expect(await saveStartingCaps(db, committee, { sam: "1" })).toMatchObject({ ok: false });
    expect(await listStartingCaps(db)).toEqual(new Map());
  });
});

describe("getPlayerCaps", () => {
  it("counts a Match from the day after its date in London, across the clock change", async () => {
    const db = await setup();
    await setCutoff(db, admin, "2026-09-01");
    // 23:30 UTC on Sat 24 Oct is Sun 25 Oct in London (BST ends that night).
    await pick(db, await match(db, "2026-10-24T23:30:00Z"), "sam");

    expect((await getPlayerCaps(db, member, "sam", new Date("2026-10-25T23:59:00Z"))).total).toBe(0);
    expect((await getPlayerCaps(db, member, "sam", new Date("2026-10-26T00:00:00Z"))).total).toBe(1);
  });

  it("lists the counted games for Admins and the log for Committee", async () => {
    const db = await setup();
    await setCutoff(db, admin, "2026-09-01");
    const game = await match(db, "2026-09-12T13:00:00Z");
    await pick(db, game, "sam");
    await saveStartingCaps(db, admin, { sam: "2" });
    const now = new Date("2026-10-01T12:00:00Z");

    const asAdmin = await getPlayerCaps(db, admin, "sam", now);
    expect(asAdmin.total).toBe(3);
    expect(asAdmin.games).toEqual([{ eventId: game, title: "1st XV vs Barts", start: new Date("2026-09-12T13:00:00Z"), didntPlay: false }]);
    expect(asAdmin.log).toMatchObject([{ by: "Ann Admin", oldTotal: 1, newTotal: 3, what: "Starting caps changed" }]);

    const asCommittee = await getPlayerCaps(db, committee, "sam", now);
    expect(asCommittee.games).toEqual([]);
    expect(asCommittee.log).toHaveLength(1);

    const asMember = await getPlayerCaps(db, member, "sam", now);
    expect(asMember).toEqual({ total: 3, games: [], log: [] });
  });
});

describe("setCapsTotal", () => {
  it("sets Starting caps so the total comes out as typed, and logs it with the note", async () => {
    const db = await setup();
    await setCutoff(db, admin, "2026-09-01");
    await pick(db, await match(db, "2026-09-12T13:00:00Z"), "sam");
    const now = new Date("2026-10-01T12:00:00Z");

    expect(await setCapsTotal(db, admin, "sam", "20", "From the spreadsheet", now)).toEqual({ ok: true });

    expect(await listStartingCaps(db)).toEqual(new Map([["sam", 19]]));
    const caps = await getPlayerCaps(db, admin, "sam", now);
    expect(caps.total).toBe(20);
    expect(caps.log).toMatchObject([{ oldTotal: 1, newTotal: 20, note: "From the spreadsheet" }]);
  });

  it("refuses fewer than the games already counted, and anyone but an Admin", async () => {
    const db = await setup();
    await setCutoff(db, admin, "2026-09-01");
    await pick(db, await match(db, "2026-09-12T13:00:00Z"), "sam");
    const now = new Date("2026-10-01T12:00:00Z");

    expect(await setCapsTotal(db, admin, "sam", "0", "", now)).toMatchObject({ ok: false });
    expect(await setCapsTotal(db, committee, "sam", "5", "", now)).toMatchObject({ ok: false });
    expect(await setCapsTotal(db, admin, "sam", "5", "x".repeat(201), now)).toMatchObject({ ok: false });
  });
});

describe("setDidntPlay", () => {
  it("takes a counted game off a Player's caps and puts it back, logging both", async () => {
    const db = await setup();
    await setCutoff(db, admin, "2026-09-01");
    const game = await match(db, "2026-09-12T13:00:00Z");
    await pick(db, game, "sam");
    const now = new Date("2026-10-01T12:00:00Z");

    await setDidntPlay(db, admin, { userId: "sam", eventId: game, didntPlay: true }, now);
    let caps = await getPlayerCaps(db, admin, "sam", now);
    expect(caps.total).toBe(0);
    expect(caps.games[0].didntPlay).toBe(true);

    const later = new Date("2026-10-02T12:00:00Z");
    await setDidntPlay(db, admin, { userId: "sam", eventId: game, didntPlay: false }, later);
    caps = await getPlayerCaps(db, admin, "sam", later);
    expect(caps.total).toBe(1);
    expect(caps.log.map((e) => [e.oldTotal, e.newTotal, e.what])).toEqual([
      [0, 1, "Played again: 1st XV vs Barts"],
      [1, 0, "Didn't play: 1st XV vs Barts"],
    ]);
  });

  it("is for Admins only, on a game the Player was counted for", async () => {
    const db = await setup();
    await setCutoff(db, admin, "2026-09-01");
    const game = await match(db, "2026-09-12T13:00:00Z");
    const now = new Date("2026-10-01T12:00:00Z");
    expect(await setDidntPlay(db, admin, { userId: "sam", eventId: game, didntPlay: true }, now)).toMatchObject({ ok: false });
    await pick(db, game, "sam");
    expect(await setDidntPlay(db, committee, { userId: "sam", eventId: game, didntPlay: true }, now)).toMatchObject({ ok: false });
  });
});

describe("withCaps", () => {
  const fields = { title: "", kickoff: "", meet: "", location: "", schedule: "", travelAttire: "", warmUpAttire: "", postMatchActivity: "" };
  const sheet = buildSheet({
    date: "",
    fields,
    shirts: [
      { shirt: 1, userId: "sam", name: "Sam Patel", roles: [] },
      { shirt: 2, userId: "jo", name: "Jo King", roles: [] },
      { shirt: 16, userId: null, name: "A Guest", roles: [] },
    ],
  });

  it("puts each Player's caps after this game beside their name on a 1st XV sheet, D for a debut", async () => {
    const db = await setup();
    await setCutoff(db, admin, "2026-09-01");
    await saveStartingCaps(db, admin, { sam: "10" });
    // An earlier Match still to be played counts as though played.
    await pick(db, await match(db, "2026-09-12T13:00:00Z"), "sam");
    const game = await match(db, "2026-09-19T13:00:00Z");

    const layout = await withCaps(db, game, sheet);

    expect(layout.rows.map((r) => r.caps)).toEqual(["12", "D", null]);
    expect(layout.sections.flatMap((s) => s.rows).map((r) => r.caps)).toEqual(["12", "D", null]);
  });

  it("leaves other Teams' sheets, and Matches on or before the Cut-off date, alone", async () => {
    const db = await setup();
    await setCutoff(db, admin, "2026-09-19");
    expect((await withCaps(db, await match(db, "2026-09-26T13:00:00Z", "2nd XV"), sheet)).rows[0].caps).toBeNull();
    expect((await withCaps(db, await match(db, "2026-09-19T13:00:00Z"), sheet)).rows[0].caps).toBeNull();
  });

  it("leaves every sheet alone while there's no Cut-off date", async () => {
    const db = await setup();
    expect((await withCaps(db, await match(db, "2026-09-26T13:00:00Z"), sheet)).rows[0].caps).toBeNull();
  });
});

describe("deleteCapsForEvent", () => {
  it("clears Didn't play marks so an Admin can delete the Event, keeping the log", async () => {
    const db = await setup();
    await setCutoff(db, admin, "2026-09-01");
    const game = await match(db, "2026-09-12T13:00:00Z");
    await pick(db, game, "sam");
    await setDidntPlay(db, admin, { userId: "sam", eventId: game, didntPlay: true }, new Date("2026-10-01"));

    await deleteCapsForEvent(db, game);
    await db.delete(selectionShirt).where(eq(selectionShirt.eventId, game));
    await db.delete(event).where(eq(event.id, game));

    expect(await db.select().from(capsEdit)).toHaveLength(1);
  });
});
