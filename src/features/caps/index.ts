import type { Db } from "@/db/types";
import { and, count, desc, eq, gte, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import type { PgSelect } from "drizzle-orm/pg-core";
import { event, getEvent, listEventTitles, matchDetails, team } from "@/features/events";
import { selectionShirt, type SheetLayout } from "@/features/selection";
import { canManageUsers, isCommitteeOrAbove, loadNames, type Role } from "@/features/users";
import { capsLabel, countFrom, countedUpTo, parseCaps } from "./rules";
import { capsCutoff, capsEdit, capsNotPlayed, capsStart } from "./schema";
import { LIMITS, firstTooLong } from "@/lib/text/text-limits";
import type { Result } from "@/lib/result";

export { parseCaps } from "./rules";

type Actor = { id: string; role: Role };

/** Caps are only for the Team named exactly this. */
const FIRST_XV = "1st XV";

const adminOnly: Result = { ok: false, error: "Only an admin can change caps." };

/** The club-wide Cut-off date (`YYYY-MM-DD`), or null until an Admin sets one. */
export async function getCutoff(db: Db): Promise<string | null> {
  const [row] = await db.select().from(capsCutoff);
  return row?.date ?? null;
}

/** Moves the Cut-off date, which changes everyone's caps. Admin only. */
export async function setCutoff(db: Db, actor: Actor, date: string): Promise<Result> {
  if (!canManageUsers(actor.role)) return adminOnly;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Pick a cut-off date." };
  await db.transaction(async (tx) => {
    await tx.delete(capsCutoff);
    await tx.insert(capsCutoff).values({ date });
  });
  return { ok: true };
}

/** Every Player's Starting caps that isn't blank, by user id. */
export async function listStartingCaps(db: Db): Promise<Map<string, number>> {
  const rows = await db.select().from(capsStart);
  return new Map(rows.map((r) => [r.userId, r.count]));
}

/** The picked Shirts that are Caps: 1st XV Matches after the Cut-off date, not Cancelled, not Didn't play. */
function capsWhere(cutoff: string, ...more: (SQL | undefined)[]) {
  return and(eq(team.name, FIRST_XV), eq(event.cancelled, false), gte(event.start, countFrom(cutoff)), ...more);
}

/** Picked Shirts with their Match, Team and any Didn't play mark. */
const fromPicks = <Q extends PgSelect>(query: Q) =>
  query
    .innerJoin(event, eq(event.id, selectionShirt.eventId))
    .innerJoin(matchDetails, eq(matchDetails.eventId, event.id))
    .innerJoin(team, eq(team.id, matchDetails.teamId))
    .leftJoin(capsNotPlayed, and(eq(capsNotPlayed.eventId, selectionShirt.eventId), eq(capsNotPlayed.userId, selectionShirt.userId)));

/**
 * Each Player's 1st XV caps from Matches starting before `instant`: Starting caps (blank is 0)
 * plus their Caps. With no Cut-off date set, Starting caps alone.
 */
export async function capsBefore(db: Db, userIds: string[], instant: Date): Promise<Map<string, number>> {
  const caps = new Map(userIds.map((id) => [id, 0]));
  if (userIds.length === 0) return caps;
  const [cutoff, starts] = await Promise.all([getCutoff(db), db.select().from(capsStart).where(inArray(capsStart.userId, userIds))]);
  for (const s of starts) caps.set(s.userId, s.count);
  if (!cutoff) return caps;

  const counted = await fromPicks(db.select({ userId: selectionShirt.userId, n: count() }).from(selectionShirt).$dynamic())
    .where(capsWhere(cutoff, inArray(selectionShirt.userId, userIds), lt(event.start, instant), isNull(capsNotPlayed.userId)))
    .groupBy(selectionShirt.userId);
  for (const c of counted) caps.set(c.userId!, caps.get(c.userId!)! + c.n);
  return caps;
}

/** A Player's 1st XV caps today: Matches count from the day after their date in London. */
export const capsToday = async (db: Db, userId: string, now: Date = new Date()) => (await capsBefore(db, [userId], countedUpTo(now))).get(userId)!;

export type CappedGame = { eventId: string; title: string; start: Date; didntPlay: boolean };
export type CapsLogEntry = { at: Date; by: string; what: string; oldTotal: number; newTotal: number; note: string | null };

/** 1st XV Matches before today a Player was picked for since the Cut-off date, Didn't play included, newest first. */
async function cappedGames(db: Db, userId: string, now: Date): Promise<CappedGame[]> {
  const cutoff = await getCutoff(db);
  if (!cutoff) return [];
  const rows = await fromPicks(
    db.select({ eventId: event.id, title: event.title, start: event.start, notPlayed: capsNotPlayed.userId }).from(selectionShirt).$dynamic(),
  )
    .where(capsWhere(cutoff, eq(selectionShirt.userId, userId), lt(event.start, countedUpTo(now))))
    .orderBy(desc(event.start));
  return rows.map((r) => ({ eventId: r.eventId, title: r.title, start: r.start, didntPlay: r.notPlayed !== null }));
}

/**
 * A Player's 1st XV caps for Profile and the Player page, counting Matches up to the start of
 * today in London. Admins also get the games counted (to mark Didn't play); Committee and
 * Admins get the log of changes.
 */
export async function getPlayerCaps(
  db: Db,
  viewer: Actor,
  userId: string,
  now: Date = new Date(),
): Promise<{ total: number; games: CappedGame[]; log: CapsLogEntry[] }> {
  const [total, games, log] = await Promise.all([
    capsToday(db, userId, now),
    canManageUsers(viewer.role) ? cappedGames(db, userId, now) : [],
    isCommitteeOrAbove(viewer.role) ? capsLog(db, userId) : [],
  ]);
  return { total, games, log };
}

async function capsLog(db: Db, userId: string): Promise<CapsLogEntry[]> {
  const rows = await db.select().from(capsEdit).where(eq(capsEdit.userId, userId)).orderBy(desc(capsEdit.createdAt));
  const [name, titles] = await Promise.all([loadNames(db), listEventTitles(db, rows.flatMap((r) => (r.eventId ? [r.eventId] : [])))]);
  return rows.map((r) => {
    const game = (r.eventId && titles.get(r.eventId)) || "a deleted match";
    const what = r.kind === "starting" ? "Starting caps changed" : r.kind === "not_played_on" ? `Didn't play: ${game}` : `Played again: ${game}`;
    return { at: r.createdAt, by: name(r.changedById), what, oldTotal: r.oldTotal, newTotal: r.newTotal, note: r.note };
  });
}

/**
 * Saves Starting caps from the Admin page, typed per Player (blank is 0); logs each that changed. Admin only.
 * All or nothing: one bad number saves none.
 */
export async function saveStartingCaps(db: Db, actor: Actor, typed: Record<string, string>, now: Date = new Date()): Promise<Result> {
  if (!canManageUsers(actor.role)) return adminOnly;
  const counts = new Map<string, number>();
  for (const [userId, input] of Object.entries(typed)) {
    const parsed = parseCaps(input);
    if (!parsed.ok) return parsed;
    counts.set(userId, parsed.count);
  }
  const ids = [...counts.keys()];
  const [before, totals] = await Promise.all([listStartingCaps(db), capsBefore(db, ids, countedUpTo(now))]);
  const changed = ids.filter((id) => (before.get(id) ?? 0) !== counts.get(id));
  if (changed.length === 0) return { ok: true };
  await db.transaction(async (tx) => {
    await tx
      .insert(capsStart)
      .values(changed.map((userId) => ({ userId, count: counts.get(userId)! })))
      .onConflictDoUpdate({ target: capsStart.userId, set: { count: sql`excluded.count` } });
    await tx.insert(capsEdit).values(
      changed.map((userId) => {
        const oldTotal = totals.get(userId)!;
        const newTotal = oldTotal - (before.get(userId) ?? 0) + counts.get(userId)!;
        return { id: crypto.randomUUID(), userId, changedById: actor.id, createdAt: now, kind: "starting" as const, oldTotal, newTotal };
      }),
    );
  });
  return { ok: true };
}

/** Changes a Player's total from the Player page by setting Starting caps so it comes out as typed. Admin only. */
export async function setCapsTotal(db: Db, actor: Actor, userId: string, input: string, note: string, now: Date = new Date()): Promise<Result> {
  if (!canManageUsers(actor.role)) return adminOnly;
  const parsed = parseCaps(input);
  if (!parsed.ok) return parsed;
  const tooLong = firstTooLong([["note", note, LIMITS.line]]);
  if (tooLong) return { ok: false, error: tooLong };
  const [oldTotal, starts] = await Promise.all([capsToday(db, userId, now), listStartingCaps(db)]);
  const counted = oldTotal - (starts.get(userId) ?? 0);
  if (parsed.count < counted) {
    return { ok: false, error: `We've already counted ${counted} 1st XV games since the cut-off. Mark the ones they didn't play instead.` };
  }
  if (parsed.count === oldTotal) return { ok: true };
  const count = parsed.count - counted;
  await db.transaction(async (tx) => {
    await tx.insert(capsStart).values({ userId, count }).onConflictDoUpdate({ target: capsStart.userId, set: { count } });
    await tx.insert(capsEdit).values({ id: crypto.randomUUID(), userId, changedById: actor.id, createdAt: now, kind: "starting", oldTotal, newTotal: parsed.count, note: note.trim() || null });
  });
  return { ok: true };
}

/** Marks a counted 1st XV game as Didn't play for a Player, or takes the mark off; logged. Admin only. */
export async function setDidntPlay(
  db: Db,
  actor: Actor,
  input: { userId: string; eventId: string; didntPlay: boolean; note?: string },
  now: Date = new Date(),
): Promise<Result> {
  if (!canManageUsers(actor.role)) return adminOnly;
  const game = (await cappedGames(db, input.userId, now)).find((g) => g.eventId === input.eventId);
  if (!game) return { ok: false, error: "That isn't one of their 1st XV games." };
  if (game.didntPlay === input.didntPlay) return { ok: true };

  const oldTotal = await capsToday(db, input.userId, now);
  const mark = { eventId: input.eventId, userId: input.userId };
  await db.transaction(async (tx) => {
    if (input.didntPlay) await tx.insert(capsNotPlayed).values(mark);
    else await tx.delete(capsNotPlayed).where(and(eq(capsNotPlayed.eventId, mark.eventId), eq(capsNotPlayed.userId, mark.userId)));
    await tx.insert(capsEdit).values({
      id: crypto.randomUUID(),
      ...mark,
      changedById: actor.id,
      createdAt: now,
      kind: input.didntPlay ? "not_played_on" : "not_played_off",
      oldTotal,
      newTotal: oldTotal + (input.didntPlay ? -1 : 1),
      note: input.note?.trim() || null,
    });
  });
  return { ok: true };
}

/**
 * A Team Sheet with each Player's caps after this game ("12", or "D" for a debut) beside their
 * name: only for 1st XV Matches after the Cut-off date. Earlier Matches still to be played count
 * as though played, so an old sheet shows the number as of that game. Guests get nothing.
 */
export async function withCaps(db: Db, eventId: string, layout: SheetLayout): Promise<SheetLayout> {
  const [match, cutoff] = await Promise.all([getEvent(db, eventId), getCutoff(db)]);
  if (!match || !cutoff || match.team?.name !== FIRST_XV || match.start < countFrom(cutoff)) return layout;
  const ids = layout.rows.flatMap((r) => (r.userId ? [r.userId] : []));
  const caps = await capsBefore(db, ids, match.start);
  const add = <R extends SheetLayout["rows"][number]>(r: R): R => (r.userId ? { ...r, caps: capsLabel(caps.get(r.userId)!) } : r);
  return { ...layout, rows: layout.rows.map(add), sections: layout.sections.map((s) => ({ ...s, rows: s.rows.map(add) })) };
}

/** Clears an Event's Didn't play marks, for an Admin deleting the Event for good. The log keeps its entries. */
export async function deleteCapsForEvent(db: Db, eventId: string) {
  await db.delete(capsNotPlayed).where(eq(capsNotPlayed.eventId, eventId));
}
