import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SheetLayout } from "@/features/selection/client";

const layout: SheetLayout = {
  title: "IMRFC 1st XV vs Imperial 2nd XV",
  date: "Saturday 12 December",
  details: [{ label: "Kick-off", value: "2pm" }],
  rows: [],
  sections: [{ title: "Starting", rows: [{ shirt: 1, userId: "u1", name: "Alex Prop", roles: "C", caps: "D" }] }],
  legend: "C = captain",
};
const getTeamSheet = vi.fn();
vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/lib/auth/session", () => ({ requireApprovedUser: async () => ({ id: "u1" }), viewerOf: (u: unknown) => u }));
vi.mock("@/features/selection", () => ({ getTeamSheet: (...a: unknown[]) => getTeamSheet(...a) }));
vi.mock("@/features/caps", () => ({ withCaps: async (_db: unknown, _id: string, l: SheetLayout) => l }));

import { GET } from "./route";

const call = () => GET(new Request("http://localhost/events/e1/team-sheet/image"), { params: Promise.resolve({ id: "e1" }) });

beforeEach(() => getTeamSheet.mockReset());

describe("Team Sheet image", () => {
  it("is a 404 for someone who can't see the sheet", async () => {
    getTeamSheet.mockResolvedValue(null);

    expect((await call()).status).toBe(404);
  });

  it("is a PNG named after the sheet", async () => {
    getTeamSheet.mockResolvedValue({ layout, date: "2026-12-12" });

    const response = await call();

    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="IMRFC-1st-XV-vs-Imperial-2nd-XV-20261212.png"');
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.subarray(1, 4)].map((b) => String.fromCharCode(b)).join("")).toBe("PNG");
  });
});
