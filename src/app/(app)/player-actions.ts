"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { setCapsTotal, setDidntPlay } from "@/features/caps";
import { setMobileNumber } from "@/features/contact";
import { setPlayerPositions, setPlaying } from "@/features/players";
import { setName, type RugbyPosition } from "@/features/users";
import { requireAdmin, requireApprovedUser } from "@/lib/auth/session";
import type { Result } from "@/lib/result";

// Shared by the Profile page (your own) and the Player page (Committee, anyone's).
// The features decide who may change whose.

function refresh() {
  revalidatePath("/", "layout");
}

export async function savePositionsAction(userId: string, preferred: RugbyPosition, other: RugbyPosition[]): Promise<Result> {
  const result = await setPlayerPositions(db, await requireApprovedUser(), userId, preferred, other);
  if (result.ok) refresh();
  return result;
}

export async function saveMobileNumberAction(userId: string, input: string): Promise<Result> {
  const result = await setMobileNumber(db, await requireApprovedUser(), userId, input);
  if (result.ok) refresh();
  return result;
}

export async function togglePlayingAction(userId: string, formData: FormData): Promise<void> {
  const result = await setPlaying(db, await requireApprovedUser(), userId, formData.get("playing") === "true");
  if (result.ok) refresh();
}

/** An Admin renames a Player from the Player page (not logged). */
export async function renamePlayerAction(userId: string, name: string): Promise<Result> {
  await requireAdmin();
  const result = await setName(db, userId, name);
  if (result.ok) refresh();
  return result;
}

export async function saveCapsTotalAction(userId: string, formData: FormData): Promise<Result> {
  const result = await setCapsTotal(db, await requireApprovedUser(), userId, String(formData.get("total") ?? ""), String(formData.get("note") ?? ""));
  if (result.ok) refresh();
  return result;
}

export async function didntPlayAction(userId: string, formData: FormData): Promise<Result> {
  const result = await setDidntPlay(db, await requireApprovedUser(), {
    userId,
    eventId: String(formData.get("eventId")),
    didntPlay: formData.get("didntPlay") === "true",
  });
  if (result.ok) refresh();
  return result;
}
