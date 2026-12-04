import { describe, expect, it } from "vitest";
import { formatDateTime, formatNumber, initials, shortId } from "./format";

describe("format", () => {
  it("formats dates in UTC with the zone written out", () => {
    expect(formatDateTime(new Date("2026-12-04T07:40:00Z"))).toBe("Dec 4, 2026, 07:40 UTC");
  });

  it("groups thousands", () => {
    expect(formatNumber(12345)).toBe("12,345");
    expect(formatNumber(0)).toBe("0");
  });

  it.each([
    ["Alice Customer", "AC"],
    ["admin", "A"],
    ["  bob   the  builder ", "BT"],
    ["", ""],
  ])("initials(%j) → %j", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });

  it("shortens ids", () => {
    expect(shortId("0f8fad5b-d9cb-469f-a165-70867728950e")).toBe("0f8fad5b");
  });
});
