import { addDays, londonDay, londonToUtc } from "@/lib/time/london";

/** A typed caps number: a whole number from 0 to 999; blank counts as 0. */
export function parseCaps(input: string): { ok: true; count: number } | { ok: false; error: string } {
  const typed = input.trim();
  if (!typed) return { ok: true, count: 0 };
  if (!/^\d{1,3}$/.test(typed)) return { ok: false, error: "Caps need to be a whole number from 0 to 999." };
  return { ok: true, count: Number(typed) };
}

/** What a Team Sheet prints beside a name: the caps after this game, or D for a debut. */
export const capsLabel = (before: number): string => (before === 0 ? "D" : String(before + 1));

/** Matches starting from here count as Caps: the London midnight after the Cut-off date. */
export const countFrom = (cutoff: string): Date => londonToUtc(addDays(cutoff, 1), "00:00");

/** Profile and the Player page count Matches before the start of today in London. */
export const countedUpTo = (now: Date): Date => londonToUtc(londonDay(now), "00:00");
