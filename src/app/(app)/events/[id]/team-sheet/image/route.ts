import { db } from "@/db/client";
import { withCaps } from "@/features/caps";
import { getTeamSheet } from "@/features/selection";
import { imageResponse } from "@/components/team-sheet-image";
import { requireApprovedUser, viewerOf } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: RouteContext<"/events/[id]/team-sheet/image">) {
  const { id } = await params;
  const current = await requireApprovedUser();
  const sheet = await getTeamSheet(db, id, viewerOf(current));
  if (!sheet) return new Response(null, { status: 404 });

  return imageResponse(await withCaps(db, id, sheet.layout), sheet.date);
}
