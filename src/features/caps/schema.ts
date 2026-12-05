import { date, index, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { event } from "@/features/events";
import { user } from "@/features/users";

// A Player's Starting caps: their 1st XV caps up to the Cut-off date. No row counts as 0.
export const capsStart = pgTable("caps_start", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id),
  count: integer("count").notNull(),
});

// The club-wide Cut-off date; at most one row (none until an Admin sets it).
export const capsCutoff = pgTable("caps_cutoff", {
  date: date("date").primaryKey(),
});

// A Player picked for a 1st XV Match who Didn't play, so that Match isn't a Cap for them.
export const capsNotPlayed = pgTable(
  "caps_not_played",
  {
    eventId: text("event_id")
      .notNull()
      .references(() => event.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId] })],
);

// Every change to a Player's caps, with the total before and after.
export const capsEdit = pgTable(
  "caps_edit",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    changedById: text("changed_by_id")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    kind: text("kind", { enum: ["starting", "not_played_on", "not_played_off"] }).notNull(),
    oldTotal: integer("old_total").notNull(),
    newTotal: integer("new_total").notNull(),
    // The log outlives an Event an Admin deletes for good.
    eventId: text("event_id").references(() => event.id, { onDelete: "set null" }),
    note: text("note"),
  },
  (t) => [index("caps_edit_user_id_idx").on(t.userId)],
);
