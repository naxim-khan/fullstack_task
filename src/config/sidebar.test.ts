import { describe, expect, it } from "vitest";
import { parseSidebarCollapsed, sidebarCookie } from "./sidebar";

describe("sidebar preference cookie", () => {
  it.each([
    ["collapsed", true],
    ["expanded", false],
    [undefined, false],
    ["garbage", false],
  ])("%j → collapsed=%j", (value, expected) => {
    expect(parseSidebarCollapsed(value)).toBe(expected);
  });

  it("round-trips through the cookie string", () => {
    const value = sidebarCookie(true).split(";")[0]!.split("=")[1];
    expect(parseSidebarCollapsed(value)).toBe(true);
    expect(sidebarCookie(false)).toMatch(/^mom_sidebar=expanded; Path=\/; Max-Age=\d+; SameSite=Lax$/);
  });
});
