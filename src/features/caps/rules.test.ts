import { describe, expect, it } from "vitest";
import { capsLabel, countFrom, countedUpTo, parseCaps } from "./rules";

describe("parseCaps", () => {
  it("reads a whole number from 0 to 999, blank as 0", () => {
    expect(parseCaps("")).toEqual({ ok: true, count: 0 });
    expect(parseCaps(" 12 ")).toEqual({ ok: true, count: 12 });
    expect(parseCaps("999")).toEqual({ ok: true, count: 999 });
  });

  it("refuses anything else", () => {
    for (const bad of ["-1", "1000", "2.5", "ten"]) expect(parseCaps(bad).ok).toBe(false);
  });
});

describe("capsLabel", () => {
  it("is the caps after this game, or D for a first game", () => {
    expect(capsLabel(0)).toBe("D");
    expect(capsLabel(11)).toBe("12");
  });
});

describe("countFrom", () => {
  it("is the London midnight after the Cut-off date, either side of a clock change", () => {
    expect(countFrom("2026-10-24")).toEqual(new Date("2026-10-24T23:00:00Z")); // BST
    expect(countFrom("2026-10-25")).toEqual(new Date("2026-10-26T00:00:00Z")); // GMT
  });
});

describe("countedUpTo", () => {
  it("is the start of today in London, so a Match counts from the day after", () => {
    expect(countedUpTo(new Date("2026-03-29T23:30:00Z"))).toEqual(new Date("2026-03-29T23:00:00Z")); // 00:30 BST on the 30th
    expect(countedUpTo(new Date("2026-03-29T00:30:00Z"))).toEqual(new Date("2026-03-29T00:00:00Z")); // GMT
  });
});
