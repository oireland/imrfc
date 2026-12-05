import { db } from "@/db/client";
import { withCaps } from "@/features/caps";
import { getTeamCard } from "@/features/selection";
import { imageResponse } from "@/components/team-sheet-image";
import { requireApprovedUser, viewerOf } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** The named team's sheet as a PNG, for anyone signed in (Committee's live sheet is at ../team-sheet/image). */
export async function GET(_request: Request, { params }: RouteContext<"/events/[id]/team/image">) {
  const { id } = await params;
  const current = await requireApprovedUser();
  const card = await getTeamCard(db, id, viewerOf(current));
  if (!card) return new Response(null, { status: 404 });

  return imageResponse(await withCaps(db, id, card.layout), card.layout.date);
}
